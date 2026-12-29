export function money(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);
}

export function periodLabel(period: string): string {
  const [year, month] = period.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
}

export function categoryLabel(category: string): string {
  const labels: Record<string, string> = {
    duplicate: "Duplicate charges",
    accessorial: "Accessorials",
    dim_weight: "DIM weight",
    fuel: "Fuel surcharge",
    discount: "Discount shortfall",
    freight_class: "Freight class / FAK",
    benchmark: "Near-list and benchmarks",
    late_delivery: "Late guaranteed delivery",
  };
  return labels[category] ?? category;
}
