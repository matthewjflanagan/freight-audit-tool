"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { categoryLabel, money, periodLabel } from "@/lib/format";

type Dashboard = {
  period: string;
  shipmentCount: number;
  spend: number;
  recoverable: number;
  goForward: number;
  findingCount: number;
  byCategory: { category: string; count: number; impact: number }[];
  carrierMix: { carrier: string; shipments: number; spend: number }[];
  findings: { id: string; title: string; impact: number; savingsType: string; evidence: { summary?: string } }[];
};

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const [clientName, setClientName] = useState("");
  const [isSample, setIsSample] = useState(false);
  const [periods, setPeriods] = useState<string[]>([]);
  const [period, setPeriod] = useState("");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");

  async function load(next?: string) {
    const query = next ? `?period=${next}` : "";
    const response = await fetch(`/api/clients/${params.id}/dashboard${query}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load report.");
    setClientName(data.client.name);
    setIsSample(Boolean(data.client.isSample));
    setPeriods(data.periods ?? []);
    setDashboard(data.dashboard);
    setPeriod(data.dashboard?.period ?? "");
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [params.id]);

  return (
    <AppShell clientId={params.id} clientName={clientName}>
      <div className="topbar no-print">
        <div>
          <h1>Client report</h1>
          <p className="lede">Executive summary for the shipper, plus the files used to pursue refunds.</p>
        </div>
        <div className="row">
          <select
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value);
              load(event.target.value).catch((err: Error) => setError(err.message));
            }}
          >
            {periods.map((item) => (
              <option key={item} value={item}>
                {periodLabel(item)}
              </option>
            ))}
          </select>
          {period ? (
            <>
              <a className="btn" href={`/api/clients/${params.id}/report/pdf?period=${period}`}>
                Download PDF
              </a>
              <a className="btn secondary" href={`/api/clients/${params.id}/report/disputes?period=${period}`}>
                Dispute CSV
              </a>
              <button className="btn secondary" onClick={() => window.print()}>
                Print
              </button>
            </>
          ) : null}
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}
      {dashboard ? (
        <article className="report">
          <div className="report-kicker">FLANAGAN FREIGHT AUDIT</div>
          <h1>Freight savings report</h1>
          <p>
            {clientName} · {periodLabel(dashboard.period)}
          </p>
          <p className="muted">Prepared by Matt Flanagan, CPSM</p>
          {isSample ? <div className="banner">SAMPLE DATA — fictional shipper for demonstration. Not a real client.</div> : null}
          <h2>Executive summary</h2>
          <p>
            In {periodLabel(dashboard.period)}, {clientName} spent {money(dashboard.spend)} across {dashboard.shipmentCount} shipments.
            The audit identified {money(dashboard.recoverable)} in charges that are candidates for carrier dispute or refund, and{" "}
            {money(dashboard.goForward)} in go-forward savings from rate and lane opportunities.
          </p>
          <div className="grid kpis" style={{ margin: "18px 0" }}>
            <div>
              <div className="kpi-label">Spend</div>
              <div className="kpi-value">{money(dashboard.spend)}</div>
            </div>
            <div>
              <div className="kpi-label">Recoverable</div>
              <div className="kpi-value good">{money(dashboard.recoverable)}</div>
            </div>
            <div>
              <div className="kpi-label">Go-forward</div>
              <div className="kpi-value blue">{money(dashboard.goForward)}</div>
            </div>
            <div>
              <div className="kpi-label">Findings</div>
              <div className="kpi-value">{dashboard.findingCount}</div>
            </div>
          </div>
          <h2>Findings by category</h2>
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Count</th>
                <th>Impact</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.byCategory.map((row) => (
                <tr key={row.category}>
                  <td>{categoryLabel(row.category)}</td>
                  <td>{row.count}</td>
                  <td>{money(row.impact)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2 style={{ marginTop: 22 }}>Largest findings</h2>
          {dashboard.findings.slice(0, 8).map((finding) => (
            <div className="finding" key={finding.id}>
              <strong>{finding.title}</strong> · {money(finding.impact)}
              <div className="evidence">{finding.evidence?.summary}</div>
            </div>
          ))}
          <p className="muted" style={{ marginTop: 24 }}>
            Recoverable amounts are dispute or refund candidates under the contract terms on file. Go-forward amounts include near-list pricing and comparisons to user-entered target rates. Those targets are not published carrier tariffs. Weight and class dollar impacts are estimates.
          </p>
        </article>
      ) : (
        <div className="card">Import and audit a month to produce the client report.</div>
      )}
    </AppShell>
  );
}
