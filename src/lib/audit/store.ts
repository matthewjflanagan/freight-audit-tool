import { sql, num0, text } from "../db";
import { newId } from "../ids";
import { loadBenchmarks, loadContracts, loadShipments, getThresholds } from "../repo";
import { runAudit } from "./engine";
import type { FindingDraft } from "./types";

export async function runAndStoreAudit(clientId: string, period: string) {
  const shipments = await loadShipments(clientId, period);
  if (shipments.length === 0) throw new Error("No shipments are imported for that month.");
  const contracts = await loadContracts(clientId);
  const benchmarks = await loadBenchmarks(clientId);
  const thresholds = await getThresholds(clientId);
  const result = runAudit({ shipments, contracts, benchmarks, thresholds });

  const prior = await sql<{ id: string }>(`select id from audit_runs where client_id = $1 and period = $2`, [
    clientId,
    period,
  ]);
  for (const row of prior) {
    await sql(`delete from audit_runs where id = $1`, [row.id]);
  }

  const runId = newId();
  await sql(
    `insert into audit_runs (id, client_id, period, thresholds, shipment_count, total_spend, recoverable, go_forward)
     values ($1,$2,$3,$4::jsonb,$5,$6,$7,$8)`,
    [
      runId,
      clientId,
      period,
      JSON.stringify(thresholds),
      result.shipmentCount,
      result.totalSpend,
      result.recoverable,
      result.goForward,
    ],
  );
  for (const finding of result.findings) {
    await insertFinding(runId, clientId, finding);
  }
  return { runId, ...result };
}

async function insertFinding(runId: string, clientId: string, finding: FindingDraft) {
  await sql(
    `insert into findings (
      id, audit_run_id, client_id, shipment_id, rule_id, category, savings_type, tracking_or_pro, carrier,
      title, rule_text, evidence, billed_amount, expected_amount, impact
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15)`,
    [
      newId(),
      runId,
      clientId,
      finding.shipmentId,
      finding.ruleId,
      finding.category,
      finding.savingsType,
      finding.trackingOrPro,
      finding.carrier,
      finding.title,
      finding.ruleText,
      JSON.stringify(finding.evidence),
      finding.billedAmount,
      finding.expectedAmount,
      finding.impact,
    ],
  );
}

export async function latestRun(clientId: string, period: string) {
  const rows = await sql<Record<string, unknown>>(
    `select * from audit_runs where client_id = $1 and period = $2 order by created_at desc limit 1`,
    [clientId, period],
  );
  return rows[0] ?? null;
}

export async function loadFindings(runId: string) {
  const rows = await sql<Record<string, unknown>>(
    `select * from findings where audit_run_id = $1 order by impact desc`,
    [runId],
  );
  return rows.map((row) => ({
    id: text(row.id),
    shipmentId: text(row.shipment_id),
    ruleId: text(row.rule_id),
    category: text(row.category),
    savingsType: text(row.savings_type),
    trackingOrPro: text(row.tracking_or_pro),
    carrier: text(row.carrier),
    title: text(row.title),
    ruleText: text(row.rule_text),
    evidence: typeof row.evidence === "string" ? JSON.parse(row.evidence) : row.evidence,
    billedAmount: row.billed_amount == null ? null : num0(row.billed_amount),
    expectedAmount: row.expected_amount == null ? null : num0(row.expected_amount),
    impact: num0(row.impact),
  }));
}
