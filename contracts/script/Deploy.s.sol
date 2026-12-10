// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {QuorumFeeVault} from "../src/QuorumFeeVault.sol";
import {Quorum} from "../src/Quorum.sol";

/**
 * Deploys Quorum on Elysium mainnet: the fee vault and the Quorum factory (which deploys the treasury
 * implementation). Making a treasury costs CREATE_FEE (0.05 HYPE).
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (QuorumFeeVault vault, Quorum quorum) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new QuorumFeeVault(owner, treasury);
        quorum = new Quorum(owner, payable(address(vault)), uint128(vm.envOr("CREATE_FEE", uint256(0.05 ether))));
        vm.stopBroadcast();
        console2.log("QuorumFeeVault:", address(vault));
        console2.log("Quorum:        ", address(quorum));
        console2.log("Implementation:", quorum.implementation());
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
