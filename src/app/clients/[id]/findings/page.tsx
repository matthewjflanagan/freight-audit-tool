"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { categoryLabel, money, periodLabel } from "@/lib/format";

type Finding = {
  id: string;
  title: string;
  category: string;
  savingsType: string;
  impact: number;
  carrier: string;
  trackingOrPro: string;
  ruleText: string;
  evidence: { summary?: string; fields?: { label: string; value: string }[] };
};

function FindingsInner() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const [clientName, setClientName] = useState("");
  const [period, setPeriod] = useState(search.get("period") ?? "");
  const [findings, setFindings] = useState<Finding[]>([]);
  const [category, setCategory] = useState("all");
  const [error, setError] = useState("");

  useEffect(() => {
    const query = period ? `?period=${period}` : "";
    fetch(`/api/clients/${params.id}/findings${query}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load findings.");
        setClientName(data.client.name);
        setPeriod(data.period ?? "");
        setFindings(data.findings ?? []);
      })
      .catch((err: Error) => setError(err.message));
  }, [params.id, period]);

  const visible = useMemo(
    () => findings.filter((finding) => category === "all" || finding.category === category),
    [findings, category],
  );

  return (
    <AppShell clientId={params.id} clientName={clientName}>
      <div className="topbar">
        <div>
          <h1>Findings</h1>
          <p className="lede">{period ? periodLabel(period) : "No audited month yet."} Each finding shows the rule, the evidence, and the dollar impact.</p>
        </div>
        <select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">All categories</option>
          {[...new Set(findings.map((finding) => finding.category))].map((item) => (
            <option key={item} value={item}>
              {categoryLabel(item)}
            </option>
          ))}
        </select>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="card">
        {visible.map((finding) => (
          <div className="finding" key={finding.id}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>{finding.title}</strong>
              <span>{money(finding.impact)}</span>
            </div>
            <div className="muted">
              {finding.carrier} · {finding.trackingOrPro} · {categoryLabel(finding.category)} ·{" "}
              {finding.savingsType === "recoverable" ? "Recoverable" : "Go-forward"}
            </div>
            <div className="evidence">{finding.ruleText}</div>
            <div className="evidence">{finding.evidence?.summary}</div>
            {finding.evidence?.fields ? (
              <div className="table-wrap">
                <table>
                  <tbody>
                    {finding.evidence.fields.map((field) => (
                      <tr key={field.label}>
                        <th>{field.label}</th>
                        <td>{field.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ))}
        {visible.length === 0 ? <p className="muted">No findings for this filter.</p> : null}
      </div>
    </AppShell>
  );
}

export default function FindingsPage() {
  return (
    <Suspense fallback={<div className="main">Loading findings…</div>}>
      <FindingsInner />
    </Suspense>
  );
}
