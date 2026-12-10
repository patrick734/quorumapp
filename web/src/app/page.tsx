import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Lookup } from "@/components/lookup";
import { Latest, Mine } from "@/components/treasury-list";

const STEPS = [
  ["Pick your signers", "Add the wallets of the people who share the money: your team, your DAO's council, your co-founders. Say how many must agree, like 2 of 3."],
  ["Send it funds", "The treasury is its own address. Send it HYPE, tokens or NFTs from anywhere."],
  ["Propose, approve, run", "A signer proposes a payment. Once enough signers approve, any of them runs it. Until then, nothing moves."],
] as const;

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="grid gap-6 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end">
          <div>
            <span className="label !text-sea">Team treasuries on Elysium mainnet</span>
            <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
              Shared money, <span className="text-gold">shared keys.</span>
            </h1>
            <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
              When one person holds a team&apos;s funds, one lost key or one bad day is enough to lose them. A Quorum treasury needs several of you to agree before
              any HYPE, token or NFT leaves it, and every proposal and approval is on-chain for everyone to see.
            </p>
          </div>
          <ol className="space-y-4 border border-line bg-panel-2 p-4">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="num text-[12px] text-sea">{String(i + 1).padStart(2, "0")}</span>
                <span>
                  <span className="block text-[14px] font-semibold text-text">{t}</span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-soft">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <Latest index="01" />
        <Mine index="02" />
        <Lookup index="03" />
        <Contracts index="04" />
      </main>
      <Footer />
    </div>
  );
}
