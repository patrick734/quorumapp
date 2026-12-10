"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts({ index }: { index: string }) {
  const a = SITE.addresses;
  const Q = SITE.quorum;
  const rows: [string, string][] = [
    ["Quorum (makes treasuries)", a.quorum],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "Each treasury is its own contract. HYPE, tokens and NFTs sent to it can only leave through a proposal its signers approve.",
    "Only a signer can propose. A proposal runs only once at least the set number of signers have approved it, and nobody can run it before then, not even the person who made the treasury.",
    `Signers can take back an approval until the proposal runs. A proposal that isn't run within its window (up to ${Q.maxExpiryDays} days) expires and can't run later.`,
    "Adding or removing a signer, changing how many must approve, and renaming are proposals too. Nobody can change a treasury on their own.",
    "A removed signer's approvals stop counting, even if they're added back later.",
    "The Quorum team has no key to any treasury and can't move, freeze or change one. The only thing it controls is the one-time fee for making new treasuries (never above 1 HYPE).",
  ];
  return (
    <Section id="contracts" index={index} title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="space-y-3 self-start">
          <div className="divide-y divide-line border border-line">
            {rows.map(([label, addr]) => (
              <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
                <span className="text-[13px] text-soft">{label}</span>
                {addr ? (
                  <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                    {addr} ↗
                  </a>
                ) : (
                  <span className="num text-[11.5px] text-dim">at launch</span>
                )}
              </div>
            ))}
          </div>
          <p className="text-[12px] leading-relaxed text-muted">
            The contract enforces the rules above, nothing more. It can&apos;t tell a good payment from a bad one: signers should read every proposal before they
            approve, and only make treasuries with people they trust. Keep signer wallets safe: anyone holding enough of them controls the treasury.
          </p>
        </div>
      </div>
    </Section>
  );
}
