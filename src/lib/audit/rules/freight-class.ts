import { roundMoney, transportNet } from "../../money";
import { classFactor } from "../helpers";
import type { AuditRule, FindingDraft } from "../types";

export const freightClassRule: AuditRule = {
  id: "freight_class",
  name: "LTL freight class / FAK",
  category: "freight_class",
  description:
    "For LTL contracts with a FAK class, flags a billed class higher than the contracted FAK and estimates the overcharge with approximate class rating factors.",
  run(ctx) {
    const findings: FindingDraft[] = [];
    for (const shipment of ctx.shipments) {
      if (ctx.duplicateExtraIds.has(shipment.id)) continue;
      const contract = ctx.contracts[shipment.carrier];
      if (!contract || contract.mode !== "ltl" || contract.fakClass == null) continue;
      if (shipment.freightClass == null) continue;
      if (shipment.freightClass <= contract.fakClass) continue;
      const billedFactor = classFactor(shipment.freightClass);
      const fakFactor = classFactor(contract.fakClass);
      if (billedFactor <= 0 || fakFactor <= 0) continue;
      const net = transportNet(shipment);
      const impact = roundMoney(net * (1 - fakFactor / billedFactor));
      if (impact <= 0) continue;
      findings.push({
        shipmentId: shipment.id,
        ruleId: this.id,
        category: this.category,
        savingsType: "recoverable",
        trackingOrPro: shipment.trackingOrPro,
        carrier: shipment.carrier,
        title: `Freight class ${shipment.freightClass} billed above FAK ${contract.fakClass}`,
        ruleText: this.description,
        evidence: {
          summary: `${shipment.trackingOrPro} was rated at class ${shipment.freightClass}. The contract FAK is class ${contract.fakClass}. Dollar impact is an estimate from approximate class factors, not a re-rate from the carrier tariff.`,
          fields: [
            { label: "PRO", value: shipment.trackingOrPro },
            { label: "Billed class", value: String(shipment.freightClass) },
            { label: "Contract FAK", value: String(contract.fakClass) },
            { label: "Net freight", value: net.toFixed(2) },
            { label: "Estimated impact", value: impact.toFixed(2) },
          ],
        },
        billedAmount: net,
        expectedAmount: roundMoney(net - impact),
        impact,
      });
    }
    return findings;
  },
};
