import PDFDocument from "pdfkit";
import { formatMoney } from "../money";
import type { ClientRow } from "../repo";

type Dashboard = {
  period: string;
  shipmentCount: number;
  spend: number;
  recoverable: number;
  goForward: number;
  findingCount: number;
  byCategory: { category: string; count: number; impact: number }[];
  carrierMix: { carrier: string; shipments: number; spend: number }[];
  topLanes: { lane: string; shipments: number; spend: number }[];
};

type Finding = {
  title: string;
  category: string;
  savingsType: string;
  impact: number;
  trackingOrPro: string;
  carrier: string;
  evidence: { summary?: string };
};

export async function buildSavingsPdf(input: {
  client: ClientRow;
  dashboard: Dashboard;
  findings: Finding[];
}): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margin: 54 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(chunk as Buffer));
  const done = new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });

  const { client, dashboard, findings } = input;
  doc.fillColor("#1b2838").fontSize(11).text("FLANAGAN FREIGHT AUDIT", { characterSpacing: 1.2 });
  doc.moveDown(0.3);
  doc.fontSize(22).fillColor("#1c2430").text("Freight savings report");
  doc.moveDown(0.2);
  doc.fontSize(12).fillColor("#3d4a5c").text(`${client.name}  ·  ${dashboard.period}`);
  doc.fontSize(10).text("Prepared by Matt Flanagan, CPSM");
  if (client.isSample) {
    doc.moveDown(0.4);
    doc.fillColor("#8a3b12").text("SAMPLE DATA — fictional shipper for demonstration. Not a real client.");
  }

  doc.moveDown(1);
  doc.fillColor("#1c2430").fontSize(14).text("Executive summary");
  doc.moveDown(0.4);
  doc.fontSize(10.5).fillColor("#243040").text(summaryText(client, dashboard), { lineGap: 3 });

  doc.moveDown(0.8);
  kpi(doc, "Total spend", formatMoney(dashboard.spend));
  kpi(doc, "Recoverable (dispute / refund)", formatMoney(dashboard.recoverable));
  kpi(doc, "Go-forward savings", formatMoney(dashboard.goForward));
  kpi(doc, "Shipments audited", String(dashboard.shipmentCount));

  doc.moveDown(0.8);
  doc.fontSize(14).fillColor("#1c2430").text("Findings by category");
  doc.moveDown(0.3);
  for (const row of dashboard.byCategory) {
    doc.fontSize(10).fillColor("#243040").text(`${labelCategory(row.category)}: ${row.count} findings, ${formatMoney(row.impact)}`);
  }
  if (dashboard.byCategory.length === 0) doc.fontSize(10).text("No findings for this period.");

  doc.moveDown(0.8);
  doc.fontSize(14).fillColor("#1c2430").text("Carrier mix");
  doc.moveDown(0.3);
  for (const row of dashboard.carrierMix) {
    doc.fontSize(10).text(`${row.carrier}: ${row.shipments} shipments, ${formatMoney(row.spend)}`);
  }

  doc.moveDown(0.8);
  doc.fontSize(14).fillColor("#1c2430").text("Largest disputable items");
  doc.moveDown(0.3);
  const recoverable = findings.filter((finding) => finding.savingsType === "recoverable").slice(0, 12);
  for (const finding of recoverable) {
    doc.fontSize(10).fillColor("#1c2430").text(`${finding.carrier} ${finding.trackingOrPro}  ·  ${formatMoney(finding.impact)}`);
    doc.fontSize(9).fillColor("#3d4a5c").text(finding.evidence?.summary ?? finding.title, { lineGap: 2 });
    doc.moveDown(0.35);
  }

  doc.moveDown(0.6);
  doc.fontSize(9).fillColor("#5c6b7a").text(
    "Recoverable amounts are dispute or refund candidates under the contract terms on file. Go-forward amounts include lanes priced near list and comparisons to user-entered target rates; those targets are not published carrier tariffs. Dollar impacts that depend on weight or class are estimates. Findings on the same shipment are capped at that shipment's total when the headline recoverable figure is calculated.",
    { lineGap: 2 },
  );

  doc.end();
  return done;
}

function kpi(doc: PDFKit.PDFDocument, label: string, value: string) {
  doc.fontSize(10).fillColor("#5c6b7a").text(label);
  doc.fontSize(13).fillColor("#1c2430").text(value);
  doc.moveDown(0.25);
}

function summaryText(client: ClientRow, dashboard: Dashboard): string {
  const top = [...dashboard.byCategory].sort((a, b) => b.impact - a.impact)[0];
  const topText = top ? ` The largest category is ${labelCategory(top.category)} at ${formatMoney(top.impact)}.` : "";
  return `In ${dashboard.period}, ${client.name} spent ${formatMoney(dashboard.spend)} across ${dashboard.shipmentCount} shipments. The audit identified ${formatMoney(dashboard.recoverable)} in charges that are candidates for carrier dispute or refund, and ${formatMoney(dashboard.goForward)} in go-forward savings from rate and lane opportunities.${topText}`;
}

function labelCategory(category: string): string {
  const labels: Record<string, string> = {
    duplicate: "Duplicate charges",
    accessorial: "Accessorials",
    dim_weight: "DIM weight",
    fuel: "Fuel surcharge",
    discount: "Discount shortfall",
    freight_class: "Freight class / FAK",
    benchmark: "Near-list and benchmarks",
    late_delivery: "Late guaranteed delivery",
  };
  return labels[category] ?? category;
}
