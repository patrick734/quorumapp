"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { encodeFunctionData, isHex, type Address, type Hex } from "viem";
import { useAccount, usePublicClient, useSendTransaction } from "wagmi";
import { useQueryClient } from "@tanstack/react-query";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { erc20Abi, quorumTreasuryAbi } from "@/lib/abis";
import { explorerAddress } from "@/lib/chain";
import { useNames } from "@/lib/coins";
import { short } from "@/lib/format";
import { confirmed, explain, useMounted, useNow, useReadyWallet } from "@/lib/hooks";
import {
  STATUS,
  actionOf,
  amountText,
  daysText,
  hype,
  isHexAddress,
  late,
  proposalStatus,
  ready,
  same,
  textBytes,
  toUnits,
  toneClass,
  treasuryOf,
  useProposals,
  useTokenBalances,
  useTokenMeta,
  useTreasury,
  useWalletInput,
  whenText,
  type Action,
  type Proposal,
  type Treasury,
} from "@/lib/quorum";
import { Count, Note, area, chip, field, until, useSend, type Msg } from "./send";

export function Box({ title, tone, children }: { title: string; tone?: "gold" | "amber"; children: React.ReactNode }) {
  const border = tone === "gold" ? "border-gold/40" : tone === "amber" ? "border-amber/50" : "";
  const text = tone === "gold" ? "!text-gold" : tone === "amber" ? "!text-amber" : "";
  return (
    <div className={`panel space-y-2.5 p-4 sm:p-5 ${border}`}>
      <span className={`label block ${text}`}>{title}</span>
      {children}
    </div>
  );
}

export function Fact({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="min-w-0 border border-line bg-panel-2 px-3 py-2.5" title={title ?? value}>
      <span className="label block truncate">{label}</span>
      <span className="num mt-1 block break-words text-[13.5px] text-soft">{value}</span>
    </div>
  );
}

const TOKENS_KEY = (t: Address) => `quorum:tokens:${t.toLowerCase()}`;

/** Tokens to show for a treasury: the $QUORUM token, ones its proposals sent, and ones the viewer added here. */
function useWatchedTokens(t: Address, fromProposals: Address[]) {
  const [mine, setMine] = useState<Address[]>([]);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(TOKENS_KEY(t)) ?? "[]");
      if (Array.isArray(v)) setMine(v.filter((x) => typeof x === "string" && isHexAddress(x)));
    } catch {}
  }, [t]);
  const add = (a: Address) => {
    const next = [...mine.filter((x) => !same(x, a)), a];
    setMine(next);
    try {
      localStorage.setItem(TOKENS_KEY(t), JSON.stringify(next));
    } catch {}
  };
  const base = SITE.addresses.token ? [SITE.addresses.token as Address] : [];
  return { tokens: [...base, ...fromProposals, ...mine], add };
}

