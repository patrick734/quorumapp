import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

const N = ({ children }: { children: React.ReactNode }) => <span className="num">{children}</span>;

export default function Docs() {
  const t = SITE.brand.ticker;
  const Q = SITE.quorum;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Quorum does",
      body: (
        <p>
          Quorum makes team treasuries (multisig wallets) on Elysium (chain {ELYSIUM.id}). A treasury has a list of signers and a number of them that must approve,
          like 2 of 3. Anyone can send it HYPE, tokens or NFTs. To move anything out, a signer proposes it, the others approve, and once enough have approved any
          signer can run it. Each treasury is its own contract with its own address.
        </p>
      ),
    },
    {
      id: "make",
      title: "Making a treasury",
      body: (
        <Bullets
          items={[
            <>
              <b>Name</b> (up to {Q.maxName} characters), public and changeable later by a proposal.
            </>,
            <>
              <b>Signers</b>: 1 to {Q.maxSigners} wallets (0x… or name.ely). Your wallet is added first; you can remove it if you&apos;re making it for others.
            </>,
            <>
              <b>Approvals needed</b>: from 1 to the number of signers. More is safer; fewer is quicker. 2 of 3 is a common choice: one lost key doesn&apos;t lock
              the funds, and one stolen key can&apos;t move them.
            </>,
            <>
              <b>How long proposals stay open</b>: 1 to {Q.maxExpiryDays} days. A proposal not run by then expires.
            </>,
            <>Making a treasury costs a one-time fee in HYPE, shown on the form. Using it afterwards costs only gas.</>,
          ]}
        />
      ),
    },
    {
      id: "propose",
      title: "Proposing and approving",
      body: (
        <Bullets
          items={[
            <>
              A signer can propose sending HYPE, sending a token, adding or removing a signer, changing the approvals needed, renaming, or any other contract call (for
              advanced use). A public note of up to {Q.maxDescription} characters explains it to the others.
            </>,
            <>Proposing counts as the proposer&apos;s approval. Other signers approve on the treasury&apos;s page, and can take an approval back until it runs.</>,
            <>Once enough signers approve, any signer can run it. If the payment fails (say the treasury is short), nothing changes and it can be run again later.</>,
            <>The proposer can withdraw an open proposal. Expired and withdrawn proposals can never run.</>,
            <>If a signer is removed, their approvals stop counting, including if they&apos;re added back later.</>,
          ]}
        />
      ),
    },
    {
      id: "safety",
      title: "Staying safe",
      body: (
        <Bullets
          items={[
            <>Read every proposal before approving it. The page spells out payments and signer changes; a custom call shows only its target and data, so check it.</>,
            <>Keep signer wallets separate and safe. Whoever controls enough of them controls the treasury.</>,
            <>Don&apos;t lower the approvals needed to 1 unless you mean for any single signer to be able to move everything.</>,
            <>Anyone can make a treasury and give it any name. Check the address and its signers before you send it funds.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          The only fee is the one-time fee for making a treasury, never above 1 HYPE. Proposals, approvals and payments carry no fee. The fee goes to the fee vault,
          which sends it only to the Quorum team&apos;s wallet. The owner of the Quorum contract can change that fee for treasuries made later, and nothing else: it
          has no access to any treasury. ${t} is Quorum&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Quorum (makes treasuries)", SITE.addresses.quorum],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          Factory: <N>create(name, signers, threshold, expiryDays)</N> (payable, exactly <N>createFee</N>; emits <N>Created</N> with the new address),{" "}
          <N>isTreasury</N>, <N>treasuryCount</N>, <N>treasuries(start, count)</N>, <N>treasuriesOf(wallet)</N>. Each treasury is a minimal clone (EIP-1167) of one
          implementation: <N>propose(to, value, data, description)</N>, <N>approve(id)</N>, <N>revoke(id)</N>, <N>execute(id)</N>, <N>cancel(id)</N>, and through
          proposals only <N>addSigner</N>, <N>removeSigner</N>, <N>setThreshold</N>, <N>setName</N>. Reads: <N>info</N>, <N>signers</N>, <N>getProposal(s)</N>,{" "}
          <N>approvalsOf</N>, <N>approved(id, signer)</N>, <N>proposalCount</N>. Treasury pages are <N>/t/&lt;address&gt;</N> and wallets{" "}
          <N>/w/&lt;wallet&gt;</N>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Team treasuries: funds that move only when enough of a team&apos;s signers approve, with every proposal and approval on-chain.</p>}
      sections={sections}
    />
  );
}
