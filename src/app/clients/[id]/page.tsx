"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { categoryLabel, money, periodLabel } from "@/lib/format";

type Dashboard = {
  period: string;
  periods: string[];
  shipmentCount: number;
  spend: number;
  audited: boolean;
  recoverable: number;
  goForward: number;
  findingCount: number;
  byCategory: { category: string; count: number; impact: number }[];
  carrierMix: { carrier: string; shipments: number; spend: number }[];
  topLanes: { lane: string; shipments: number; spend: number }[];
  trend: { period: string; spend: number; recoverable: number; goForward: number; audited: boolean }[];
  findings: { id: string; title: string; impact: number; savingsType: string; evidence: { summary?: string } }[];
};

function ClientDashboardInner() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const [clientName, setClientName] = useState("");
  const [isSample, setIsSample] = useState(false);
  const [period, setPeriod] = useState("");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [periods, setPeriods] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(nextPeriod?: string) {
    const query = nextPeriod ? `?period=${nextPeriod}` : "";
    const response = await fetch(`/api/clients/${params.id}/dashboard${query}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load dashboard.");
    setClientName(data.client.name);
    setIsSample(Boolean(data.client.isSample));
    setPeriods(data.periods ?? []);
    setDashboard(data.dashboard);
    setPeriod(data.dashboard?.period ?? data.periods?.[0] ?? "");
  }

  useEffect(() => {
    const requested = search.get("period") ?? undefined;
    load(requested).catch((err: Error) => setError(err.message));
  }, [params.id, search]);

  const maxCategory = useMemo(
    () => Math.max(1, ...(dashboard?.byCategory.map((row) => row.impact) ?? [1])),
    [dashboard],
  );
  const maxTrend = useMemo(() => Math.max(1, ...(dashboard?.trend.map((row) => row.spend) ?? [1])), [dashboard]);

  async function runAudit() {
    if (!period) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/clients/${params.id}/audit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ period }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Audit failed.");
      await load(period);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audit failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell clientId={params.id} clientName={clientName}>
      <div className="topbar">
        <div>
          <h1>{clientName || "Client"}</h1>
          <p className="lede">Monthly spend, recoverable charges, and go-forward rate opportunities.</p>
        </div>
        <div className="row">
          <select
            value={period}
            onChange={(event) => {
              const next = event.target.value;
              setPeriod(next);
              load(next).catch((err: Error) => setError(err.message));
            }}
          >
            {periods.map((item) => (
              <option key={item} value={item}>
                {periodLabel(item)}
              </option>
            ))}
          </select>
          <button className="btn copper" onClick={runAudit} disabled={busy || !period}>
            {busy ? "Auditing…" : "Run audit"}
          </button>
          <Link className="btn secondary" href={`/clients/${params.id}/import`}>
            Import month
          </Link>
        </div>
      </div>
      {isSample ? <div className="banner">SAMPLE DATA — fictional shipper for demonstration. Not a real client.</div> : null}
      {error ? <p className="error">{error}</p> : null}
      {!dashboard ? (
        <div className="card">No shipments imported yet. Start with an invoice file, or open a sample client.</div>
      ) : (
        <>
          {!dashboard.audited ? <div className="banner">This month is imported but not audited yet. Run the audit to produce findings.</div> : null}
          <div className="grid kpis">
            <div className="card">
              <div className="kpi-label">Total spend</div>
              <div className="kpi-value">{money(dashboard.spend)}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Recoverable</div>
              <div className="kpi-value good">{money(dashboard.recoverable)}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Go-forward</div>
              <div className="kpi-value blue">{money(dashboard.goForward)}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Findings</div>
              <div className="kpi-value">{dashboard.findingCount}</div>
            </div>
          </div>

          <div className="split" style={{ marginTop: 16 }}>
            <div className="card">
              <h2>Findings by category</h2>
              <div className="bars" style={{ marginTop: 14 }}>
                {dashboard.byCategory.map((row) => (
                  <div className="bar-row" key={row.category}>
                    <span>{categoryLabel(row.category)}</span>
                    <div className="bar">
                      <span style={{ width: `${(row.impact / maxCategory) * 100}%` }} />
                    </div>
                    <span>{money(row.impact)}</span>
                  </div>
                ))}
                {dashboard.byCategory.length === 0 ? <p className="muted">No findings yet.</p> : null}
              </div>
            </div>
            <div className="card">
              <h2>Carrier mix</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Carrier</th>
                      <th>Shipments</th>
                      <th>Spend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.carrierMix.map((row) => (
                      <tr key={row.carrier}>
                        <td>{row.carrier}</td>
                        <td>{row.shipments}</td>
                        <td>{money(row.spend)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="split even" style={{ marginTop: 16 }}>
            <div className="card">
              <h2>Top lanes</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Lane</th>
                      <th>Shipments</th>
                      <th>Spend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.topLanes.map((row) => (
                      <tr key={row.lane}>
                        <td>{row.lane}</td>
                        <td>{row.shipments}</td>
                        <td>{money(row.spend)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card">
              <h2>Month-over-month spend</h2>
              <div className="trend" style={{ marginTop: 16 }}>
                {dashboard.trend.map((row) => (
                  <div className="trend-col" key={row.period}>
                    <div className="trend-bar" style={{ height: `${Math.max(12, (row.spend / maxTrend) * 110)}px` }} />
                    <div className="muted" style={{ fontSize: 12 }}>
                      {row.period.slice(5)}
                    </div>
                    <div style={{ fontSize: 12 }}>{money(row.spend)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card" style={{ marginTop: 16 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h2>Largest findings</h2>
              <Link href={`/clients/${params.id}/findings?period=${period}`}>View all</Link>
            </div>
            {dashboard.findings.map((finding) => (
              <div className="finding" key={finding.id}>
                <strong>{finding.title}</strong>
                <div className="row">
                  <span>{money(finding.impact)}</span>
                  <span className="muted">{finding.savingsType === "recoverable" ? "Recoverable" : "Go-forward"}</span>
                </div>
                <div className="evidence">{finding.evidence?.summary}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </AppShell>
  );
}

export default function ClientDashboardPage() {
  return (
    <Suspense fallback={<div className="main">Loading dashboard…</div>}>
      <ClientDashboardInner />
    </Suspense>
  );
}
