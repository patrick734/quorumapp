import { SITE } from "@/config/site";

/** The Quorum mark: a treasury (teal) with three signer seats cut into it, two of them approved (rose). Drawn on a 64 grid. */
export const TEAL = "#2DD4BF";
export const ROSE = "#FB7185";
export const CUT = "#050607";
export const MARK: [string, string][] = [
  ["M10 16a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v32a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6z", TEAL],
  ["M25 23a7 7 0 1 0 14 0a7 7 0 1 0 -14 0z", CUT],
  ["M15 41a7 7 0 1 0 14 0a7 7 0 1 0 -14 0z", CUT],
  ["M35 41a7 7 0 1 0 14 0a7 7 0 1 0 -14 0z", CUT],
  ["M27.5 23a4.5 4.5 0 1 0 9.0 0a4.5 4.5 0 1 0 -9.0 0z", ROSE],
  ["M17.5 41a4.5 4.5 0 1 0 9.0 0a4.5 4.5 0 1 0 -9.0 0z", ROSE],
  ["M39.5 41a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0 -5.0 0z", TEAL],
];

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(45,212,191,0.4))" } : undefined}>
      {MARK.map(([d, fill], i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}

/** The brand name as a logo, in teal. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}
