import { roundMoney } from "../../money";
import { normalizeKey } from "../helpers";
import type { AccessorialTerm, AuditRule, FindingDraft } from "../types";

function matchTerm(terms: AccessorialTerm[], code: string, description: string): AccessorialTerm | undefined {
  const codeKey = normalizeKey(code);
  const descKey = normalizeKey(description);
  return terms.find((term) => {
    const termCode = normalizeKey(term.code);
    const termLabel = normalizeKey(term.label);
    return termCode === codeKey || termLabel === descKey || descKey.includes(termCode) || descKey.includes(termLabel);
  });
}

export const accessorialRule: AuditRule = {
  id: "accessorial_contract",
  name: "Accessorials vs contract",
  category: "accessorial",
  description:
    "Flags an accessorial that is not on the contracted schedule, is marked not allowed, or is billed above the agreed price.",
  run(ctx) {
    const findings: FindingDraft[] = [];
    for (const shipment of ctx.shipments) {
      if (ctx.duplicateExtraIds.has(shipment.id)) continue;
      const contract = ctx.contracts[shipment.carrier];
      for (const charge of shipment.charges) {
        if (charge.amount <= 0) continue;
        const term = contract ? matchTerm(contract.accessorials, charge.code, charge.description) : undefined;
        if (!contract || !term || !term.allowed) {
          const impact = roundMoney(charge.amount);
          findings.push({
            shipmentId: shipment.id,
            ruleId: this.id,
            category: this.category,
            savingsType: "recoverable",
            trackingOrPro: shipment.trackingOrPro,
            carrier: shipment.carrier,
            title: `${charge.description} is not an agreed accessorial`,
            ruleText: this.description,
            evidence: {
              summary: `${shipment.carrier} billed ${charge.description} at ${impact.toFixed(2)} on ${shipment.trackingOrPro}. That accessorial is not allowed under the contract on file.`,
              fields: [
                { label: "Tracking / PRO", value: shipment.trackingOrPro },
                { label: "Accessorial", value: charge.description },
                { label: "Billed", value: charge.amount.toFixed(2) },
                { label: "Contract", value: contract ? "Not on agreed schedule" : "No contract on file for this carrier" },
              ],
            },
            billedAmount: charge.amount,
            expectedAmount: 0,
            impact,
          });
          continue;
        }
        if (term.contractedPrice != null && charge.amount > term.contractedPrice + 0.009) {
          const impact = roundMoney(charge.amount - term.contractedPrice);
          findings.push({
            shipmentId: shipment.id,
            ruleId: this.id,
            category: this.category,
            savingsType: "recoverable",
            trackingOrPro: shipment.trackingOrPro,
            carrier: shipment.carrier,
            title: `${charge.description} billed above the contracted price`,
            ruleText: this.description,
            evidence: {
              summary: `${charge.description} on ${shipment.trackingOrPro} was billed at ${charge.amount.toFixed(2)}; the contract price is ${term.contractedPrice.toFixed(2)}.`,
              fields: [
                { label: "Tracking / PRO", value: shipment.trackingOrPro },
                { label: "Accessorial", value: term.label },
                { label: "Billed", value: charge.amount.toFixed(2) },
                { label: "Contracted price", value: term.contractedPrice.toFixed(2) },
                { label: "Overage", value: impact.toFixed(2) },
              ],
            },
            billedAmount: charge.amount,
            expectedAmount: term.contractedPrice,
            impact,
          });
        }
      }
    }
    return findings;
  },
};