/** One treasury: its funds, its signers, its proposals, and (for signers) a way to propose and approve. */
export function TreasuryView({ address: tAddr }: { address: Address }) {
  const { address } = useAccount();
  const mounted = useMounted();
  const { t, isTreasury, loading } = useTreasury(tAddr);
  const [page, setPage] = useState(0);
  const { list, pages, loading: pLoading } = useProposals(t, page);
  const names = useNames(t ? t.signers : []);
  const sentTokens = list.flatMap((p) => {
    const a = actionOf(p, tAddr);
    return a.kind === "token" ? [a.token] : [];
  });
  const watched = useWatchedTokens(tAddr, sentTokens);
  if (!IS_LIVE) return <p className="panel p-5 text-[14px] text-soft">Treasuries appear here once the contract is live.</p>;
  if (loading) return <p className="panel p-5 text-[14px] text-muted">Loading treasury…</p>;
  if (!t || !isTreasury)
    return (
      <p className="panel p-5 text-[14px] text-soft">
        {tAddr} isn&apos;t a Quorum treasury.{" "}
        <Link href={`/w/${tAddr}`} className="text-sea hover:underline">
          See the treasuries this wallet signs for ↗
        </Link>
      </p>
    );
  const signer = t.signers.some((s) => same(s, address));

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="label">Treasury</span>
            <h1 className="mt-1 break-words text-[24px] font-semibold tracking-tight sm:text-[32px]">{t.name}</h1>
            <a href={explorerAddress(t.address)} target="_blank" rel="noreferrer" className="num mt-1 block break-all text-[12px] text-muted hover:text-sea">
              {t.address} ↗
            </a>
          </div>
          <span className="flex flex-wrap gap-2">
            <span className={`chip ${toneClass.gold}`}>
              {t.threshold} of {t.signers.length} to approve
            </span>
            {signer && <span className={`chip ${toneClass.sea}`}>You sign</span>}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Fact label="HYPE held" value={hype(t.balance)} />
          <Fact label="Approvals" value={`${t.threshold} of ${t.signers.length} signers`} />
          <Fact label="Proposals" value={String(t.proposals)} />
          <Fact label="Open for" value={daysText(t.expiryDays)} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-4">
          {signer && <ProposeBox t={t} tokens={watched.tokens} />}
          <div className="panel min-w-0 space-y-2.5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="label">Proposals</span>
              {pages > 1 && (
                <span className="flex items-center gap-2">
                  <button type="button" onClick={() => setPage(page - 1)} disabled={page === 0} className="btn h-8 !px-3">
                    ←
                  </button>
                  <span className="num text-[11.5px] text-muted">
                    {page + 1}/{pages}
                  </span>
                  <button type="button" onClick={() => setPage(page + 1)} disabled={page + 1 >= pages} className="btn h-8 !px-3">
                    →
                  </button>
                </span>
              )}
            </div>
            {pLoading ? (
              <p className="text-[13px] text-muted">Loading…</p>
            ) : list.length ? (
              list.map((p) => <ProposalCard key={p.id.toString()} p={p} t={t} me={address} signer={signer} />)
            ) : (
              <p className="text-[13px] text-muted">{signer ? "No proposals yet. Propose the first one above." : "No proposals yet."}</p>
            )}
          </div>
        </div>
        <div className="min-w-0 space-y-4 self-start">
          <Box title="Signers">
            <div className="divide-y divide-line border border-line">
              {t.signers.map((s) => (
                <Link key={s} href={`/w/${s}`} className="num block truncate px-3 py-2 text-[12.5px] text-soft hover:text-sea">
                  {(names(s) ? `${names(s)} · ${short(s)}` : short(s)) + (same(s, address) ? " (you)" : "")}
                </Link>
              ))}
            </div>
            <p className="text-[12px] text-muted">
              Any {t.threshold === 1 ? "one signer" : `${t.threshold} of them`} can move funds. Changing signers is a proposal too.
            </p>
          </Box>
          <Balances t={t} tokens={watched.tokens} onAdd={watched.add} />
          <FundBox t={t} />
          {mounted && !address && <p className="text-[12.5px] text-muted">Connect a signer&apos;s wallet to propose and approve.</p>}
        </div>
      </div>
    </div>
  );
}

/** HYPE and token balances. */
function Balances({ t, tokens, onAdd }: { t: Treasury; tokens: Address[]; onAdd: (a: Address) => void }) {
  const { list } = useTokenBalances(t.address, tokens);
  const [text, setText] = useState("");
  const ok = isHexAddress(text);
  return (
    <Box title="Holdings">
      <div className="divide-y divide-line border border-line">
        <div className="flex justify-between gap-3 px-3 py-2">
          <span className="text-[13px] text-soft">HYPE</span>
          <span className="num text-[12.5px] text-text">{amountText(t.balance)}</span>
        </div>
        {list.map((b) => (
          <div key={b.token} className="flex justify-between gap-3 px-3 py-2">
            <a href={explorerAddress(b.token)} target="_blank" rel="noreferrer" className="min-w-0 truncate text-[13px] text-soft hover:text-sea">
              {b.symbol ? `$${b.symbol}` : short(b.token)}
            </a>
            <span className="num text-[12.5px] text-text">{amountText(b.balance, b.decimals)}</span>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value.trim())} placeholder="Token address 0x…" aria-label="watch token" spellCheck={false} className={`${field} min-w-0 flex-1`} />
        <button
          type="button"
          onClick={() => {
            onAdd(text as Address);
            setText("");
          }}
          disabled={!ok}
          className="btn h-10 flex-none"
        >
          Show
        </button>
      </div>
      <p className="text-[12px] text-muted">Add a token to see its balance here (kept in this browser). NFTs can be held too.</p>
    </Box>
  );
}

/** Send HYPE into the treasury from the connected wallet. */
function FundBox({ t }: { t: Treasury }) {
  const [amt, setAmt] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const { ensure } = useReadyWallet();
  const { sendTransactionAsync } = useSendTransaction();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const qc = useQueryClient();
  const v = toUnits(amt);
  const fund = async () => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      setBusy("Confirm in your wallet…");
      const hash = await sendTransactionAsync({ to: t.address, value: v!, chainId: ELYSIUM.id });
      setBusy("Confirming…");
      await confirmed(pc!, hash);
      setMsg({ text: `Sent ${hype(v!)} to the treasury.`, tx: hash });
      setAmt("");
      await qc.invalidateQueries();
    } catch (e) {
      setMsg({ text: explain(e) });
    } finally {
      setBusy(null);
    }
  };
  return (
    <Box title="Add HYPE">
      <p className="text-[12.5px] text-muted">Anyone can send HYPE or tokens to the treasury&apos;s address. Only its signers can move them out.</p>
      <div className="flex gap-2">
        <input value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="Amount in HYPE" inputMode="decimal" aria-label="fund amount" className={`${field} min-w-0 flex-1`} />
        <button type="button" onClick={() => void fund()} disabled={!v || !!busy} className="btn h-10 flex-none">
          {busy ?? "Send"}
        </button>
      </div>
      <Note msg={msg} />
    </Box>
  );
}

