import { roundMoney } from "../../money";
import type { AuditRule, FindingDraft, Shipment } from "../types";

function sortShipments(a: Shipment, b: Shipment): number {
  const date = (a.shipDate ?? "").localeCompare(b.shipDate ?? "");
  if (date !== 0) return date;
  return a.id.localeCompare(b.id);
}

export const duplicateRule: AuditRule = {
  id: "duplicate_billing",
  name: "Duplicate charges",
  category: "duplicate",
  description:
    "Flags a tracking or PRO number billed more than once, and a repeated accessorial line on the same shipment.",
  run(ctx) {
    const findings: FindingDraft[] = [];
    const groups = new Map<string, Shipment[]>();
    for (const shipment of ctx.shipments) {
      const key = `${shipment.carrier}::${shipment.trackingOrPro.trim().toUpperCase()}`;
      const list = groups.get(key) ?? [];
      list.push(shipment);
      groups.set(key, list);
    }

    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const ordered = [...group].sort(sortShipments);
      const original = ordered[0];
      for (const extra of ordered.slice(1)) {
        ctx.duplicateExtraIds.add(extra.id);
        const impact = roundMoney(extra.totalCharge);
        findings.push({
          shipmentId: extra.id,
          ruleId: this.id,
          category: this.category,
          savingsType: "recoverable",
          trackingOrPro: extra.trackingOrPro,
          carrier: extra.carrier,
          title: `Duplicate bill for ${extra.trackingOrPro}`,
          ruleText: this.description,
          evidence: {
            summary: `${extra.carrier} billed ${extra.trackingOrPro} ${group.length} times. The later charge of ${impact.toFixed(2)} is treated as a duplicate of the first bill.`,
            fields: [
              { label: "Tracking / PRO", value: extra.trackingOrPro },
              { label: "Times billed", value: String(group.length) },
              { label: "Original ship date", value: original.shipDate ?? "—" },
              { label: "Original total", value: original.totalCharge.toFixed(2) },
              { label: "Duplicate ship date", value: extra.shipDate ?? "—" },
              { label: "Duplicate total", value: extra.totalCharge.toFixed(2) },
            ],
          },
          billedAmount: extra.totalCharge,
          expectedAmount: 0,
          impact,
        });
      }
    }

    for (const shipment of ctx.shipments) {
      if (ctx.duplicateExtraIds.has(shipment.id)) continue;
      const seen = new Map<string, number>();
      for (const charge of shipment.charges) {
        const key = charge.code || charge.description;
        const count = (seen.get(key) ?? 0) + 1;
        seen.set(key, count);
        if (count < 2) continue;
        const impact = roundMoney(charge.amount);
        findings.push({
          shipmentId: shipment.id,
          ruleId: this.id,
          category: this.category,
          savingsType: "recoverable",
          trackingOrPro: shipment.trackingOrPro,
          carrier: shipment.carrier,
          title: `Repeated ${charge.description} on ${shipment.trackingOrPro}`,
          ruleText: this.description,
          evidence: {
            summary: `${charge.description} appears more than once on ${shipment.trackingOrPro}. The repeated line of ${impact.toFixed(2)} is disputable.`,
            fields: [
              { label: "Tracking / PRO", value: shipment.trackingOrPro },
              { label: "Charge", value: charge.description },
              { label: "Occurrence", value: String(count) },
              { label: "Amount", value: charge.amount.toFixed(2) },
            ],
          },
          billedAmount: charge.amount,
          expectedAmount: 0,
          impact,
        });
      }
    }

    return findings;
  },
};
