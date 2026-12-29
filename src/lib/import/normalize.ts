import type { ColumnMapping } from "./schema";

export type NormalizedShipment = {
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
  charges: { code: string; description: string; amount: number }[];
};

export function normalizeRows(rows: Record<string, string>[], mapping: ColumnMapping): {
  shipments: NormalizedShipment[];
  errors: string[];
} {
  const shipments: NormalizedShipment[] = [];
  const errors: string[] = [];
  rows.forEach((row, index) => {
    const tracking = read(row, mapping.fields.trackingOrPro);
    if (!tracking) {
      errors.push(`Row ${index + 2}: missing tracking or PRO number.`);
      return;
    }
    const charges = mapping.accessorials
      .map((item) => ({
        code: item.code,
        description: item.label,
        amount: parseMoney(read(row, item.column)) ?? 0,
      }))
      .filter((charge) => charge.amount !== 0);

    const baseCharge = parseMoney(read(row, mapping.fields.baseCharge));
    const discountAmount = parseMoney(read(row, mapping.fields.discountAmount));
    const fuelCharge = parseMoney(read(row, mapping.fields.fuelCharge));
    const mappedTotal = parseMoney(read(row, mapping.fields.totalCharge));
    const accessorialSum = charges.reduce((sum, charge) => sum + charge.amount, 0);
    const totalCharge =
      mappedTotal ??
      round2((baseCharge ?? 0) - (discountAmount ?? 0) + (fuelCharge ?? 0) + accessorialSum);

    const service = emptyToNull(read(row, mapping.fields.service));
    shipments.push({
      trackingOrPro: tracking,
      shipDate: parseDate(read(row, mapping.fields.shipDate)),
      deliveryDate: parseDate(read(row, mapping.fields.deliveryDate)),
      promisedDate: parseDate(read(row, mapping.fields.promisedDate)),
      originZip: emptyToNull(read(row, mapping.fields.originZip)),
      destZip: emptyToNull(read(row, mapping.fields.destZip)),
      zone: emptyToNull(read(row, mapping.fields.zone)),
      service,
      weightActual: parseNumber(read(row, mapping.fields.weightActual)),
      weightBilled: parseNumber(read(row, mapping.fields.weightBilled)),
      lengthIn: parseNumber(read(row, mapping.fields.lengthIn)),
      widthIn: parseNumber(read(row, mapping.fields.widthIn)),
      heightIn: parseNumber(read(row, mapping.fields.heightIn)),
      freightClass: parseNumber(read(row, mapping.fields.freightClass)),
      baseCharge,
      discountAmount,
      fuelCharge,
      totalCharge,
      guaranteed: parseBool(read(row, mapping.fields.guaranteed)) || looksGuaranteed(service),
      residential: parseBool(read(row, mapping.fields.residential)),
      charges,
    });
  });
  return { shipments, errors };
}

function read(row: Record<string, string>, column: string | undefined): string {
  if (!column) return "";
  return row[column] ?? "";
}

function emptyToNull(value: string): string | null {
  return value.trim() === "" ? null : value.trim();
}

function parseNumber(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value.replace(/[$,]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function parseMoney(value: string): number | null {
  return parseNumber(value);
}

function parseBool(value: string): boolean {
  return /^(y|yes|true|1|x)$/i.test(value.trim());
}

function parseDate(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const mdy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (mdy) {
    const year = mdy[3].length === 2 ? `20${mdy[3]}` : mdy[3];
    return `${year}-${mdy[1].padStart(2, "0")}-${mdy[2].padStart(2, "0")}`;
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return null;
}

function looksGuaranteed(service: string | null): boolean {
  const value = (service ?? "").toLowerCase();
  return (
    value.includes("guarantee") ||
    value.includes("next day") ||
    value.includes("overnight") ||
    value.includes("2nd day") ||
    value.includes("2 day")
  );
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
