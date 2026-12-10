// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IQuorum {
    function noteSigner(address wallet) external;
}

/**
 * @title QuorumTreasury
 * @notice A team treasury: a set of signers and how many of them must approve. It holds HYPE, tokens and NFTs.
 *         Any signer can propose a transaction (a payment, a token transfer, any contract call). Once enough signers
 *         approve, any signer can run it. Proposals expire if they aren't run in time.
 *
 *         Changing the signers or how many must approve is itself a proposal: the treasury calls itself. Only the
 *         approvals of current signers count, so removing a signer drops their approvals at once. Nobody else, the
 *         Quorum team included, can move anything a treasury holds.
 *
 *         Each treasury is a minimal clone of one implementation, set up once by the Quorum factory.
 */
contract QuorumTreasury is ReentrancyGuard {
    enum Status {
        Open,
        Executed,
        Cancelled
    }

    struct Proposal {
        address proposer;
        address to;
        uint128 value;
        uint40 createdAt;
        uint40 expiresAt;
        uint40 doneAt;
        Status status;
        string description;
        bytes data;
    }

    struct ProposalView {
        Proposal proposal;
        uint256 id;
        uint256 approvals; // approvals of current signers
        bool expired;
        address[] approvedBy; // current signers who approved
    }

    struct Info {
        string name;
        address[] signers;
        uint16 threshold;
        uint16 expiryDays;
        uint256 proposals;
        uint256 balance;
        address factory;
    }

    uint256 public constant MAX_SIGNERS = 20;
    uint16 public constant MAX_EXPIRY_DAYS = 90;
    uint256 public constant MAX_NAME = 40;
    uint256 public constant MAX_DESCRIPTION = 280;
    uint256 public constant MAX_DATA = 10_000;

    address public factory;
    string public name;
    uint16 public threshold;
    uint16 public expiryDays;
    address[] private _signers;
    mapping(address wallet => bool) public isSigner;
    Proposal[] private _proposals;
    // An approval counts only if it was given after the signer was (last) added, so a signer who is removed and
    // added back doesn't bring old approvals back with them.
    uint256 private _seq;
    mapping(address wallet => uint256) private _addedAt;
    mapping(uint256 id => mapping(address signer => uint256)) private _approvedAt;

    event Proposed(uint256 indexed id, address indexed proposer, address indexed to, uint256 value);
    event Approved(uint256 indexed id, address indexed signer);
    event Revoked(uint256 indexed id, address indexed signer);
    event Executed(uint256 indexed id, address indexed by);
    event Cancelled(uint256 indexed id, address indexed by);
    event SignerAdded(address indexed wallet);
    event SignerRemoved(address indexed wallet);
    event ThresholdSet(uint16 threshold);
    event NameSet(string name);
    event Received(address indexed from, uint256 amount);

    error AlreadySetUp();
    error BadSigners();
    error BadThreshold();
    error BadText();
    error BadProposal();
    error NotSigner();
    error NotAllowed();
    error NotOpen();
    error Expired();
    error NotEnoughApprovals();
    error ExecutionFailed(bytes reason);

    /// The implementation itself can never be set up or used.
    constructor() {
        factory = address(1);
    }

    modifier onlySigner() {
        if (!isSigner[msg.sender]) revert NotSigner();
        _;
    }

    /// Changes to the treasury's own settings go through a proposal: the treasury calls itself.
    modifier onlySelf() {
        if (msg.sender != address(this)) revert NotAllowed();
        _;
    }

    function initialize(string calldata name_, address[] calldata signers_, uint16 threshold_, uint16 expiryDays_)
        external
    {
        if (factory != address(0)) revert AlreadySetUp();
        factory = msg.sender;
        _setName(name_);
        if (signers_.length == 0 || signers_.length > MAX_SIGNERS) revert BadSigners();
        for (uint256 i; i < signers_.length; ++i) {
            _add(signers_[i]);
        }
        if (expiryDays_ == 0 || expiryDays_ > MAX_EXPIRY_DAYS) revert BadProposal();
        expiryDays = expiryDays_;
        _setThreshold(threshold_);
    }

    receive() external payable {
        emit Received(msg.sender, msg.value);
    }

    // ------------------------------------------------------------------ signers

    /// @notice Proposes a transaction (with the proposer's approval). `data` empty = a plain HYPE payment.
    function propose(address to, uint128 value, bytes calldata data, string calldata description)
        external
        onlySigner
        returns (uint256 id)
    {
        if (to == address(0) || data.length > MAX_DATA) revert BadProposal();
        if (bytes(description).length > MAX_DESCRIPTION) revert BadText();
        id = _proposals.length;
        Proposal storage p = _proposals.push();
        p.proposer = msg.sender;
        p.to = to;
        p.value = value;
        p.createdAt = uint40(block.timestamp);
        p.expiresAt = uint40(block.timestamp + uint256(expiryDays) * 1 days);
        p.description = description;
        p.data = data;
        emit Proposed(id, msg.sender, to, value);
        _approvedAt[id][msg.sender] = ++_seq;
        emit Approved(id, msg.sender);
    }

    function approve(uint256 id) external onlySigner {
        _open(id);
        if (approved(id, msg.sender)) revert NotAllowed();
        _approvedAt[id][msg.sender] = ++_seq;
        emit Approved(id, msg.sender);
    }

    function revoke(uint256 id) external onlySigner {
        _open(id);
        if (!approved(id, msg.sender)) revert NotAllowed();
        _approvedAt[id][msg.sender] = 0;
        emit Revoked(id, msg.sender);
    }

    /// @notice Runs a proposal once enough current signers approve. If the call fails, nothing changes and it stays
    ///         open, so it can be tried again.
    function execute(uint256 id) external onlySigner nonReentrant {
        Proposal storage p = _open(id);
        if (approvalsOf(id) < threshold) revert NotEnoughApprovals();
        p.status = Status.Executed;
        p.doneAt = uint40(block.timestamp);
        (bool ok, bytes memory ret) = p.to.call{value: p.value}(p.data);
        if (!ok) revert ExecutionFailed(ret);
        emit Executed(id, msg.sender);
    }

    /// @notice The proposer can withdraw an open proposal. (Others can simply not approve it, and it expires.)
    function cancel(uint256 id) external {
        Proposal storage p = _get(id);
        if (p.status != Status.Open) revert NotOpen();
        if (msg.sender != p.proposer || !isSigner[msg.sender]) revert NotAllowed();
        p.status = Status.Cancelled;
        p.doneAt = uint40(block.timestamp);
        emit Cancelled(id, msg.sender);
    }

    // ------------------------------------------------------- settings (self only)

    function addSigner(address wallet) external onlySelf {
        if (_signers.length >= MAX_SIGNERS) revert BadSigners();
        _add(wallet);
        IQuorum(factory).noteSigner(wallet);
    }

    function removeSigner(address wallet) external onlySelf {
        if (!isSigner[wallet] || _signers.length - 1 < threshold) revert BadSigners();
        isSigner[wallet] = false;
        uint256 n = _signers.length;
        for (uint256 i; i < n; ++i) {
            if (_signers[i] == wallet) {
                _signers[i] = _signers[n - 1];
                _signers.pop();
                break;
            }
        }
        emit SignerRemoved(wallet);
    }

    function setThreshold(uint16 threshold_) external onlySelf {
        _setThreshold(threshold_);
    }

    function setName(string calldata name_) external onlySelf {
        _setName(name_);
    }

    // -------------------------------------------------------------------- reads

    function signers() external view returns (address[] memory) {
        return _signers;
    }

    function proposalCount() external view returns (uint256) {
        return _proposals.length;
    }

    function info() external view returns (Info memory) {
        return Info(name, _signers, threshold, expiryDays, _proposals.length, address(this).balance, factory);
    }

    /// @notice Whether `signer` approves proposal `id` (as a current signer).
    function approved(uint256 id, address signer) public view returns (bool) {
        return isSigner[signer] && _approvedAt[id][signer] > _addedAt[signer];
    }

    /// @notice Approvals of current signers.
    function approvalsOf(uint256 id) public view returns (uint256 n) {
        for (uint256 i; i < _signers.length; ++i) {
            if (approved(id, _signers[i])) ++n;
        }
    }

    function getProposal(uint256 id) public view returns (ProposalView memory v) {
        Proposal storage p = _get(id);
        v.proposal = p;
        v.id = id;
        v.expired = p.status == Status.Open && block.timestamp > p.expiresAt;
        address[] memory who = new address[](_signers.length);
        uint256 n;
        for (uint256 i; i < _signers.length; ++i) {
            if (approved(id, _signers[i])) who[n++] = _signers[i];
        }
        assembly ("memory-safe") {
            mstore(who, n)
        }
        v.approvals = n;
        v.approvedBy = who;
    }

    function getProposals(uint256[] calldata ids) external view returns (ProposalView[] memory out) {
        out = new ProposalView[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            out[i] = getProposal(ids[i]);
        }
    }

    // NFTs can be held too.
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC721Received.selector;
    }

    function onERC1155Received(address, address, uint256, uint256, bytes calldata) external pure returns (bytes4) {
        return this.onERC1155Received.selector;
    }

    function onERC1155BatchReceived(address, address, uint256[] calldata, uint256[] calldata, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        return this.onERC1155BatchReceived.selector;
    }

    // ----------------------------------------------------------------- internal

    function _get(uint256 id) private view returns (Proposal storage) {
        if (id >= _proposals.length) revert BadProposal();
        return _proposals[id];
    }

    function _open(uint256 id) private view returns (Proposal storage p) {
        p = _get(id);
        if (p.status != Status.Open) revert NotOpen();
        if (block.timestamp > p.expiresAt) revert Expired();
    }

    function _add(address wallet) private {
        if (wallet == address(0) || wallet == address(this) || isSigner[wallet]) revert BadSigners();
        isSigner[wallet] = true;
        _addedAt[wallet] = ++_seq;
        _signers.push(wallet);
        emit SignerAdded(wallet);
    }

    function _setThreshold(uint16 t) private {
        if (t == 0 || t > _signers.length) revert BadThreshold();
        threshold = t;
        emit ThresholdSet(t);
    }

    function _setName(string calldata n) private {
        if (bytes(n).length == 0 || bytes(n).length > MAX_NAME) revert BadText();
        name = n;
        emit NameSet(n);
    }
}
