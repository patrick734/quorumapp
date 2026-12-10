// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {QuorumFeeVault} from "../src/QuorumFeeVault.sol";
import {Quorum} from "../src/Quorum.sol";
import {QuorumTreasury} from "../src/QuorumTreasury.sol";

contract Coin is ERC20 {
    constructor() ERC20("Coin", "COIN") {}

    function mint(address to, uint256 a) external {
        _mint(to, a);
    }
}

contract Art is ERC721 {
    constructor() ERC721("Art", "ART") {}

    function mint(address to, uint256 id) external {
        _mint(to, id);
    }
}

/// Something a treasury might call: it records who paid it and can be told to fail.
contract Target {
    uint256 public got;
    bool public fail;

    function setFail(bool f) external {
        fail = f;
    }

    function pay(uint256 tag) external payable {
        require(!fail, "target says no");
        got += msg.value + tag;
    }
}

contract QuorumTest is Test {
    QuorumFeeVault vault;
    Quorum q;
    address owner = makeAddr("owner");
    address feeTo = makeAddr("feeTo");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");
    address dave = makeAddr("dave");
    address payee = makeAddr("payee");
    uint128 constant FEE = 0.05 ether;

    function setUp() public {
        vault = new QuorumFeeVault(owner, feeTo);
        q = new Quorum(owner, payable(address(vault)), FEE);
        vm.deal(alice, 10 ether);
    }

    function _signers3() internal view returns (address[] memory s) {
        s = new address[](3);
        (s[0], s[1], s[2]) = (alice, bob, carol);
    }

    function _make(uint16 threshold) internal returns (QuorumTreasury t) {
        vm.prank(alice);
        t = QuorumTreasury(payable(q.create{value: FEE}("Team treasury", _signers3(), threshold, 7)));
    }

    function _proposeSelf(QuorumTreasury t, bytes memory call) internal returns (uint256 id) {
        vm.prank(alice);
        id = t.propose(address(t), 0, call, "settings");
    }

    function test_createRules() public {
        address[] memory s = _signers3();
        vm.startPrank(alice);
        vm.expectRevert(Quorum.BadAmount.selector);
        q.create{value: 0}("T", s, 2, 7);
        vm.expectRevert(Quorum.BadAmount.selector);
        q.create{value: 0.06 ether}("T", s, 2, 7);
        vm.expectRevert(QuorumTreasury.BadThreshold.selector);
        q.create{value: FEE}("T", s, 0, 7);
        vm.expectRevert(QuorumTreasury.BadThreshold.selector);
        q.create{value: FEE}("T", s, 4, 7);
        vm.expectRevert(QuorumTreasury.BadProposal.selector);
        q.create{value: FEE}("T", s, 2, 0);
        vm.expectRevert(QuorumTreasury.BadProposal.selector);
        q.create{value: FEE}("T", s, 2, 91);
        vm.expectRevert(QuorumTreasury.BadText.selector);
        q.create{value: FEE}("", s, 2, 7);
        vm.expectRevert(QuorumTreasury.BadText.selector);
        q.create{value: FEE}(string(new bytes(41)), s, 2, 7);
        vm.expectRevert(QuorumTreasury.BadSigners.selector);
        q.create{value: FEE}("T", new address[](0), 1, 7);
        address[] memory dup = new address[](2);
        (dup[0], dup[1]) = (alice, alice);
        vm.expectRevert(QuorumTreasury.BadSigners.selector);
        q.create{value: FEE}("T", dup, 1, 7);
        address[] memory zero = new address[](1);
        vm.expectRevert(QuorumTreasury.BadSigners.selector);
        q.create{value: FEE}("T", zero, 1, 7);
        address[] memory many = new address[](21);
        for (uint256 i; i < 21; ++i) {
            many[i] = address(uint160(100 + i));
        }
        vm.expectRevert(QuorumTreasury.BadSigners.selector);
        q.create{value: FEE}("T", many, 1, 7);
        vm.stopPrank();

        QuorumTreasury t = _make(2);
        assertEq(address(vault).balance, FEE, "fee to the vault");
        assertTrue(q.isTreasury(address(t)));
        assertEq(q.treasuryCount(), 1);
        assertEq(q.treasuries(0, 10)[0], address(t));
        assertEq(q.treasuriesOf(bob)[0], address(t));
        QuorumTreasury.Info memory i = t.info();
        assertEq(i.name, "Team treasury");
        assertEq(i.signers.length, 3);
        assertEq(i.threshold, 2);
        assertEq(i.expiryDays, 7);
        assertEq(i.factory, address(q));

        // Neither a clone nor the implementation can be set up again.
        vm.expectRevert(QuorumTreasury.AlreadySetUp.selector);
        t.initialize("X", s, 1, 7);
        QuorumTreasury impl = QuorumTreasury(payable(q.implementation()));
        vm.expectRevert(QuorumTreasury.AlreadySetUp.selector);
        impl.initialize("X", s, 1, 7);
        vm.expectRevert(Quorum.NotTreasury.selector);
        q.noteSigner(dave);
    }

    function test_paymentNeedsEnoughApprovals() public {
        QuorumTreasury t = _make(2);
        vm.deal(address(t), 5 ether);
        vm.prank(dave);
        vm.expectRevert(QuorumTreasury.NotSigner.selector);
        t.propose(payee, 1 ether, "", "Pay the designer");
        vm.prank(alice);
        uint256 id = t.propose(payee, 1 ether, "", "Pay the designer");
        assertEq(t.approvalsOf(id), 1, "the proposer approves");
        vm.prank(alice);
        vm.expectRevert(QuorumTreasury.NotEnoughApprovals.selector);
        t.execute(id);
        vm.prank(alice);
        vm.expectRevert(QuorumTreasury.NotAllowed.selector);
        t.approve(id);
        vm.prank(dave);
        vm.expectRevert(QuorumTreasury.NotSigner.selector);
        t.approve(id);

        vm.prank(bob);
        t.approve(id);
        vm.prank(bob);
        t.revoke(id);
        vm.prank(bob);
        vm.expectRevert(QuorumTreasury.NotAllowed.selector);
        t.revoke(id);
        vm.prank(carol);
        t.approve(id);
        vm.prank(dave);
        vm.expectRevert(QuorumTreasury.NotSigner.selector);
        t.execute(id);

        QuorumTreasury.ProposalView memory v = t.getProposal(id);
        assertEq(v.approvals, 2);
        assertEq(v.approvedBy.length, 2);
        assertEq(v.approvedBy[0], alice);
        assertEq(v.approvedBy[1], carol);

        vm.prank(carol);
        t.execute(id);
        assertEq(payee.balance, 1 ether);
        assertEq(address(t).balance, 4 ether);
        v = t.getProposal(id);
        assertEq(uint8(v.proposal.status), uint8(QuorumTreasury.Status.Executed));
        vm.prank(carol);
        vm.expectRevert(QuorumTreasury.NotOpen.selector);
        t.execute(id);
        vm.prank(bob);
        vm.expectRevert(QuorumTreasury.NotOpen.selector);
        t.approve(id);
    }

    function test_tokensNftsAndCalls() public {
        QuorumTreasury t = _make(1);
        Coin c = new Coin();
        Art a = new Art();
        c.mint(address(t), 1000);
        a.mint(alice, 7);
        vm.prank(alice);
        a.safeTransferFrom(alice, address(t), 7); // a treasury can hold NFTs
        assertEq(a.ownerOf(7), address(t));

        vm.startPrank(alice);
        uint256 id = t.propose(address(c), 0, abi.encodeCall(ERC20.transfer, (payee, 400)), "Grant");
        t.execute(id);
        id = t.propose(
            address(a), 0, abi.encodeWithSignature("transferFrom(address,address,uint256)", address(t), payee, 7), "Art"
        );
        t.execute(id);
        vm.stopPrank();
        assertEq(c.balanceOf(payee), 400);
        assertEq(a.ownerOf(7), payee);

        // A failing call changes nothing and stays open, so it can be tried again.
        Target target = new Target();
        target.setFail(true);
        vm.deal(address(t), 1 ether);
        vm.prank(alice);
        id = t.propose(address(target), 0.5 ether, abi.encodeCall(Target.pay, (1)), "Pay the target");
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                QuorumTreasury.ExecutionFailed.selector, abi.encodeWithSignature("Error(string)", "target says no")
            )
        );
        t.execute(id);
        assertEq(uint8(t.getProposal(id).proposal.status), uint8(QuorumTreasury.Status.Open));
        target.setFail(false);
        vm.prank(alice);
        t.execute(id);
        assertEq(target.got(), 0.5 ether + 1);
        assertEq(address(t).balance, 0.5 ether);

        // Plain sends arrive.
        vm.prank(alice);
        (bool ok,) = address(t).call{value: 1 ether}("");
        assertTrue(ok);
        assertEq(address(t).balance, 1.5 ether);
    }

    function test_expiryAndCancel() public {
        QuorumTreasury t = _make(2);
        vm.deal(address(t), 1 ether);
        vm.prank(alice);
        uint256 id = t.propose(payee, 1 ether, "", "");
        vm.warp(block.timestamp + 7 days + 1);
        assertTrue(t.getProposal(id).expired);
        vm.prank(bob);
        vm.expectRevert(QuorumTreasury.Expired.selector);
        t.approve(id);

        vm.prank(alice);
        uint256 id2 = t.propose(payee, 1 ether, "", "");
        vm.prank(bob);
        vm.expectRevert(QuorumTreasury.NotAllowed.selector);
        t.cancel(id2);
        vm.prank(alice);
        t.cancel(id2);
        vm.prank(bob);
        vm.expectRevert(QuorumTreasury.NotOpen.selector);
        t.approve(id2);
        vm.prank(alice);
        vm.expectRevert(QuorumTreasury.NotOpen.selector);
        t.cancel(id2);
        assertEq(payee.balance, 0);

        vm.prank(alice);
        vm.expectRevert(QuorumTreasury.BadProposal.selector);
        t.propose(address(0), 0, "", "");
        vm.prank(alice);
        vm.expectRevert(QuorumTreasury.BadText.selector);
        t.propose(payee, 0, "", string(new bytes(281)));
        vm.prank(alice);
        vm.expectRevert(QuorumTreasury.BadProposal.selector);
        t.propose(payee, 0, new bytes(10_001), "");
        vm.expectRevert(QuorumTreasury.BadProposal.selector);
        t.getProposal(9);
    }

    function test_signersChangeOnlyByProposal() public {
        QuorumTreasury t = _make(2);
        vm.prank(alice);
        vm.expectRevert(QuorumTreasury.NotAllowed.selector);
        t.addSigner(dave);
        vm.expectRevert(QuorumTreasury.NotAllowed.selector);
        t.setThreshold(1);

        // Add dave (2 of 3 approve).
        uint256 id = _proposeSelf(t, abi.encodeCall(QuorumTreasury.addSigner, (dave)));
        vm.prank(bob);
        t.approve(id);
        vm.prank(bob);
        t.execute(id);
        assertTrue(t.isSigner(dave));
        assertEq(t.signers().length, 4);
        assertEq(q.treasuriesOf(dave)[0], address(t), "listed for the new signer");

        // A payment approved by alice and carol...
        vm.deal(address(t), 1 ether);
        vm.prank(alice);
        uint256 pay = t.propose(payee, 1 ether, "", "");
        vm.prank(carol);
        t.approve(pay);
        assertEq(t.approvalsOf(pay), 2);
        // ...loses carol's approval when carol is removed (alice, bob approve the removal).
        id = _proposeSelf(t, abi.encodeCall(QuorumTreasury.removeSigner, (carol)));
        vm.prank(bob);
        t.approve(id);
        vm.prank(bob);
        t.execute(id);
        assertFalse(t.isSigner(carol));
        assertEq(t.approvalsOf(pay), 1);
        vm.prank(alice);
        vm.expectRevert(QuorumTreasury.NotEnoughApprovals.selector);
        t.execute(pay);
        vm.prank(carol);
        vm.expectRevert(QuorumTreasury.NotSigner.selector);
        t.approve(pay);

        // Carol added back: her old approval doesn't come back with her.
        id = _proposeSelf(t, abi.encodeCall(QuorumTreasury.addSigner, (carol)));
        vm.prank(bob);
        t.approve(id);
        vm.prank(bob);
        t.execute(id);
        assertTrue(t.isSigner(carol));
        assertEq(t.approvalsOf(pay), 1);
        assertFalse(t.approved(pay, carol));

        // Threshold to 3, then removing down below it fails (and the proposal stays open).
        id = _proposeSelf(t, abi.encodeCall(QuorumTreasury.setThreshold, (4)));
        vm.prank(bob);
        t.approve(id);
        vm.prank(bob);
        t.execute(id);
        assertEq(t.threshold(), 4);
        id = _proposeSelf(t, abi.encodeCall(QuorumTreasury.removeSigner, (dave)));
        vm.prank(bob);
        t.approve(id);
        vm.prank(carol);
        t.approve(id);
        vm.prank(dave);
        t.approve(id);
        vm.prank(dave);
        vm.expectRevert(
            abi.encodeWithSelector(
                QuorumTreasury.ExecutionFailed.selector, abi.encodeWithSelector(QuorumTreasury.BadSigners.selector)
            )
        );
        t.execute(id);
        id = _proposeSelf(t, abi.encodeCall(QuorumTreasury.setName, ("Renamed")));
        vm.prank(bob);
        t.approve(id);
        vm.prank(carol);
        t.approve(id);
        vm.prank(dave);
        t.approve(id);
        vm.prank(dave);
        t.execute(id);
        assertEq(t.name(), "Renamed");
    }

    function test_feeSettings() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        q.setCreateFee(0);
        vm.prank(owner);
        vm.expectRevert(Quorum.InvalidConfig.selector);
        q.setCreateFee(1 ether + 1);
        vm.prank(owner);
        q.setCreateFee(0);
        vm.prank(bob);
        address t = q.create("Free", _signers3(), 1, 1);
        assertTrue(q.isTreasury(t));
        vm.expectRevert(Quorum.InvalidConfig.selector);
        new Quorum(owner, payable(address(0)), 0);
        vault.withdraw();
        assertEq(feeTo.balance, 0);
    }

    // ------------------------------------------------------------------- fuzz

    /// Any set of signers, any threshold, any approvals: a proposal runs exactly when enough current signers approve,
    /// and then pays exactly once.
    function testFuzz_runsExactlyWhenEnoughApprove(uint8 n, uint16 threshold, uint32 approvals, uint32 removeMask)
        public
    {
        n = uint8(bound(n, 1, 20));
        threshold = uint16(bound(threshold, 1, n));
        address[] memory s = new address[](n);
        for (uint256 i; i < n; ++i) {
            s[i] = address(uint160(0x1000 + i));
        }
        vm.prank(alice);
        QuorumTreasury t = QuorumTreasury(payable(q.create{value: FEE}("Fuzz", s, threshold, 30)));
        vm.deal(address(t), 1 ether);
        vm.prank(s[0]);
        uint256 id = t.propose(payee, 1 ether, "", "");
        uint256 count = 1;
        for (uint256 i = 1; i < n; ++i) {
            if (approvals & (1 << i) != 0) {
                vm.prank(s[i]);
                t.approve(id);
                ++count;
            }
        }
        assertEq(t.approvalsOf(id), count);
        // Some approving signers are removed, as long as enough signers stay for the threshold.
        uint256 left = n;
        for (uint256 i; i < n; ++i) {
            if (removeMask & (1 << i) == 0 || left - 1 < threshold) continue;
            vm.prank(address(t));
            t.removeSigner(s[i]);
            --left;
            if (i == 0 || approvals & (1 << i) != 0) --count;
        }
        assertEq(t.approvalsOf(id), count);
        address runner = s[n - 1];
        for (uint256 i; i < n; ++i) {
            if (t.isSigner(s[i])) runner = s[i];
        }
        vm.prank(runner);
        if (count < threshold) {
            vm.expectRevert(QuorumTreasury.NotEnoughApprovals.selector);
            t.execute(id);
            assertEq(payee.balance, 0);
        } else {
            t.execute(id);
            assertEq(payee.balance, 1 ether);
            vm.prank(runner);
            vm.expectRevert(QuorumTreasury.NotOpen.selector);
            t.execute(id);
        }
    }
}
