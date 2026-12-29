import { roundMoney, transportNet } from "../../money";
import { isGuaranteedService } from "../helpers";
import type { AuditRule, FindingDraft } from "../types";

export const lateDeliveryRule: AuditRule = {
  id: "late_delivery",
  name: "Late guaranteed delivery",
  category: "late_delivery",
  description:
    "When a guaranteed service has both a promised date and a delivery date, flags delivery after the promise as a refund candidate for the net transportation charge.",
  run(ctx) {
    const findings: FindingDraft[] = [];
    for (const shipment of ctx.shipments) {
      if (ctx.duplicateExtraIds.has(shipment.id)) continue;
      if (!isGuaranteedService(shipment)) continue;
      if (!shipment.deliveryDate || !shipment.promisedDate) continue;
      if (shipment.deliveryDate <= shipment.promisedDate) continue;
      const impact = roundMoney(transportNet(shipment));
      if (impact <= 0) continue;
      findings.push({
        shipmentId: shipment.id,
        ruleId: this.id,
        category: this.category,
        savingsType: "recoverable",
        trackingOrPro: shipment.trackingOrPro,
        carrier: shipment.carrier,
        title: `Late guaranteed delivery on ${shipment.trackingOrPro}`,
        ruleText: this.description,
        evidence: {
          summary: `${shipment.service ?? "Guaranteed service"} was promised ${shipment.promisedDate} and delivered ${shipment.deliveryDate}. Net transportation of ${impact.toFixed(2)} is a refund candidate, subject to the carrier's guarantee terms.`,
          fields: [
            { label: "Tracking / PRO", value: shipment.trackingOrPro },
            { label: "Service", value: shipment.service ?? "—" },
            { label: "Promised date", value: shipment.promisedDate },
            { label: "Delivery date", value: shipment.deliveryDate },
            { label: "Ship date", value: shipment.shipDate ?? "—" },
            { label: "Refund candidate", value: impact.toFixed(2) },
          ],
        },
        billedAmount: impact,
        expectedAmount: 0,
        impact,
      });
    }
    return findings;
  },
};
