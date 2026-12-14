import type { FeedTransaction } from "@/types/command-center";

/** Deterministic 32-bit FNV-1a hash so every transaction gets stable visual metadata. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface GeoNode {
  city: string;
  country: string;
  /** Percent position on the 16:9 world-map image */
  x: number;
  y: number;
}

/** Acquiring hubs, positioned against /images/world-map.jpg (16:9). */
export const GEO_NODES: GeoNode[] = [
  { city: "Mumbai", country: "IN", x: 67.3, y: 52.5 },
  { city: "New Delhi", country: "IN", x: 67.9, y: 45.8 },
  { city: "Bengaluru", country: "IN", x: 68.2, y: 55.8 },
  { city: "Dubai", country: "AE", x: 62.6, y: 49.6 },
  { city: "Singapore", country: "SG", x: 74.6, y: 62.0 },
  { city: "Hong Kong", country: "HK", x: 77.6, y: 51.0 },
  { city: "Tokyo", country: "JP", x: 83.4, y: 40.6 },
  { city: "Sydney", country: "AU", x: 86.2, y: 80.6 },
  { city: "London", country: "GB", x: 46.2, y: 33.2 },
  { city: "Frankfurt", country: "DE", x: 48.6, y: 31.9 },
  { city: "Lagos", country: "NG", x: 47.8, y: 59.0 },
  { city: "Johannesburg", country: "ZA", x: 54.4, y: 75.6 },
  { city: "New York", country: "US", x: 29.4, y: 39.8 },
  { city: "San Francisco", country: "US", x: 17.6, y: 43.6 },
  { city: "São Paulo", country: "BR", x: 35.2, y: 73.4 },
];

/** SentinelPay primary scoring hub (Mumbai). */
export const HQ_NODE = GEO_NODES[0];

export function geoForTransaction(
  tx: Pick<FeedTransaction, "transaction_id" | "isSimulatedAttack" | "decision">
): GeoNode {
  const h = hashString(tx.transaction_id);
  // High-risk / simulated attacks skew toward cross-border corridors
  if (tx.isSimulatedAttack || tx.decision === "HARD_BLOCK") {
    return GEO_NODES[3 + (h % (GEO_NODES.length - 3))];
  }
  // ~48% of normal traffic stays domestic (India) to reflect an INR issuer portfolio
  if (h % 100 < 48) return GEO_NODES[h % 3];
  return GEO_NODES[3 + (h % (GEO_NODES.length - 3))];
}

export type CardNetwork = "RUPAY" | "VISA" | "MASTERCARD" | "AMEX";

const BIN_BY_NETWORK: Record<CardNetwork, string> = {
  RUPAY: "6078",
  VISA: "4532",
  MASTERCARD: "5412",
  AMEX: "3782",
};

const MERCHANTS = [
  { name: "Croma Electronics", mcc: "5732", channel: "CNP · 3DS2" },
  { name: "IndiGo Air Ticketing", mcc: "4511", channel: "CNP · E-Com" },
  { name: "Reliance Digital POS", mcc: "5732", channel: "EMV · Tap" },
  { name: "Global FX Wire Hub", mcc: "6051", channel: "Intl · CNP" },
  { name: "Steam Digital Store", mcc: "5816", channel: "API · Token" },
  { name: "Tanishq Bullion Desk", mcc: "5944", channel: "CNP · High-Val" },
  { name: "Amazon Marketplace", mcc: "5399", channel: "CNP · Saved" },
  { name: "Taj Hospitality", mcc: "7011", channel: "EMV · Chip" },
];

export function cardMetaForTransaction(tx: Pick<FeedTransaction, "transaction_id">) {
  const h = hashString(tx.transaction_id);
  const networks: CardNetwork[] = ["VISA", "RUPAY", "MASTERCARD", "AMEX"];
  const network = networks[h % networks.length];
  const bin = BIN_BY_NETWORK[network];
  const last4 = String(1000 + (h % 9000));
  const month = String(1 + (h % 12)).padStart(2, "0");
  const year = String(27 + ((h >>> 8) % 5));
  const holders = [
    "A. SHARMA",
    "R. IYER",
    "P. MEHTA",
    "S. KAPOOR",
    "N. REDDY",
    "K. VERMA",
    "D. BANERJEE",
    "M. NAIR",
  ];
  const holder = holders[(h >>> 4) % holders.length];
  const merchant = MERCHANTS[(h >>> 11) % MERCHANTS.length];
  return {
    network,
    bin,
    last4,
    expiry: `${month}/${year}`,
    holder,
    merchant: merchant.name,
    mcc: merchant.mcc,
    channel: merchant.channel,
  };
}

export const DECISION_HEX = {
  APPROVE: "#10B981",
  FLAG_2FA: "#F59E0B",
  HARD_BLOCK: "#F43F5E",
} as const;

export const DECISION_LABEL = {
  APPROVE: "APPROVED",
  FLAG_2FA: "2FA CHALLENGE",
  HARD_BLOCK: "BLOCKED",
} as const;
