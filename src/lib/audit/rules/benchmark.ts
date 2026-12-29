import { formatPct, roundMoney, transportNet } from "../../money";
import { findServiceTerm, normalizeKey } from "../helpers";
import type { AuditRule, Benchmark, FindingDraft, Shipment } from "../types";

function prefixMatch(zip: string | null, prefix: string): boolean {
  if (!prefix) return true;
  return (zip ?? "").startsWith(prefix);
}

function specificity(benchmark: Benchmark): number {
  return (
    (benchmark.service ? 8 : 0) +
    (benchmark.zone ? 4 : 0) +
    (benchmark.originPrefix ? 2 : 0) +
    (benchmark.destPrefix ? 2 : 0) +
    (benchmark.weightMax - benchmark.weightMin < 99999 ? 1 : 0)
  );
}

function matchBenchmark(shipment: Shipment, benchmarks: Benchmark[]): Benchmark | undefined {
  const weight = shipment.weightBilled ?? shipment.weightActual ?? 0;
  const matches = benchmarks.filter((benchmark) => {
    if (normalizeKey(benchmark.carrier) !== normalizeKey(shipment.carrier)) return false;
    if (benchmark.service && normalizeKey(benchmark.service) !== normalizeKey(shipment.service)) return false;
    if (benchmark.zone && normalizeKey(benchmark.zone) !== normalizeKey(shipment.zone)) return false;
    if (!prefixMatch(shipment.originZip, benchmark.originPrefix)) return false;
    if (!prefixMatch(shipment.destZip, benchmark.destPrefix)) return false;
    if (weight < benchmark.weightMin || weight > benchmark.weightMax) return false;
    return true;
  });
  return matches.sort((a, b) => specificity(b) - specificity(a))[0];
}

export const benchmarkRule: AuditRule = {
  id: "rate_benchmark",
  name: "Near-list and benchmark rates",
  category: "benchmark",
  description:
    "Flags shipments whose applied discount is near list, and shipments whose net transportation is well above a user-entered target rate for the lane, zone, or weight band. Benchmark comparisons are labeled as such; they are not carrier tariff rates.",
  run(ctx) {
    const findings: FindingDraft[] = [];
    for (const shipment of ctx.shipments) {
      if (ctx.duplicateExtraIds.has(shipment.id)) continue;
      const net = transportNet(shipment);
      const contract = ctx.contracts[shipment.carrier];
      const term = findServiceTerm(contract, shipment.service);

      if (shipment.baseCharge != null && shipment.baseCharge > 0) {
        const applied = shipment.discountAmount ?? roundMoney(shipment.baseCharge - net);
        const appliedPct = (applied / shipment.baseCharge) * 100;
        const contracted = term?.discountPct ?? null;
        const nearList = appliedPct < ctx.thresholds.nearListDiscountPct;
        const missesContract = contracted != null && appliedPct + ctx.thresholds.discountTolerancePct < contracted;
        if (nearList && !missesContract) {
          const impact = roundMoney(Math.max(0, net - shipment.baseCharge * (1 - ctx.thresholds.nearListDiscountPct / 100)));
          findings.push({
            shipmentId: shipment.id,
            ruleId: this.id,
            category: this.category,
            savingsType: "go_forward",
            trackingOrPro: shipment.trackingOrPro,
            carrier: shipment.carrier,
            title: `Near-list pricing on ${shipment.trackingOrPro}`,
            ruleText: this.description,
            evidence: {
              summary: `${shipment.service ?? "This service"} was discounted only ${formatPct(appliedPct)} off base. That is below the near-list threshold of ${formatPct(ctx.thresholds.nearListDiscountPct)} and is a renegotiation candidate, not a billing dispute by itself.`,
              fields: [
                { label: "Tracking / PRO", value: shipment.trackingOrPro },
                { label: "Lane", value: `${shipment.originZip ?? "—"} → ${shipment.destZip ?? "—"}` },
                { label: "Service", value: shipment.service ?? "—" },
                { label: "Base charge", value: shipment.baseCharge.toFixed(2) },
                { label: "Discount applied %", value: formatPct(appliedPct, 2) },
                { label: "Near-list threshold", value: formatPct(ctx.thresholds.nearListDiscountPct) },
              ],
            },
            billedAmount: net,
            expectedAmount: null,
            impact: impact > 0 ? impact : roundMoney(net * 0.1),
          });
        }
      }

      const benchmark = matchBenchmark(shipment, ctx.benchmarks);
      if (!benchmark || net <= 0) continue;
      const ceiling = benchmark.targetRate * (1 + ctx.thresholds.benchmarkOverPct / 100);
      if (net <= ceiling) continue;
      const impact = roundMoney(net - benchmark.targetRate);
      findings.push({
        shipmentId: shipment.id,
        ruleId: this.id,
        category: this.category,
        savingsType: "go_forward",
        trackingOrPro: shipment.trackingOrPro,
        carrier: shipment.carrier,
        title: `Above user benchmark on ${shipment.trackingOrPro}`,
        ruleText: this.description,
        evidence: {
          summary: `Net transportation of ${net.toFixed(2)} is above the user-entered target of ${benchmark.targetRate.toFixed(2)} (${benchmark.label || "benchmark on file"}). This is a go-forward rate opportunity, not a published carrier rate.`,
          fields: [
            { label: "Tracking / PRO", value: shipment.trackingOrPro },
            { label: "Lane", value: `${shipment.originZip ?? "—"} → ${shipment.destZip ?? "—"}` },
            { label: "Zone", value: shipment.zone ?? "—" },
            { label: "Service", value: shipment.service ?? "—" },
            { label: "Net transportation", value: net.toFixed(2) },
            { label: "User-entered target", value: benchmark.targetRate.toFixed(2) },
            { label: "Benchmark label", value: benchmark.label || "User-entered target rate" },
            { label: "Over-benchmark threshold", value: formatPct(ctx.thresholds.benchmarkOverPct) },
          ],
        },
        billedAmount: net,
        expectedAmount: benchmark.targetRate,
        impact,
      });
    }
    return findings;
  },
};
