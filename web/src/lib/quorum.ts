"use client";

import { decodeFunctionData, formatUnits, parseUnits, type Address, type Hex } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { elyResolverAbi, erc20Abi, quorumTreasuryAbi } from "./abis";
import { quorum, ZERO } from "./coins";

export const DAY = 86_400;

/** A proposal's state on the contract. */
export const STATUS = { Open: 0, Executed: 1, Cancelled: 2 } as const;

export const treasuryOf = (address: Address) => ({ address, abi: quorumTreasuryAbi, chainId: ELYSIUM.id }) as const;

export type Treasury = {
  address: Address;
  name: string;
  signers: Address[];
  threshold: number;
  expiryDays: number;
  proposals: number;
  balance: bigint;
};

export type Proposal = {
  id: bigint;
  proposer: Address;
  to: Address;
  value: bigint;
  createdAt: number;
  expiresAt: number;
  doneAt: number;
  status: number;
  description: string;
  data: Hex;
  approvals: number;
  expired: boolean;
  approvedBy: Address[];
};

type RawInfo = { name: string; signers: readonly Address[]; threshold: number; expiryDays: number; proposals: bigint; balance: bigint; factory: Address };
type RawProposal = {
  proposal: { proposer: Address; to: Address; value: bigint; createdAt: number; expiresAt: number; doneAt: number; status: number; description: string; data: Hex };
  id: bigint;
  approvals: bigint;
  expired: boolean;
  approvedBy: readonly Address[];
};

const toTreasury = (address: Address, i: RawInfo): Treasury => ({
  address,
  name: i.name,
  signers: [...i.signers],
  threshold: Number(i.threshold),
  expiryDays: Number(i.expiryDays),
  proposals: Number(i.proposals),
  balance: i.balance,
});

export const toProposal = (v: RawProposal): Proposal => ({
  id: v.id,
  proposer: v.proposal.proposer,
  to: v.proposal.to,
  value: v.proposal.value,
  createdAt: Number(v.proposal.createdAt),
  expiresAt: Number(v.proposal.expiresAt),
  doneAt: Number(v.proposal.doneAt),
  status: Number(v.proposal.status),
  description: v.proposal.description,
  data: v.proposal.data,
  approvals: Number(v.approvals),
  expired: v.expired,
  approvedBy: [...v.approvedBy],
});

// --------------------------------------------------------------- the rules

export const late = (p: Proposal, now: number) => p.status === STATUS.Open && (p.expired || (!!now && now > p.expiresAt));
export const ready = (p: Proposal, t: Treasury, now: number) => p.status === STATUS.Open && !late(p, now) && p.approvals >= t.threshold;

export type Tone = "gold" | "sea" | "amber" | "dim";
export const toneClass = { gold: "border-gold/60 text-gold", sea: "border-sea/50 text-sea", amber: "border-amber/60 text-amber", dim: "text-muted" } as const;

export function proposalStatus(p: Proposal, t: Treasury, now: number): { text: string; tone: Tone } {
  if (p.status === STATUS.Executed) return { text: "Done", tone: "gold" };
  if (p.status === STATUS.Cancelled) return { text: "Withdrawn", tone: "dim" };
  if (late(p, now)) return { text: "Expired", tone: "dim" };
  if (p.approvals >= t.threshold) return { text: "Ready to run", tone: "amber" };
  return { text: `${p.approvals} of ${t.threshold} approvals`, tone: "sea" };
}

/** What a proposal does, in words (decoded from its call). */
export type Action =
  | { kind: "send"; to: Address; value: bigint }
  | { kind: "token"; token: Address; to: Address; amount: bigint }
  | { kind: "addSigner" | "removeSigner"; wallet: Address }
  | { kind: "threshold"; threshold: number }
  | { kind: "rename"; name: string }
  | { kind: "call"; to: Address; value: bigint; selector: Hex; bytes: number };

const TRANSFER = "0xa9059cbb";