/** A proposal's action in words. */
export function ActionText({ a, t }: { a: Action; t: Address }) {
  const wallets = a.kind === "send" || a.kind === "token" ? [a.to] : a.kind === "addSigner" || a.kind === "removeSigner" ? [a.wallet] : a.kind === "call" ? [a.to] : [];
  const names = useNames(wallets);
  const meta = useTokenMeta(a.kind === "token" ? [a.token] : []);
  const w = (x: Address) => (
    <Link href={same(x, t) ? `/t/${x}` : `/w/${x}`} className="num text-soft hover:text-sea">
      {names(x) ?? short(x)}
    </Link>
  );
  if (a.kind === "send")
    return (
      <>
        Send <b className="text-text">{hype(a.value)}</b> to {w(a.to)}
      </>
    );
  if (a.kind === "token") {
    const m = meta(a.token);
    return (
      <>
        Send <b className="text-text">{m ? `${amountText(a.amount, m.decimals)} ${m.symbol ? `$${m.symbol}` : ""}` : `${a.amount.toString()} units of ${short(a.token)}`}</b> to{" "}
        {w(a.to)}
      </>
    );
  }
  if (a.kind === "addSigner") return <>Add {w(a.wallet)} as a signer</>;
  if (a.kind === "removeSigner") return <>Remove {w(a.wallet)} as a signer</>;
  if (a.kind === "threshold") return <>Change approvals needed to {a.threshold}</>;
  if (a.kind === "rename") return <>Rename the treasury to &ldquo;{a.name}&rdquo;</>;
  if (a.kind !== "call") return null;
  return (
    <>
      Call {w(a.to)}
      {a.value ? (
        <>
          {" "}
          with <b className="text-text">{hype(a.value)}</b>
        </>
      ) : null}{" "}
      <span className="num text-[11.5px] text-muted">
        ({a.selector}, {a.bytes} bytes)
      </span>
    </>
  );
}

