"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useReadContract } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { quorum, ZERO } from "@/lib/coins";
import { useWalletInput } from "@/lib/quorum";
import { Section } from "./ui";

/** Open a treasury by its address or link, or the treasuries a wallet signs for. */
export function Lookup({ index }: { index: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const link = q.match(/\/([tw])\/(0x[0-9a-fA-F]{40})\/?$/);
  const w = useWalletInput(link ? "" : q);
  const isT = useReadContract({ ...quorum, functionName: "isTreasury", args: [w.address ?? ZERO], query: { enabled: IS_LIVE && !!w.address } });
  const go = () => {
    if (link) return router.push(`/${link[1]}/${link[2]}`);
    if (w.address) router.push(isT.data ? `/t/${w.address}` : `/w/${w.address}`);
  };
  const ok = !!link || (!!w.address && !isT.isLoading);
  return (
    <Section id="find" index={index} title="Find">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value.trim())}
          onKeyDown={(e) => e.key === "Enter" && ok && go()}
          placeholder="Treasury address or link, 0x… wallet or name.ely"
          aria-label="find"
          spellCheck={false}
          className="num h-12 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13.5px] outline-none focus:border-gold/60"
        />
        <button onClick={go} disabled={!ok} className="btn btn-gold h-12 sm:w-48">
          {w.looking || isT.isLoading ? "Looking up…" : w.address && !link ? (isT.data ? "Open treasury" : "Open wallet") : "Open"}
        </button>
      </div>
      <p className="mt-1.5 text-[12.5px] text-muted">A treasury opens its own page. A wallet&apos;s page lists the treasuries it signs for.</p>
    </Section>
  );
}
