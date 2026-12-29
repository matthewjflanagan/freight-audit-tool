import type { Contract, ServiceTerm, Shipment } from "./types";

export function normalizeKey(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function findServiceTerm(contract: Contract | undefined, service: string | null): ServiceTerm | undefined {
  if (!contract || !service) return undefined;
  const key = normalizeKey(service);
  return (
    contract.services.find((term) => normalizeKey(term.service) === key) ??
    contract.services.find((term) => key.includes(normalizeKey(term.service)) || normalizeKey(term.service).includes(key))
  );
}

export function isGuaranteedService(shipment: Shipment): boolean {
  if (shipment.guaranteed) return true;
  const service = normalizeKey(shipment.service);
  return (
    service.includes("guarantee") ||
    service.includes("next day") ||
    service.includes("overnight") ||
    service.includes("2nd day") ||
    service.includes("second day") ||
    service.includes("2 day")
  );
}

const CLASS_FACTORS: Record<string, number> = {
  "50": 50,
  "55": 55,
  "60": 60,
  "65": 65,
  "70": 70,
  "77.5": 77.5,
  "85": 85,
  "92.5": 92.5,
  "100": 100,
  "110": 110,
  "125": 125,
  "150": 150,
  "175": 175,
  "200": 200,
  "250": 250,
  "300": 300,
  "400": 400,
  "500": 500,
};

/** Approximate rating factor used only to estimate class-mismatch dollars. */
export function classFactor(freightClass: number): number {
  const key = String(freightClass);
  if (CLASS_FACTORS[key] != null) return CLASS_FACTORS[key];
  const known = Object.keys(CLASS_FACTORS)
    .map(Number)
    .sort((a, b) => a - b);
  const nearest = known.reduce((best, current) =>
    Math.abs(current - freightClass) < Math.abs(best - freightClass) ? current : best,
  );
  return CLASS_FACTORS[String(nearest)] ?? freightClass;
}

export function roundDim(value: number): number {
  return Math.round(value);
}

export function ceilPound(value: number): number {
  return Math.ceil(value - 1e-9);
}
