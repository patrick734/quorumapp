"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { TransactionReceipt } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { ELYSIUM } from "@/config/site";
import { explorerTx } from "@/lib/chain";
import { confirmed, explain, useReadyWallet } from "@/lib/hooks";

export type Msg = { text: string; tx?: string } | null;
type Hash = `0x${string}`;

/** Runs a write: wallet checks, confirmation, a message, and a refresh. Resolves to the receipt, or null if it failed. */
export function useSend() {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const { address } = useAccount();
  /** Checks the call against the chain first, so a failing one shows the contract's reason (whatever the wallet reports) and never opens the wallet. */
  const checked = (async (args: Parameters<typeof writeContractAsync>[0]) => {
    if (pc && address) await pc.simulateContract({ ...(args as object), account: address } as Parameters<NonNullable<typeof pc>["simulateContract"]>[0]);
    return writeContractAsync(args);
  }) as typeof writeContractAsync;
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async (send: (w: typeof writeContractAsync) => Promise<Hash>, done: string): Promise<TransactionReceipt | null> => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      setBusy("Confirm in your wallet…");
      const hash = await send(checked);
      setBusy("Confirming…");
      const receipt = await confirmed(pc!, hash);
      setMsg({ text: done, tx: hash });
      await qc.invalidateQueries();
      return receipt;
    } catch (e) {
      setMsg({ text: explain(e) });
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { busy, msg, run };
}

export function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className="num text-[12px] text-soft">
      {msg.text}{" "}
      {msg.tx && (
        <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
          tx ↗
        </a>
      )}
    </p>
  );
}

/** A quick-pick chip. */
export const chip = (on: boolean) => `chip cursor-pointer ${on ? "border-gold/60 text-gold" : "text-muted hover:text-soft"}`;

/** Days, hours or minutes left until `t`, or how long ago it was. */
export function until(t: number, now: number): string {
  const s = t - now;
  const a = Math.abs(s);
  const v = a >= 86_400 ? `${Math.floor(a / 86_400)}d ${Math.floor((a % 86_400) / 3600)}h` : a >= 3600 ? `${Math.floor(a / 3600)}h ${Math.floor((a % 3600) / 60)}m` : `${Math.max(1, Math.floor(a / 60))}m`;
  return s >= 0 ? `in ${v}` : `${v} ago`;
}

/** A text box's byte count against its limit, shown under it. */
export function Count({ used, max }: { used: number; max: number }) {
  return <span className={`num text-[11px] ${used > max ? "text-amber" : "text-dim"}`}>{`${used}/${max}`}</span>;
}

export const field = "num h-10 w-full border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60";
export const area = "w-full resize-y border border-line bg-panel-2 px-3 py-2.5 text-[14px] leading-relaxed outline-none focus:border-gold/60";
