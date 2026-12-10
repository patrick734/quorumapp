// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, console2} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {QuorumFeeVault} from "../src/QuorumFeeVault.sol";
import {Quorum} from "../src/Quorum.sol";
import {QuorumTreasury} from "../src/QuorumTreasury.sol";

interface IShowup {
    struct NewGathering {
        string name;
        string details;
        uint128 deposit;
        uint32 capacity;
        uint40 startsAt;
        uint32 leaveHours;
        uint32 checkInHours;
    }

    function create(NewGathering calldata a) external returns (uint256 id);
    function join(uint256 id) external payable;
    function seatOf(uint256 id, address wallet) external view returns (uint8);
}

/// On a fork of Elysium: a team makes a 2-of-3 treasury, funds it, pays a contributor in $SHOWUP and RSVPs to an event
/// on the live Showup contract, each once two signers approve. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract QuorumFork -vv
contract QuorumForkTest is Test {
    address constant SHOWUP = 0xbDBa88076a33a7d2574Ba6f3fd3a2CA9aD725738;
    address constant SHOWUP_TOKEN = 0x99d70057Bd4Ce137f2eDB8Da18E76106eE415E0E;

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_quorum() public {
        assertEq(block.chainid, 99901);
        address feeTo = makeAddr("feeTo");
        QuorumFeeVault vault = new QuorumFeeVault(address(this), feeTo);
        Quorum q = new Quorum(address(this), payable(address(vault)), 0.05 ether);
        address a = makeAddr("a");
        address b = makeAddr("b");
        address c = makeAddr("c");
        address dev = makeAddr("dev");
        vm.deal(a, 1 ether);
        address[] memory s = new address[](3);
        (s[0], s[1], s[2]) = (a, b, c);
        vm.prank(a);
        QuorumTreasury t = QuorumTreasury(payable(q.create{value: 0.05 ether}("Team", s, 2, 7)));
        vm.deal(address(t), 2 ether);
        deal(SHOWUP_TOKEN, address(t), 1_000_000 ether);

        // Pay a contributor in $SHOWUP.
        vm.prank(a);
        uint256 pay = t.propose(SHOWUP_TOKEN, 0, abi.encodeCall(IERC20.transfer, (dev, 250_000 ether)), "Pay the dev");
        vm.prank(b);
        t.approve(pay);
        vm.prank(b);
        t.execute(pay);
        assertEq(IERC20(SHOWUP_TOKEN).balanceOf(dev), 250_000 ether);

        // RSVP the team to a meetup on the live Showup contract.
        vm.prank(dev);
        uint256 ev = IShowup(SHOWUP).create(
            IShowup.NewGathering("Team offsite", "", 0.5 ether, 10, uint40(block.timestamp + 2 days), 0, 4)
        );
        vm.prank(c);
        uint256 rsvp = t.propose(SHOWUP, 0.5 ether, abi.encodeCall(IShowup.join, (ev)), "RSVP to the offsite");
        vm.prank(a);
        t.approve(rsvp);
        vm.prank(a);
        t.execute(rsvp);
        assertEq(IShowup(SHOWUP).seatOf(ev, address(t)), 1, "the treasury is going");
        assertEq(address(t).balance, 1.5 ether);

        assertEq(address(vault).balance, 0.05 ether);
        vault.withdraw();
        assertEq(feeTo.balance, 0.05 ether);
        console2.log("treasury:", address(t), "event:", ev);
    }
}