export function actionOf(p: { to: Address; value: bigint; data: Hex }, treasury: Address): Action {
  const data = p.data ?? "0x";
  if (data === "0x") return { kind: "send", to: p.to, value: p.value };
  if (same(p.to, treasury)) {
    try {
      const d = decodeFunctionData({ abi: quorumTreasuryAbi, data });
      if (d.functionName === "addSigner" || d.functionName === "removeSigner") return { kind: d.functionName, wallet: d.args[0] as Address };
      if (d.functionName === "setThreshold") return { kind: "threshold", threshold: Number(d.args[0]) };
      if (d.functionName === "setName") return { kind: "rename", name: d.args[0] as string };
    } catch {}
  }
  if (data.slice(0, 10).toLowerCase() === TRANSFER && p.value === 0n) {
    try {
      const d = decodeFunctionData({ abi: erc20Abi, data });
      if (d.functionName === "transfer") return { kind: "token", token: p.to, to: d.args[0] as Address, amount: d.args[1] as bigint };
    } catch {}
  }
  return { kind: "call", to: p.to, value: p.value, selector: data.slice(0, 10) as Hex, bytes: (data.length - 2) / 2 };
}

// -------------------------------------------------------------------- reads

const fast = { refetchInterval: 8_000 } as const;

export function useTreasury(address?: Address) {
  const r = useReadContract({ ...treasuryOf(address ?? ZERO), functionName: "info", query: { enabled: IS_LIVE && !!address, retry: 1, ...fast } });
  const known = useReadContract({ ...quorum, functionName: "isTreasury", args: [address ?? ZERO], query: { enabled: IS_LIVE && !!address, staleTime: 60_000 } });
  const isTreasury = known.data as boolean | undefined;
  return {
    t: r.data && isTreasury && address ? toTreasury(address, r.data as RawInfo) : undefined,
    isTreasury,
    loading: (r.isLoading || known.isLoading) && IS_LIVE && !!address,
  };
}

/** Several treasuries' settings at once (for lists). */
export function useTreasuries(addresses: readonly Address[]) {
  const r = useReadContracts({
    allowFailure: true,
    contracts: addresses.map((a) => ({ ...treasuryOf(a), functionName: "info" as const })),
    query: { enabled: IS_LIVE && addresses.length > 0, refetchInterval: 20_000 },
  });
  const list = addresses.flatMap((a, i) => {
    const d = r.data?.[i]?.result as RawInfo | undefined;
    return d ? [toTreasury(a, d)] : [];
  });
  return { list, loading: r.isLoading && addresses.length > 0 };
}

/** A treasury's proposals, newest first, a page at a time. */
export function useProposals(t: Treasury | undefined, page: number) {
  const n = SITE.quorum.proposalPage;
  const total = t?.proposals ?? 0;
  const top = total - page * n;
  const ids = Array.from({ length: Math.max(0, Math.min(n, top)) }, (_, i) => BigInt(top - 1 - i));
  const r = useReadContract({ ...treasuryOf(t?.address ?? ZERO), functionName: "getProposals", args: [ids], query: { enabled: IS_LIVE && !!t && ids.length > 0, ...fast } });
  const list = ((r.data as readonly RawProposal[] | undefined) ?? []).map(toProposal);
  return { list, pages: Math.max(1, Math.ceil(total / n)), loading: r.isLoading && ids.length > 0 };
}

export function useTreasuryCount() {
  const r = useReadContract({ ...quorum, functionName: "treasuryCount", query: { enabled: IS_LIVE, refetchInterval: 20_000 } });
  return { count: r.data as bigint | undefined, loading: r.isLoading && IS_LIVE };
}

/** The newest treasuries (up to `n`), newest first. */
export function useLatestTreasuries(n: number) {
  const { count } = useTreasuryCount();
  const c = Number(count ?? 0n);
  const start = Math.max(0, c - n);
  const r = useReadContract({ ...quorum, functionName: "treasuries", args: [BigInt(start), BigInt(n)], query: { enabled: IS_LIVE && c > 0, refetchInterval: 20_000 } });
  const addresses = [...((r.data as readonly Address[] | undefined) ?? [])].reverse();
  const { list, loading } = useTreasuries(addresses);
  return { list, count: c, loading: (r.isLoading && c > 0) || loading };
}

/** Treasuries a wallet signs for now, newest first. */
export function useWalletTreasuries(wallet?: Address) {
  const r = useReadContract({ ...quorum, functionName: "treasuriesOf", args: [wallet ?? ZERO], query: { enabled: IS_LIVE && !!wallet, refetchInterval: 20_000 } });
  const addresses = [...((r.data as readonly Address[] | undefined) ?? [])].reverse();
  const { list, loading } = useTreasuries(addresses);
  return { list: list.filter((t) => t.signers.some((s) => same(s, wallet))), loading: (r.isLoading && !!wallet) || loading };
}

export function useCreateFee() {
  const r = useReadContract({ ...quorum, functionName: "createFee", query: { enabled: IS_LIVE, staleTime: 60_000 } });
  return r.data as bigint | undefined;
}

