import { sql, num0, text } from "./db";
import { latestRun, loadFindings } from "./audit/store";
import { listPeriods, loadShipments } from "./repo";
import { roundMoney } from "./money";

export async function buildDashboard(clientId: string, period: string) {
  const periods = await listPeriods(clientId);
  const shipments = await loadShipments(clientId, period);
  const run = await latestRun(clientId, period);
  const findings = run ? await loadFindings(text(run.id)) : [];
  const spend = roundMoney(shipments.reduce((sum, shipment) => sum + shipment.totalCharge, 0));

  const byCategory = new Map<string, { count: number; impact: number }>();
  for (const finding of findings) {
    const current = byCategory.get(finding.category) ?? { count: 0, impact: 0 };
    current.count += 1;
    current.impact = roundMoney(current.impact + finding.impact);
    byCategory.set(finding.category, current);
  }

  const carrierMix = new Map<string, { shipments: number; spend: number }>();
  const lanes = new Map<string, { shipments: number; spend: number }>();
  for (const shipment of shipments) {
    const carrier = carrierMix.get(shipment.carrier) ?? { shipments: 0, spend: 0 };
    carrier.shipments += 1;
    carrier.spend = roundMoney(carrier.spend + shipment.totalCharge);
    carrierMix.set(shipment.carrier, carrier);
    const lane = `${shipment.originZip ?? "—"} → ${shipment.destZip ?? "—"}`;
    const laneRow = lanes.get(lane) ?? { shipments: 0, spend: 0 };
    laneRow.shipments += 1;
    laneRow.spend = roundMoney(laneRow.spend + shipment.totalCharge);
    lanes.set(lane, laneRow);
  }

  const trend = [];
  for (const item of [...periods].reverse()) {
    const itemRun = await latestRun(clientId, item);
    const itemShipments = await loadShipments(clientId, item);
    trend.push({
      period: item,
      spend: roundMoney(itemShipments.reduce((sum, shipment) => sum + shipment.totalCharge, 0)),
      recoverable: itemRun ? num0(itemRun.recoverable) : 0,
      goForward: itemRun ? num0(itemRun.go_forward) : 0,
      audited: Boolean(itemRun),
    });
  }

  return {
    period,
    periods,
    shipmentCount: shipments.length,
    spend,
    audited: Boolean(run),
    recoverable: run ? num0(run.recoverable) : 0,
    goForward: run ? num0(run.go_forward) : 0,
    findingCount: findings.length,
    byCategory: [...byCategory.entries()].map(([category, value]) => ({ category, ...value })),
    carrierMix: [...carrierMix.entries()].map(([carrier, value]) => ({ carrier, ...value })),
    topLanes: [...lanes.entries()]
      .map(([lane, value]) => ({ lane, ...value }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 8),
    trend,
    findings: findings.slice(0, 12),
  };
}

export async function portfolioSnapshot(owner: string) {
  const rows = await sql<Record<string, unknown>>(
    `select c.id, c.name, c.industry, c.city, c.retainer, c.is_sample,
            (select period from shipments s where s.client_id = c.id order by period desc limit 1) as latest_period
     from clients c where c.owner_sub = $1 order by c.name`,
    [owner],
  );
  const cards = [];
  for (const row of rows) {
    const period = text(row.latest_period);
    const dash = period ? await buildDashboard(text(row.id), period) : null;
    cards.push({
      id: text(row.id),
      name: text(row.name),
      industry: text(row.industry),
      city: text(row.city),
      retainer: Boolean(row.retainer),
      isSample: Boolean(row.is_sample),
      latestPeriod: period || null,
      spend: dash?.spend ?? 0,
      recoverable: dash?.recoverable ?? 0,
      goForward: dash?.goForward ?? 0,
      audited: dash?.audited ?? false,
    });
  }
  return cards;
}
