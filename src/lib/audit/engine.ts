import { roundMoney } from "../money";
import { RULES } from "./rules";
import {
  DEFAULT_THRESHOLDS,
  type AuditContext,
  type Benchmark,
  type Contract,
  type FindingDraft,
  type Shipment,
  type Thresholds,
} from "./types";

export type AuditResult = {
  findings: FindingDraft[];
  totalSpend: number;
  recoverable: number;
  goForward: number;
  shipmentCount: number;
};

export function runAudit(input: {
  shipments: Shipment[];
  contracts: Record<string, Contract>;
  benchmarks: Benchmark[];
  thresholds?: Partial<Thresholds>;
}): AuditResult {
  const ctx: AuditContext = {
    shipments: input.shipments,
    contracts: input.contracts,
    benchmarks: input.benchmarks,
    thresholds: { ...DEFAULT_THRESHOLDS, ...input.thresholds },
    duplicateExtraIds: new Set(),
  };

  const findings = RULES.flatMap((rule) => rule.run(ctx)).filter((finding) => finding.impact > 0);
  const totalSpend = roundMoney(input.shipments.reduce((sum, shipment) => sum + shipment.totalCharge, 0));

  return {
    findings,
    totalSpend,
    recoverable: cappedSavings(findings, input.shipments, "recoverable"),
    goForward: roundMoney(
      findings.filter((finding) => finding.savingsType === "go_forward").reduce((sum, finding) => sum + finding.impact, 0),
    ),
    shipmentCount: input.shipments.length,
  };
}

function cappedSavings(
  findings: FindingDraft[],
  shipments: Shipment[],
  savingsType: FindingDraft["savingsType"],
): number {
  const totals = new Map(shipments.map((shipment) => [shipment.id, shipment.totalCharge]));
  const used = new Map<string, number>();
  let sum = 0;
  for (const finding of findings.filter((item) => item.savingsType === savingsType)) {
    if (!finding.shipmentId) {
      sum += finding.impact;
      continue;
    }
    const cap = totals.get(finding.shipmentId) ?? finding.impact;
    const already = used.get(finding.shipmentId) ?? 0;
    const room = Math.max(0, cap - already);
    const take = Math.min(finding.impact, room);
    used.set(finding.shipmentId, already + take);
    sum += take;
  }
  return roundMoney(sum);
}

export { DEFAULT_THRESHOLDS, RULES };
