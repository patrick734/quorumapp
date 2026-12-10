import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAddress, isAddress } from "viem";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { TreasuryView } from "@/components/treasury-view";
import { SITE } from "@/config/site";

type Props = { params: Promise<{ address: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { address } = await params;
  return {
    title: `Treasury ${address.slice(0, 6)}…${address.slice(-4)} · ${SITE.brand.name}`,
    description: "A team treasury on Elysium: nothing moves until enough of its signers approve.",
  };
}

export default async function TreasuryPage({ params }: Props) {
  const { address } = await params;
  if (!isAddress(address)) notFound();
  return (
    <div>
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 py-6 pb-16 sm:px-6">
        <TreasuryView address={getAddress(address)} />
      </main>
      <Footer />
    </div>
  );
}
