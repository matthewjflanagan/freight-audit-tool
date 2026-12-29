import type { ClientRow } from "../repo";

type Finding = {
  carrier: string;
  trackingOrPro: string;
  ruleId: string;
  category: string;
  savingsType: string;
  title: string;
  impact: number;
  billedAmount: number | null;
  expectedAmount: number | null;
  evidence: { summary?: string };
};

export function disputeCsv(client: ClientRow, period: string, findings: Finding[]): string {
  const header = [
    "client",
    "period",
    "carrier",
    "tracking_or_pro",
    "rule",
    "category",
    "title",
    "billed_amount",
    "expected_amount",
    "dispute_amount",
    "evidence",
  ];
  const rows = findings
    .filter((finding) => finding.savingsType === "recoverable")
    .map((finding) =>
      [
        client.name,
        period,
        finding.carrier,
        finding.trackingOrPro,
        finding.ruleId,
        finding.category,
        finding.title,
        finding.billedAmount ?? "",
        finding.expectedAmount ?? "",
        finding.impact.toFixed(2),
        finding.evidence?.summary ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  const banner = client.isSample ? `"SAMPLE DATA — fictional client, not a real shipper"` : "";
  return [banner, header.join(","), ...rows].filter(Boolean).join("\n") + "\n";
}

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}
