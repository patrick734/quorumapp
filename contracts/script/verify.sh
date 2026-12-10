#!/usr/bin/env bash
# Verifies the Quorum contracts on the Elysium explorer (Blockscout).
#
#   OWNER=0x… ./script/verify.sh <vault> <quorum>
# The other constructor values default to what the deploy script used. The treasury implementation (deployed by
# Quorum) is verified too; treasuries are minimal clones of it.
set -euo pipefail
cd "$(dirname "$0")/.."
VAULT=${1:?Usage: OWNER=0x… ./script/verify.sh <vault> <quorum>}
QUORUM=${2:?}
OWNER=${OWNER:?Set OWNER to the owner (the deployer by default)}
TREASURY=${TREASURY:-$OWNER}
RPC=${ELYSIUM_RPC_URL:-https://rpc.elysium.kinetiq.xyz}
V=(--chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --watch)
forge verify-contract "$VAULT" src/QuorumFeeVault.sol:QuorumFeeVault "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address)' "$OWNER" "$TREASURY")"
forge verify-contract "$QUORUM" src/Quorum.sol:Quorum "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address,uint128)' "$OWNER" "$VAULT" "${CREATE_FEE:-50000000000000000}")"
IMPL=$(cast call "$QUORUM" "implementation()(address)" --rpc-url "$RPC")
forge verify-contract "$IMPL" src/QuorumTreasury.sol:QuorumTreasury "${V[@]}"
