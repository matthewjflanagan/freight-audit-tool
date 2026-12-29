export type Mode = "parcel" | "ltl";

export type SavingsType = "recoverable" | "go_forward";

export type ChargeLine = {
  code: string;
  description: string;
  amount: number;
};

export type Shipment = {
  id: string;
  carrier: string;
  trackingOrPro: string;
  shipDate: string | null;
  deliveryDate: string | null;
  promisedDate: string | null;
  originZip: string | null;
  destZip: string | null;
  zone: string | null;
  service: string | null;
  weightActual: number | null;
  weightBilled: number | null;
  lengthIn: number | null;
  widthIn: number | null;
  heightIn: number | null;
  freightClass: number | null;
  baseCharge: number | null;
  discountAmount: number | null;
  fuelCharge: number | null;
  totalCharge: number;
  guaranteed: boolean;
  residential: boolean;
  charges: ChargeLine[];
};

export type ServiceTerm = {
  service: string;
  discountPct: number;
  minimumCharge: number | null;
};

export type AccessorialTerm = {
  code: string;
  label: string;
  contractedPrice: number | null;
  allowed: boolean;
};

export type Contract = {
  carrier: string;
  mode: Mode;
  dimDivisor: number | null;
  fuelBasis: "percent" | "cap";
  contractedFuelPct: number | null;
  fuelCapPct: number | null;
  fakClass: number | null;
  services: ServiceTerm[];
  accessorials: AccessorialTerm[];
};

export type Benchmark = {
  id: string;
  carrier: string;
  service: string;
  zone: string;
  originPrefix: string;
  destPrefix: string;
  weightMin: number;
  weightMax: number;
  targetRate: number;
  label: string;
};

export type Thresholds = {
  dimToleranceLbs: number;
  fuelTolerancePct: number;
  discountTolerancePct: number;
  discountToleranceDollars: number;
  benchmarkOverPct: number;
  nearListDiscountPct: number;
};

export const DEFAULT_THRESHOLDS: Thresholds = {
  dimToleranceLbs: 1,
  fuelTolerancePct: 0.25,
  discountTolerancePct: 0.5,
  discountToleranceDollars: 0.05,
  benchmarkOverPct: 10,
  nearListDiscountPct: 12,
};

export type EvidenceField = { label: string; value: string };

export type FindingDraft = {
  shipmentId: string | null;
  ruleId: string;
  category: string;
  savingsType: SavingsType;
  trackingOrPro: string | null;
  carrier: string | null;
  title: string;
  ruleText: string;
  evidence: { summary: string; fields: EvidenceField[] };
  billedAmount: number | null;
  expectedAmount: number | null;
  impact: number;
};

export type AuditContext = {
  shipments: Shipment[];
  contracts: Record<string, Contract>;
  benchmarks: Benchmark[];
  thresholds: Thresholds;
  /** Shipment ids already treated as duplicate rebills; later rules skip them. */
  duplicateExtraIds: Set<string>;
};

export type AuditRule = {
  id: string;
  name: string;
  category: string;
  description: string;
  run: (ctx: AuditContext) => FindingDraft[];
};
