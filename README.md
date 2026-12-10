# Quorum ($QUORUM)

Team treasuries (multisig wallets) on **Elysium mainnet** (chain 99901). A treasury has a list of signers and a number
of them that must approve, like 2 of 3. Anyone can send it HYPE, tokens or NFTs. To move anything out, a signer
proposes it, the others approve, and once enough have approved any signer can run it. Changing the signers, the
approvals needed or the name works the same way. Nobody, including the Quorum team, can move a treasury's funds alone.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Quorum` (the factory), `QuorumTreasury` (each treasury, deployed as a minimal clone), `QuorumFeeVault`, tests (incl. a fuzz test and a fork test), deploy and verify scripts |
| `web/` | Next.js site: the latest treasuries, making one, each treasury's page (holdings, signers, proposing a HYPE payment, a token payment, signer and setting changes or a custom call, approving, taking an approval back, running, withdrawing, adding HYPE), each wallet's treasuries, find, docs, terms, privacy |
| `brand/` | Token image, X profile picture and banner, and the script that renders them |

## How it works

- **Making a treasury.** `create(name, signers, threshold, expiryDays)` on `Quorum`, paying exactly `createFee`: a name of
  1–40 bytes, 1–20 distinct non-zero signers, a threshold from 1 to the number of signers, and a proposal window of
  1–90 days. It deploys an EIP-1167 clone of the treasury implementation and emits `Created` with its address.
- **Proposals.** `propose(to, value, data, description)`, signers only, with a public note of up to 280 bytes and up to
  10,000 bytes of call data. Proposing counts as the proposer's approval.
- **Approving.** `approve(id)` and `revoke(id)` while the proposal is open and not expired.
- **Running.** `execute(id)` by any signer once the approvals from *current* signers reach the threshold. The proposal
  is marked done before the call. If the call fails, the whole transaction reverts with `ExecutionFailed(reason)`, so
  nothing changes and it stays open to run later.
- **Withdrawing.** `cancel(id)` by the proposer (while still a signer). Expired and withdrawn proposals can never run.
- **Settings.** `addSigner`, `removeSigner`, `setThreshold` and `setName` can only be called by the treasury itself,
  so only through an approved proposal. Removing a signer can't leave fewer signers than the threshold.
- **Old approvals.** A removed signer's approvals stop counting, and don't come back if they're added again.
- **Holdings.** Plain HYPE transfers, ERC-20s, ERC-721s and ERC-1155s.
- **Fees.** Only the one-time `createFee` (0.05 HYPE at launch, capped at 1 HYPE). It goes to `QuorumFeeVault`, which
  sends only to the team's wallet.
- **Owner:** can change only `createFee` for treasuries made later. It has no access to any treasury.

The contract can't judge a proposal: it runs whatever enough signers approve. The site spells out payments and signer
changes, flags custom calls, and tells signers to read before they approve.

## Tests

```bash
cd contracts && npm install && forge test        # 7 tests incl. a fuzz test: a proposal runs exactly when enough current signers approve
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract QuorumFork -vv
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, a 2-of-3 treasury paid 250,000 $SHOWUP to a dev and used its HYPE to RSVP to an event on the live Showup
contract; the vault got the 0.05 HYPE fee.

The site was also tested end to end on a fork with browser wallets:
- a signer made "Builders Guild", 2 of 3, paid the 0.05 HYPE fee and landed on its page; a stranger saw no Propose box
  and added 1 HYPE;
- a 0.4 HYPE payment with a note: proposed (1 of 2), approved by a second signer, run; the dev got exactly 0.4;
- a token payment of 250 COIN, picked from the holdings list: proposed, approved, run by the proposer;
- adding a fourth signer by proposal, after which the page read "2 of 4";
- a 5 HYPE payment the treasury couldn't cover: the page warned first; running it showed why it failed and moved
  nothing; the approval was taken back and the proposer withdrew it;
- a proposal left for 8 days showed as expired, with no Approve button;
- the home list, Find with a treasury address and with a wallet, and a wallet's page; no page errors, and no
  horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `CREATE_FEE`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <quorum>` (also verifies the treasury implementation).
3. **Fill in `web/src/config/site.ts`** (`quorum`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $QUORUM**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $QUORUM launches**: set `addresses.token`.
