import { formatPct, roundMoney, transportNet } from "../../money";
import type { AuditRule, FindingDraft } from "../types";

export const fuelRule: AuditRule = {
  id: "fuel_surcharge",
  name: "Fuel surcharge vs contract",
  category: "fuel",
  description:
    "Computes fuel as a percent of net transportation and flags fuel above the contracted fuel percent or the contracted fuel cap.",
  run(ctx) {
    const findings: FindingDraft[] = [];
    for (const shipment of ctx.shipments) {
      if (ctx.duplicateExtraIds.has(shipment.id)) continue;
      const contract = ctx.contracts[shipment.carrier];
      if (!contract || shipment.fuelCharge == null || shipment.fuelCharge <= 0) continue;
      const limit =
        contract.fuelBasis === "cap" ? contract.fuelCapPct : (contract.contractedFuelPct ?? contract.fuelCapPct);
      if (limit == null) continue;
      const net = transportNet(shipment);
      if (net <= 0) continue;
      const billedPct = (shipment.fuelCharge / net) * 100;
      if (billedPct <= limit + ctx.thresholds.fuelTolerancePct) continue;
      const expected = roundMoney(net * (limit / 100));
      const impact = roundMoney(shipment.fuelCharge - expected);
      if (impact <= 0) continue;
      findings.push({
        shipmentId: shipment.id,
        ruleId: this.id,
        category: this.category,
        savingsType: "recoverable",
        trackingOrPro: shipment.trackingOrPro,
        carrier: shipment.carrier,
        title: `Fuel surcharge above contract on ${shipment.trackingOrPro}`,
        ruleText: this.description,
        evidence: {
          summary: `Fuel of ${shipment.fuelCharge.toFixed(2)} is ${formatPct(billedPct)} of net transportation ${net.toFixed(2)}. The contract limit is ${formatPct(limit)}.`,
          fields: [
            { label: "Tracking / PRO", value: shipment.trackingOrPro },
            { label: "Net transportation", value: net.toFixed(2) },
            { label: "Fuel billed", value: shipment.fuelCharge.toFixed(2) },
            { label: "Fuel billed %", value: formatPct(billedPct, 2) },
            { label: "Contract limit", value: formatPct(limit, 2) },
            { label: "Fuel basis", value: contract.fuelBasis === "cap" ? "Contracted cap" : "Contracted percent" },
            { label: "Expected fuel", value: expected.toFixed(2) },
          ],
        },
        billedAmount: shipment.fuelCharge,
        expectedAmount: expected,
        impact,
      });
    }
    return findings;
  },
};
