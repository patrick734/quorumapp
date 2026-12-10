"use client";

import Link from "next/link";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { short } from "@/lib/format";
import { hype, same, toneClass, useLatestTreasuries, useWalletTreasuries, type Treasury } from "@/lib/quorum";
import { TreasuryForm } from "./treasury-form";
import { Section } from "./ui";

/** Treasuries as cards: name, how many must approve, what it holds. */
export function TreasuryCards({ list, me }: { list: Treasury[]; me?: Address }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((t) => {
        const signer = t.signers.some((s) => same(s, me));
        return (
          <Link key={t.address} href={`/t/${t.address}`} className="block min-w-0 border border-line bg-panel-2 p-3.5 hover:border-gold/50">
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-text">{t.name}</span>
                <span className="num block truncate text-[11px] text-muted">{short(t.address)}</span>
              </span>
              <span className={`chip flex-none ${signer ? toneClass.sea : toneClass.gold}`}>
                {t.threshold} of {t.signers.length}
              </span>
            </span>
            <span className="num mt-2.5 block text-[12.5px] text-gold">{hype(t.balance)}</span>
            <span className="num mt-1 block text-[12px] text-muted">
              {t.signers.length} signer{t.signers.length === 1 ? "" : "s"} · {t.proposals} proposal{t.proposals === 1 ? "" : "s"}
              {signer ? " · you sign" : ""}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** The newest treasuries. */
export function Latest({ index }: { index: string }) {
  const { address } = useAccount();
  const { list, count, loading } = useLatestTreasuries(SITE.quorum.latest);
  return (
    <Section id="treasuries" index={index} title="Latest treasuries" right={count ? <span className="num text-[11.5px] text-muted">{count} in all</span> : undefined}>
      {!IS_LIVE ? (
        <p className="text-[13px] text-muted">Treasuries appear here once the contract is live.</p>
      ) : loading ? (
        <p className="text-[13px] text-muted">Loading…</p>
      ) : list.length ? (
        <TreasuryCards list={list} me={address} />
      ) : (
        <p className="text-[13px] text-muted">No treasuries yet. Make the first one below.</p>
      )}
      <p className="mt-2 text-[12px] text-muted">Anyone can make a treasury and name it anything. Check who its signers are before you send it funds.</p>
    </Section>
  );
}

/** Make a treasury, and the connected wallet's treasuries. */
export function Mine({ index }: { index: string }) {
  const { address } = useAccount();
  return (
    <Section id="make" index={index} title="Make a treasury">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <TreasuryForm />
        </div>
        <div className="min-w-0 space-y-2.5">
          <span className="label block">Treasuries you sign for</span>
          {IS_LIVE && address ? <WalletTreasuries wallet={address} you /> : <p className="text-[13px] text-muted">Treasuries you sign for show here once you connect.</p>}
        </div>
      </div>
    </Section>
  );
}

/** Treasuries a wallet signs for now, newest first. */
export function WalletTreasuries({ wallet, you = false }: { wallet: Address; you?: boolean }) {
  const { list, loading } = useWalletTreasuries(wallet);
  if (loading) return <p className="text-[13px] text-muted">Loading…</p>;
  if (!list.length) return <p className="text-[13px] text-muted">{you ? "You don't sign for a treasury yet." : "Not a signer on any treasury."}</p>;
  return (
    <div className="divide-y divide-line border border-line">
      {list.map((t) => (
        <Link key={t.address} href={`/t/${t.address}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-3 hover:bg-panel-2">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] text-text">{t.name}</span>
            <span className="num block truncate text-[11.5px] text-muted">
              {short(t.address)} · {hype(t.balance)} · {t.proposals} proposal{t.proposals === 1 ? "" : "s"}
            </span>
          </span>
          <span className={`chip ${toneClass.gold}`}>
            {t.threshold} of {t.signers.length}
          </span>
        </Link>
      ))}
    </div>
  );
}
