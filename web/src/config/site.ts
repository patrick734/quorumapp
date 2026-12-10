/**
 * Every setting for the Quorum site lives here. Until the Quorum contract's address is set, the site shows its
 * pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Quorum",
    ticker: "QUORUM",
    tagline: "Team treasuries on Elysium. Pick your signers and how many must approve; nothing moves until enough of them do.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    quorum: "0xd2F9ADe4344a67C6C35Eac6a7DD6449C393eD1C1" as `0x${string}` | "",
    feeVault: "0xAeb6Dc1C9CCe4ea62EfbC03FB841c766AbF2e405" as `0x${string}` | "",
    /** The $QUORUM token, once launched on Montra. */
    token: "" as `0x${string}` | "",
  },
  /** Block Quorum was deployed at. */
  deployBlock: 21634731,

  /** ElyNames on Elysium, for typing wallets as name.ely and showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  quorum: {
    /** Must match the contracts' limits. */
    maxName: 40,
    maxSigners: 20,
    maxDescription: 280,
    maxDataBytes: 10_000,
    maxExpiryDays: 90,
    /** How long a proposal stays open, offered on the form (days). */
    expiryDays: [3, 7, 14, 30],
    defaultExpiryDays: 7,
    /** Newest treasuries shown on the home page. */
    latest: 12,
    /** Proposals read per page on a treasury's page. */
    proposalPage: 25,
  },

  links: {
    /** The site's own address: share cards and links on X use it. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://quorum.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once the Quorum contract's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.quorum);
