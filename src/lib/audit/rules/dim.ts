import { roundMoney, transportNet } from "../../money";
import { ceilPound, roundDim } from "../helpers";
import type { AuditRule, FindingDraft } from "../types";

export const dimRule: AuditRule = {
  id: "dim_weight",
  name: "Dimensional weight",
  category: "dim_weight",
  description:
    "Recomputes billable weight from dimensions and the contracted DIM divisor. Flags billed weight above that billable weight and estimates the dollar impact from the shipment's net transportation charge.",
  run(ctx) {
    const findings: FindingDraft[] = [];
    for (const shipment of ctx.shipments) {
      if (ctx.duplicateExtraIds.has(shipment.id)) continue;
      const contract = ctx.contracts[shipment.carrier];
      const divisor = contract?.dimDivisor;
      if (!divisor || divisor <= 0) continue;
      if (
        shipment.lengthIn == null ||
        shipment.widthIn == null ||
        shipment.heightIn == null ||
        shipment.weightBilled == null
      ) {
        continue;
      }
      const length = roundDim(shipment.lengthIn);
      const width = roundDim(shipment.widthIn);
      const height = roundDim(shipment.heightIn);
      const dimWeight = ceilPound((length * width * height) / divisor);
      const actual = shipment.weightActual != null ? ceilPound(shipment.weightActual) : 0;
      const correctBillable = Math.max(actual, dimWeight);
      const overLbs = shipment.weightBilled - correctBillable;
      if (overLbs <= ctx.thresholds.dimToleranceLbs) continue;
      const net = transportNet(shipment);
      const impact = shipment.weightBilled > 0 ? roundMoney(net * (overLbs / shipment.weightBilled)) : 0;
      if (impact <= 0) continue;
      findings.push({
        shipmentId: shipment.id,
        ruleId: this.id,
        category: this.category,
        savingsType: "recoverable",
        trackingOrPro: shipment.trackingOrPro,
        carrier: shipment.carrier,
        title: `Billed weight exceeds DIM calculation on ${shipment.trackingOrPro}`,
        ruleText: this.description,
        evidence: {
          summary: `Dimensions ${length}×${width}×${height} with divisor ${divisor} produce DIM weight ${dimWeight} lb. Correct billable weight is ${correctBillable} lb; the carrier billed ${shipment.weightBilled} lb.`,
          fields: [
            { label: "Tracking / PRO", value: shipment.trackingOrPro },
            { label: "Dimensions (in)", value: `${shipment.lengthIn} × ${shipment.widthIn} × ${shipment.heightIn}` },
            { label: "Contracted divisor", value: String(divisor) },
            { label: "Actual weight", value: shipment.weightActual != null ? String(shipment.weightActual) : "—" },
            { label: "Computed DIM weight", value: String(dimWeight) },
            { label: "Correct billable weight", value: String(correctBillable) },
            { label: "Billed weight", value: String(shipment.weightBilled) },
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
