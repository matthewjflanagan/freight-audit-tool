export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export function formatPct(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function accessorialTotal(charges: { amount: number }[]): number {
  return roundMoney(charges.reduce((sum, charge) => sum + charge.amount, 0));
}

/** Net transportation after discount, before fuel and accessorials. */
export function transportNet(shipment: {
  baseCharge: number | null;
  discountAmount: number | null;
  fuelCharge: number | null;
  totalCharge: number;
  charges: { amount: number }[];
}): number {
  const base = shipment.baseCharge;
  const discount = shipment.discountAmount;
  if (base != null && discount != null) return roundMoney(base - discount);
  if (base != null && discount == null) {
    const derived = shipment.totalCharge - (shipment.fuelCharge ?? 0) - accessorialTotal(shipment.charges);
    if (derived > 0 && derived <= base + 0.01) return roundMoney(derived);
    return roundMoney(base);
  }
  const derived = shipment.totalCharge - (shipment.fuelCharge ?? 0) - accessorialTotal(shipment.charges);
  return roundMoney(Math.max(0, derived));
}