export type TokenBalance = { token: Address; symbol?: string; decimals: number; balance: bigint };

/** Balances of the given tokens held by `holder`, with their tickers and decimals. Unreadable tokens are left out. */
export function useTokenBalances(holder: Address | undefined, tokens: readonly Address[]) {
  const list = [...new Set(tokens.map((t) => t.toLowerCase()))] as Address[];
  const r = useReadContracts({
    allowFailure: true,
    contracts: list.flatMap((address) => [
      { address, abi: erc20Abi, functionName: "balanceOf" as const, args: [holder ?? ZERO] as const, chainId: ELYSIUM.id },
      { address, abi: erc20Abi, functionName: "symbol" as const, chainId: ELYSIUM.id },
      { address, abi: erc20Abi, functionName: "decimals" as const, chainId: ELYSIUM.id },
    ]),
    query: { enabled: !!holder && list.length > 0, refetchInterval: 15_000 },
  });
  const out: TokenBalance[] = [];
  list.forEach((token, i) => {
    const bal = r.data?.[i * 3]?.result as bigint | undefined;
    if (bal === undefined) return;
    out.push({ token, balance: bal, symbol: r.data?.[i * 3 + 1]?.result as string | undefined, decimals: Number((r.data?.[i * 3 + 2]?.result as number | undefined) ?? 18) });
  });
  return { list: out, loading: r.isLoading && list.length > 0 };
}

/** A token's ticker and decimals (for reading proposals). */
export function useTokenMeta(tokens: readonly Address[]) {
  const list = [...new Set(tokens.map((t) => t.toLowerCase()))] as Address[];
  const r = useReadContracts({
    allowFailure: true,
    contracts: list.flatMap((address) => [
      { address, abi: erc20Abi, functionName: "symbol" as const, chainId: ELYSIUM.id },
      { address, abi: erc20Abi, functionName: "decimals" as const, chainId: ELYSIUM.id },
    ]),
    query: { enabled: list.length > 0, staleTime: 300_000 },
  });
  return (token: Address) => {
    const i = list.indexOf(token.toLowerCase() as Address);
    if (i < 0) return undefined;
    const symbol = r.data?.[i * 2]?.result as string | undefined;
    const decimals = r.data?.[i * 2 + 1]?.result as number | undefined;
    return decimals === undefined ? undefined : { symbol, decimals: Number(decimals) };
  };
}

// ---------------------------------------------------------------- formatting

/** An amount with `decimals`, kept short. */
export function amountText(v: bigint, decimals = 18) {
  const x = Number(formatUnits(v, decimals));
  return x.toLocaleString("en-US", { maximumFractionDigits: x >= 1000 ? 2 : x >= 1 ? 4 : 6 });
}
export const hype = (v: bigint) => `${amountText(v)} HYPE`;

/** Parses a typed amount with `decimals`; undefined if it isn't a number above 0 that fits. */
export function toUnits(text: string, decimals = 18, max = 2n ** 128n) {
  const t = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  try {
    const v = parseUnits(t, decimals);
    return v > 0n && v < max ? v : undefined;
  } catch {
    return undefined;
  }
}

const ELY = /^[a-z0-9-]+\.ely$/i;
const HEX = /^0x[0-9a-fA-F]{40}$/;
export const isHexAddress = (t: string) => HEX.test(t.trim());

/** A wallet typed as 0x… or name.ely. Undefined until it resolves. */
export function useWalletInput(text: string) {
  const t = text.trim();
  const label = ELY.test(t) ? t.slice(0, -4).toLowerCase() : null;
  const r = useReadContract({
    address: SITE.elyNames.resolver,
    abi: elyResolverAbi,
    functionName: "resolve",
    args: [label ?? ""],
    chainId: ELYSIUM.id,
    query: { enabled: !!label, staleTime: 60_000 },
  });
  const res = r.data as Address | undefined;
  const address = HEX.test(t) ? (t as Address) : label && res && res !== ZERO ? res : undefined;
  const looking = !!label && r.isLoading;
  return { address, looking, unknown: !!t && !looking && !address };
}

export const textBytes = (s: string) => new TextEncoder().encode(s).length;
export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
export const daysText = (d: number) => (d === 1 ? "1 day" : d === 7 ? "1 week" : d === 14 ? "2 weeks" : `${d} days`);

/** A date and time in the viewer's time zone. */
export const whenText = (t: number) =>
  new Date(t * 1000).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
