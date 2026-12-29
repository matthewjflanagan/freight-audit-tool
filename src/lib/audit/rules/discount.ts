import { formatPct, roundMoney, transportNet } from "../../money";
import { findServiceTerm } from "../helpers";
import type { AuditRule, FindingDraft } from "../types";

export const discountRule: AuditRule = {
  id: "discount_shortfall",
  name: "Contracted discount",
  category: "discount",
  description:
    "When a published or base charge is present, checks that the discount applied meets the contracted discount for that service.",
  run(ctx) {
    const findings: FindingDraft[] = [];
    for (const shipment of ctx.shipments) {
      if (ctx.duplicateExtraIds.has(shipment.id)) continue;
      const contract = ctx.contracts[shipment.carrier];
      const term = findServiceTerm(contract, shipment.service);
      if (!term || shipment.baseCharge == null || shipment.baseCharge <= 0) continue;
      const net = transportNet(shipment);
      const applied = shipment.discountAmount ?? roundMoney(shipment.baseCharge - net);
      const appliedPct = (applied / shipment.baseCharge) * 100;
      const expectedDiscount = roundMoney(shipment.baseCharge * (term.discountPct / 100));
      const shortfall = roundMoney(expectedDiscount - applied);
      const pctShort = term.discountPct - appliedPct;
      if (shortfall <= ctx.thresholds.discountToleranceDollars) continue;
      if (pctShort <= ctx.thresholds.discountTolerancePct && shortfall <= ctx.thresholds.discountToleranceDollars) {
        continue;
      }
      if (pctShort <= ctx.thresholds.discountTolerancePct) continue;
      findings.push({
        shipmentId: shipment.id,
        ruleId: this.id,
        category: this.category,
        savingsType: "recoverable",
        trackingOrPro: shipment.trackingOrPro,
        carrier: shipment.carrier,
        title: `Discount below contract on ${shipment.trackingOrPro}`,
        ruleText: this.description,
        evidence: {
          summary: `${shipment.service ?? "Service"} was discounted ${formatPct(appliedPct)} off a base of ${shipment.baseCharge.toFixed(2)}. The contract calls for ${formatPct(term.discountPct)}.`,
          fields: [
            { label: "Tracking / PRO", value: shipment.trackingOrPro },
            { label: "Service", value: shipment.service ?? "—" },
            { label: "Base charge", value: shipment.baseCharge.toFixed(2) },
            { label: "Discount applied", value: applied.toFixed(2) },
            { label: "Discount applied %", value: formatPct(appliedPct, 2) },
            { label: "Contracted discount", value: formatPct(term.discountPct, 2) },
            { label: "Expected discount", value: expectedDiscount.toFixed(2) },
          ],
        },
        billedAmount: applied,
        expectedAmount: expectedDiscount,
        impact: shortfall,
      });
    }
    return findings;
  },
};
