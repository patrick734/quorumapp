// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {QuorumTreasury} from "./QuorumTreasury.sol";

/**
 * @title Quorum
 * @notice Makes team treasuries on Elysium and keeps the list of them. A treasury is a set of signers and how many
 *         must approve; see QuorumTreasury. Making one costs `createFee` in HYPE (paid to the fee vault). Using a
 *         treasury is free beyond gas.
 *
 *         The owner can change only the fee for treasuries made later, never above MAX_CREATE_FEE. Neither the owner
 *         nor this contract can touch what a treasury holds or change its signers.
 */
contract Quorum is Ownable2Step {
    uint128 public constant MAX_CREATE_FEE = 1 ether;

    address public immutable implementation;
    address payable public immutable feeVault;
    uint128 public createFee;

    address[] private _treasuries;
    mapping(address => bool) public isTreasury;
    mapping(address wallet => address[]) private _of;
    mapping(address wallet => mapping(address treasury => bool)) private _listed;

    event Created(address indexed treasury, address indexed by, string name, uint16 threshold, uint256 signers);
    event SignerNoted(address indexed treasury, address indexed wallet);
    event CreateFeeSet(uint128 fee);

    error InvalidConfig();
    error BadAmount();
    error NotTreasury();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint128 createFee_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        implementation = address(new QuorumTreasury());
        _setFee(createFee_);
    }

    /// @notice Makes a treasury. Send exactly `createFee`.
    function create(string calldata name, address[] calldata signers, uint16 threshold, uint16 expiryDays)
        external
        payable
        returns (address treasury)
    {
        if (msg.value != createFee) revert BadAmount();
        treasury = Clones.clone(implementation);
        QuorumTreasury(payable(treasury)).initialize(name, signers, threshold, expiryDays);
        isTreasury[treasury] = true;
        _treasuries.push(treasury);
        for (uint256 i; i < signers.length; ++i) {
            _note(treasury, signers[i]);
        }
        emit Created(treasury, msg.sender, name, threshold, signers.length);
        if (msg.value != 0) {
            (bool ok,) = feeVault.call{value: msg.value}("");
            if (!ok) revert TransferFailed();
        }
    }

    /// @notice A treasury tells the list about a signer it added, so the treasury shows up for that wallet.
    function noteSigner(address wallet) external {
        if (!isTreasury[msg.sender]) revert NotTreasury();
        _note(msg.sender, wallet);
    }

    function treasuryCount() external view returns (uint256) {
        return _treasuries.length;
    }

    function treasuries(uint256 start, uint256 count) external view returns (address[] memory out) {
        uint256 n = _treasuries.length;
        if (start >= n) return out;
        uint256 end = count > n - start ? n : start + count;
        out = new address[](end - start);
        for (uint256 i = start; i < end; ++i) {
            out[i - start] = _treasuries[i];
        }
    }

    /// @notice Treasuries a wallet is or was a signer of (check `isSigner` on each for now).
    function treasuriesOf(address wallet) external view returns (address[] memory) {
        return _of[wallet];
    }

    function setCreateFee(uint128 fee) external onlyOwner {
        _setFee(fee);
    }

    function _note(address treasury, address wallet) private {
        if (_listed[wallet][treasury]) return;
        _listed[wallet][treasury] = true;
        _of[wallet].push(treasury);
        emit SignerNoted(treasury, wallet);
    }

    function _setFee(uint128 fee) private {
        if (fee > MAX_CREATE_FEE) revert InvalidConfig();
        createFee = fee;
        emit CreateFeeSet(fee);
    }
}