function ProposalCard({ p, t, me, signer }: { p: Proposal; t: Treasury; me?: Address; signer: boolean }) {
  const now = useNow();
  const mounted = useMounted();
  const n = mounted ? now : 0;
  const st = proposalStatus(p, t, n);
  const names = useNames([p.proposer, ...t.signers]);
  const send = useSend();
  const open = p.status === STATUS.Open && !late(p, n);
  const mine = p.approvedBy.some((a) => same(a, me));
  const a = actionOf(p, t.address);
  const c = treasuryOf(t.address);
  const who = (x: Address) => (names(x) ?? short(x)) + (same(x, me) ? " (you)" : "");
  return (
    <div id={`p-${p.id}`} className={`scroll-mt-24 border bg-panel-2 p-3.5 ${ready(p, t, n) ? "border-amber/50" : "border-line"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="min-w-0 text-[14px] leading-relaxed text-soft">
          <span className="num text-[12px] text-dim">#{p.id.toString()} </span>
          <ActionText a={a} t={t.address} />
        </span>
        <span className={`chip flex-none ${toneClass[st.tone]}`}>{st.text}</span>
      </div>
      {p.description && <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] text-text">{p.description}</p>}
      <p className="num mt-2 text-[11.5px] text-muted">
        Proposed by {who(p.proposer)}
        {mounted ? ` · ${whenText(p.createdAt)}` : ""}
        {p.status === STATUS.Open && mounted && !late(p, n) ? ` · expires ${until(p.expiresAt, n)}` : ""}
        {p.status === STATUS.Executed && mounted ? ` · run ${whenText(p.doneAt)}` : ""}
      </p>
      {p.status === STATUS.Open && (
        <p className="num mt-1 text-[11.5px] text-muted">
          Approved by {p.approvedBy.length ? p.approvedBy.map(who).join(", ") : "nobody yet"} · {p.approvals} of {t.threshold} needed
        </p>
      )}
      {a.kind === "call" && p.status === STATUS.Open && (
        <p className="mt-1.5 text-[12px] text-amber">A custom call: check what it does on the explorer before you approve it.</p>
      )}
      {signer && open && (
        <div className="mt-3 flex flex-wrap gap-2">
          {!mine ? (
            <button type="button" onClick={() => void send.run((w) => w({ ...c, functionName: "approve", args: [p.id] }), "Approved.")} disabled={!!send.busy} className="btn btn-gold h-9">
              {send.busy ?? "Approve"}
            </button>
          ) : (
            <button type="button" onClick={() => void send.run((w) => w({ ...c, functionName: "revoke", args: [p.id] }), "Approval taken back.")} disabled={!!send.busy} className="btn h-9">
              {send.busy ?? "Take back approval"}
            </button>
          )}
          {p.approvals >= t.threshold && (
            <button type="button" onClick={() => void send.run((w) => w({ ...c, functionName: "execute", args: [p.id] }), "Done: it ran.")} disabled={!!send.busy} className="btn btn-gold h-9">
              Run it
            </button>
          )}
          {same(p.proposer, me) && (
            <button type="button" onClick={() => void send.run((w) => w({ ...c, functionName: "cancel", args: [p.id] }), "Withdrawn.")} disabled={!!send.busy} className="btn h-9">
              Withdraw
            </button>
          )}
        </div>
      )}
      <div className="mt-1.5">
        <Note msg={send.msg} />
      </div>
    </div>
  );
}

type Tab = "send" | "token" | "signers" | "call";

/** Signers propose: a HYPE payment, a token payment, a change of signers or approvals, or any call. */
function ProposeBox({ t, tokens }: { t: Treasury; tokens: Address[] }) {
  const [tab, setTab] = useState<Tab>("send");
  const [note, setNote] = useState("");
  const send = useSend();
  const max = SITE.quorum.maxDescription;
  const len = textBytes(note.trim());
  const c = treasuryOf(t.address);
  const propose = (to: Address, value: bigint, data: Hex, done = "Proposed. It runs once enough signers approve.") =>
    void send.run((w) => w({ ...c, functionName: "propose", args: [to, value, data, note.trim()] }), done).then((r) => r && setNote(""));
  const noteField = (
    <label className="block space-y-1.5">
      <span className="label block">Note for the other signers</span>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="What it's for (optional, public)" aria-label="proposal note" className={area} />
      <Count used={len} max={max} />
    </label>
  );
  const tabs: [Tab, string][] = [
    ["send", "Send HYPE"],
    ["token", "Send a token"],
    ["signers", "Signers & settings"],
    ["call", "Custom call"],
  ];
  return (
    <Box title="Propose" tone="gold">
      <div className="flex flex-wrap gap-2">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={chip(tab === k)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "signers" && noteField}
      {tab === "send" && <SendForm busy={!!send.busy} noteBad={len > max} onPropose={(to, v) => propose(to, v, "0x")} t={t} note={noteField} />}
      {tab === "token" && <TokenForm busy={!!send.busy} noteBad={len > max} onPropose={propose} t={t} tokens={tokens} note={noteField} />}
      {tab === "signers" && <SignersForm busy={!!send.busy} noteBad={len > max} onPropose={propose} t={t} />}
      {tab === "call" && <CallForm busy={!!send.busy} noteBad={len > max} onPropose={propose} note={noteField} />}
      {send.busy && <p className="num text-[12px] text-muted">{send.busy}</p>}
      <Note msg={send.msg} />
      <p className="text-[12px] text-muted">Proposing counts as your approval. {t.threshold > 1 ? `It needs ${t.threshold - 1} more.` : "It can run right away."}</p>
    </Box>
  );
}

type FormProps = { busy: boolean; noteBad: boolean; note?: React.ReactNode };

function WalletField({ label, text, setText, w }: { label: string; text: string; setText: (s: string) => void; w: ReturnType<typeof useWalletInput> }) {
  return (
    <label className="block space-y-1.5">
      <span className="label block">{label}</span>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="0x… or name.ely" aria-label={label.toLowerCase()} spellCheck={false} className={field} />
      {w.looking && <span className="text-[12px] text-muted">Looking up…</span>}
      {w.unknown && text.trim().length > 3 && <span className="text-[12px] text-muted">Type a full 0x… address or a registered name.ely.</span>}
    </label>
  );
}

function SendForm({ busy, noteBad, note, onPropose, t }: FormProps & { onPropose: (to: Address, v: bigint) => void; t: Treasury }) {
  const [toText, setTo] = useState("");
  const [amt, setAmt] = useState("");
  const w = useWalletInput(toText);
  const v = toUnits(amt);
  const short_ = v !== undefined && v > t.balance;
  return (
    <div className="space-y-3">
      <WalletField label="To" text={toText} setText={setTo} w={w} />
      <label className="block space-y-1.5">
        <span className="label block">Amount (HYPE)</span>
        <input value={amt} onChange={(e) => setAmt(e.target.value)} inputMode="decimal" aria-label="amount" className={field} />
        {short_ && <span className="text-[12px] text-amber">The treasury holds {hype(t.balance)} now. It can be topped up before this runs.</span>}
      </label>
      {note}
      <button type="button" onClick={() => onPropose(w.address!, v!)} disabled={!w.address || !v || noteBad || busy} className="btn btn-gold h-11 w-full">
        {v && w.address ? `Propose sending ${hype(v)}` : "Propose"}
      </button>
    </div>
  );
}

function TokenForm({ busy, noteBad, note, onPropose, t, tokens }: FormProps & { onPropose: (to: Address, v: bigint, data: Hex) => void; t: Treasury; tokens: Address[] }) {
  const [tokenText, setToken] = useState("");
  const [toText, setTo] = useState("");
  const [amt, setAmt] = useState("");
  const w = useWalletInput(toText);
  const token = isHexAddress(tokenText) ? (tokenText.trim() as Address) : undefined;
  const { list } = useTokenBalances(t.address, [...tokens, ...(token ? [token] : [])]);
  const held = list.find((b) => same(b.token, token));
  const v = held ? toUnits(amt, held.decimals, 2n ** 256n) : undefined;
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <span className="label block">Token</span>
        {list.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {list.map((b) => (
              <button key={b.token} type="button" onClick={() => setToken(b.token)} className={chip(same(b.token, token))}>
                {b.symbol ? `$${b.symbol}` : short(b.token)} · {amountText(b.balance, b.decimals)}
              </button>
            ))}
          </div>
        )}
        <input value={tokenText} onChange={(e) => setToken(e.target.value.trim())} placeholder="Token address 0x…" aria-label="token" spellCheck={false} className={field} />
        {token && !held && <span className="text-[12px] text-muted">Reading the token…</span>}
      </div>
      <WalletField label="To" text={toText} setText={setTo} w={w} />
      <label className="block space-y-1.5">
        <span className="label block">Amount{held?.symbol ? ` ($${held.symbol})` : ""}</span>
        <input value={amt} onChange={(e) => setAmt(e.target.value)} inputMode="decimal" aria-label="token amount" className={field} />
        {held && v !== undefined && v > held.balance && <span className="text-[12px] text-amber">The treasury holds {amountText(held.balance, held.decimals)} now.</span>}
      </label>
      {note}
      <button
        type="button"
        onClick={() => onPropose(token!, 0n, encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [w.address!, v!] }))}
        disabled={!token || !held || !w.address || !v || noteBad || busy}
        className="btn btn-gold h-11 w-full"
      >
        Propose the payment
      </button>
    </div>
  );
}

function SignersForm({ busy, noteBad, onPropose, t }: FormProps & { onPropose: (to: Address, v: bigint, data: Hex) => void; t: Treasury }) {
  const [addText, setAdd] = useState("");
  const [rename, setRename] = useState("");
  const w = useWalletInput(addText);
  const names = useNames(t.signers);
  const self = (data: Hex) => onPropose(t.address, 0n, data);
  const dup = !!w.address && t.signers.some((s) => same(s, w.address));
  const nameLen = textBytes(rename.trim());
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <WalletField label="Add a signer" text={addText} setText={setAdd} w={w} />
        {dup && <span className="text-[12px] text-amber">Already a signer.</span>}
        <button
          type="button"
          onClick={() => self(encodeFunctionData({ abi: quorumTreasuryAbi, functionName: "addSigner", args: [w.address!] }))}
          disabled={!w.address || dup || t.signers.length >= SITE.quorum.maxSigners || noteBad || busy}
          className="btn h-10 w-full"
        >
          Propose adding them
        </button>
      </div>
      <div className="space-y-1.5">
        <span className="label block">Remove a signer</span>
        <div className="flex flex-wrap gap-2">
          {t.signers.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => self(encodeFunctionData({ abi: quorumTreasuryAbi, functionName: "removeSigner", args: [s] }))}
              disabled={t.signers.length - 1 < t.threshold || noteBad || busy}
              className="chip cursor-pointer text-muted hover:text-amber disabled:cursor-not-allowed disabled:opacity-50"
            >
              {names(s) ?? short(s)} ×
            </button>
          ))}
        </div>
        {t.signers.length - 1 < t.threshold && <p className="text-[12px] text-muted">Lower the approvals needed first: there must be at least {t.threshold} signers.</p>}
      </div>
      <div className="space-y-1.5">
        <span className="label block">Approvals needed · now {t.threshold}</span>
        <div className="flex flex-wrap gap-2">
          {t.signers.map((_, i) =>
            i + 1 === t.threshold ? null : (
              <button
                key={i}
                type="button"
                onClick={() => self(encodeFunctionData({ abi: quorumTreasuryAbi, functionName: "setThreshold", args: [i + 1] }))}
                disabled={noteBad || busy}
                className={chip(false)}
              >
                {i + 1} of {t.signers.length}
              </button>
            ),
          )}
        </div>
      </div>
      <div className="space-y-1.5">
        <span className="label block">Rename</span>
        <div className="flex gap-2">
          <input value={rename} onChange={(e) => setRename(e.target.value)} placeholder={t.name} aria-label="new name" className={`${field} min-w-0 flex-1`} />
          <button
            type="button"
            onClick={() => self(encodeFunctionData({ abi: quorumTreasuryAbi, functionName: "setName", args: [rename.trim()] }))}
            disabled={nameLen === 0 || nameLen > SITE.quorum.maxName || noteBad || busy}
            className="btn h-10 flex-none"
          >
            Propose
          </button>
        </div>
      </div>
      <p className="text-[12px] text-muted">Each of these is a proposal: it changes nothing until enough signers approve and someone runs it.</p>
    </div>
  );
}

function CallForm({ busy, noteBad, note, onPropose }: FormProps & { onPropose: (to: Address, v: bigint, data: Hex) => void }) {
  const [toText, setTo] = useState("");
  const [amt, setAmt] = useState("");
  const [data, setData] = useState("");
  const to = isHexAddress(toText) ? (toText.trim() as Address) : undefined;
  const v = amt.trim() ? toUnits(amt) : 0n;
  const d = data.trim() || "0x";
  const okData = isHex(d) && d.length % 2 === 0 && (d.length - 2) / 2 <= SITE.quorum.maxDataBytes;
  return (
    <div className="space-y-3">
      <label className="block space-y-1.5">
        <span className="label block">Contract</span>
        <input value={toText} onChange={(e) => setTo(e.target.value.trim())} placeholder="0x…" aria-label="call target" spellCheck={false} className={field} />
      </label>
      <label className="block space-y-1.5">
        <span className="label block">HYPE to send with it</span>
        <input value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="0" inputMode="decimal" aria-label="call value" className={field} />
      </label>
      <label className="block space-y-1.5">
        <span className="label block">Call data (hex)</span>
        <textarea value={data} onChange={(e) => setData(e.target.value.trim())} rows={3} placeholder="0x…" aria-label="call data" spellCheck={false} className={`${area} num text-[12px]`} />
        {!okData && <span className="text-[12px] text-amber">Hex starting with 0x, whole bytes, up to {SITE.quorum.maxDataBytes.toLocaleString("en-US")} bytes.</span>}
      </label>
      <p className="text-[12px] text-amber">For advanced use: the treasury will make exactly this call. Every signer should check it before approving.</p>
      {note}
      <button type="button" onClick={() => onPropose(to!, v!, d as Hex)} disabled={!to || v === undefined || !okData || noteBad || busy} className="btn btn-gold h-11 w-full">
        Propose the call
      </button>
    </div>
  );
}
