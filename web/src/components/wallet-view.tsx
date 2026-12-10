"use client";

import type { Address } from "viem";
import { useAccount } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { useNames } from "@/lib/coins";
import { same } from "@/lib/quorum";
import { WalletTreasuries } from "./treasury-list";

/** The treasuries a wallet signs for. */
export function WalletView({ wallet }: { wallet: Address }) {
  const { address } = useAccount();
  const names = useNames([wallet]);
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Treasuries appear here once the contract is live.</p>;
  const mine = same(address, wallet);
  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <span className="label">Wallet</span>
        <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{names(wallet) ?? (mine ? "You" : "Signer")}</h1>
        <p className="num mt-1 break-all text-[12px] text-muted">
          {wallet}
          {mine ? " · you" : ""}
        </p>
      </div>
      <div className="panel min-w-0 space-y-2.5 p-4 sm:p-5">
        <span className="label block">Signs for</span>
        <WalletTreasuries wallet={wallet} you={mine} />
      </div>
    </div>
  );
}
