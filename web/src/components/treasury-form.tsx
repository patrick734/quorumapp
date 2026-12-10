"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseEventLogs, type Address } from "viem";
import { useAccount } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { quorumAbi, quorumTreasuryAbi } from "@/lib/abis";
import { quorum, useNames } from "@/lib/coins";
import { short } from "@/lib/format";
import { explain, useReadyWallet } from "@/lib/hooks";
import { daysText, hype, same, textBytes, useCreateFee, useWalletInput } from "@/lib/quorum";
import { Count, Note, chip, field, useSend } from "./send";

/** The factory's ABI with the treasury's errors, so a rejected setup explains itself. */
export const factoryAbi = [...quorumAbi, ...quorumTreasuryAbi.filter((x) => x.type === "error")] as const;

/** Add one signer by 0x… or name.ely. */
function AddSigner({ onAdd, taken }: { onAdd: (a: Address) => void; taken: Address[] }) {
  const [text, setText] = useState("");
  const w = useWalletInput(text);
  const dup = !!w.address && taken.some((t) => same(t, w.address));
  const add = () => {
    if (!w.address || dup) return;
    onAdd(w.address);
    setText("");
  };
  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="0x… or name.ely"
          aria-label="add signer"
          spellCheck={false}
          className={`${field} min-w-0 flex-1`}
        />
        <button type="button" onClick={add} disabled={!w.address || dup} className="btn h-10 flex-none">
          {w.looking ? "Looking up…" : "Add"}
        </button>
      </div>
      {dup && <p className="text-[12px] text-amber">Already a signer.</p>}
      {w.unknown && text.trim().length > 3 && <p className="text-[12px] text-muted">Type a full 0x… address or a registered name.ely.</p>}
    </div>
  );
}

/** Make a treasury: a name, its signers, how many must approve, and how long proposals stay open. */
export function TreasuryForm() {
  const router = useRouter();
  const { address } = useAccount();
  const C = SITE.quorum;
  const fee = useCreateFee();
  const [name, setName] = useState("");
  const [extra, setExtra] = useState<Address[]>([]);
  const [threshold, setThreshold] = useState(1);
  const [expiry, setExpiry] = useState<number>(C.defaultExpiryDays);
  const send = useSend();
  const { ensure } = useReadyWallet();
  const [connectErr, setConnectErr] = useState<string | null>(null);
  const signers = address ? [address, ...extra.filter((a) => !same(a, address))] : extra;
  const names = useNames(signers);

  if (!IS_LIVE) return <p className="text-[13px] text-muted">You can make a treasury once the contract is live.</p>;
  if (!address)
    return (
      <div className="space-y-2">
        <p className="text-[13px] text-soft">Connect your wallet to make a treasury, or to see the ones you sign for.</p>
        <button
          type="button"
          onClick={() => {
            setConnectErr(null);
            ensure().catch((e) => setConnectErr(explain(e)));
          }}
          className="btn btn-gold"
        >
          Connect wallet
        </button>
        {connectErr && <p className="num text-[12px] text-amber">{connectErr}</p>}
      </div>
    );

  const t = Math.min(Math.max(1, threshold), signers.length);
  const nameLen = textBytes(name.trim());
  const problem =
    nameLen === 0
      ? "Give the treasury a name."
      : nameLen > C.maxName
        ? `Keep the name to ${C.maxName} characters.`
        : signers.length > C.maxSigners
          ? `At most ${C.maxSigners} signers.`
          : fee === undefined
            ? "Reading the fee…"
            : null;

  const make = async () => {
    const r = await send.run(
      (w) => w({ ...quorum, abi: factoryAbi, functionName: "create", args: [name.trim(), signers, t, expiry], value: fee! }),
      "Your treasury is ready. Opening it…",
    );
    const made = r && parseEventLogs({ abi: quorumAbi, logs: r.logs, eventName: "Created" })[0];
    if (made) router.push(`/t/${made.args.treasury}`);
  };

  return (
    <div className="space-y-4">
      <label className="block space-y-1.5">
        <span className="label block">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Team, project or DAO name" aria-label="treasury name" className={field} />
        <Count used={nameLen} max={C.maxName} />
      </label>
      <div className="space-y-1.5">
        <span className="label block">Signers · {signers.length}</span>
        <div className="divide-y divide-line border border-line">
          {signers.map((s) => (
            <div key={s} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="num min-w-0 truncate text-[12.5px] text-soft">
                {names(s) ? `${names(s)} · ${short(s)}` : s}
                {same(s, address) ? " (you)" : ""}
              </span>
              {!same(s, address) && (
                <button type="button" onClick={() => setExtra((x) => x.filter((a) => !same(a, s)))} className="num flex-none text-[11px] text-muted hover:text-amber" aria-label={`remove ${s}`}>
                  remove
                </button>
              )}
            </div>
          ))}
        </div>
        {signers.length < C.maxSigners && <AddSigner onAdd={(a) => setExtra((x) => [...x, a])} taken={signers} />}
        <p className="text-[12px] text-muted">You&apos;re a signer. Add your teammates&apos; wallets. Signers can be added or removed later, with the treasury&apos;s approval.</p>
      </div>
      <div className="space-y-1.5">
        <span className="label block">Approvals needed</span>
        <div className="flex flex-wrap gap-2">
          {signers.map((_, i) => (
            <button key={i} type="button" onClick={() => setThreshold(i + 1)} className={chip(t === i + 1)}>
              {i + 1} of {signers.length}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-muted">
          {t === 1 && signers.length > 1
            ? "Any one signer can move funds alone. Most teams pick a majority."
            : `Nothing moves until ${t} of the ${signers.length} signers approve.`}
        </p>
      </div>
      <div className="space-y-1.5">
        <span className="label block">Proposals stay open for</span>
        <div className="flex flex-wrap gap-2">
          {C.expiryDays.map((d) => (
            <button key={d} type="button" onClick={() => setExpiry(d)} className={chip(expiry === d)}>
              {daysText(d)}
            </button>
          ))}
        </div>
        <p className="text-[12px] text-muted">A proposal that isn&apos;t run in time expires and can&apos;t be run any more.</p>
      </div>
      <button type="button" onClick={() => void make()} disabled={!!problem || !!send.busy} className="btn btn-gold h-12 w-full">
        {send.busy ?? `Make the treasury${fee ? ` · ${hype(fee)}` : fee === 0n ? " · free" : ""}`}
      </button>
      {problem && <p className="text-[12px] text-muted">{problem}</p>}
      <p className="text-[12px] text-muted">Making a treasury costs a one-time fee. Using it is free beyond gas, and nobody but its signers can move what it holds.</p>
      <Note msg={send.msg} />
    </div>
  );
}
