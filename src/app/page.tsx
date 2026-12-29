"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { money, periodLabel } from "@/lib/format";

type Card = {
  id: string;
  name: string;
  industry: string;
  city: string;
  retainer: boolean;
  isSample: boolean;
  latestPeriod: string | null;
  spend: number;
  recoverable: number;
  goForward: number;
  audited: boolean;
};

export default function HomePage() {
  const [clients, setClients] = useState<Card[]>([]);
  const [viewerName, setViewerName] = useState("");
  const [simulated, setSimulated] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/portfolio");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load clients.");
    setClients(data.clients);
    setViewerName(data.viewerName);
    setSimulated(Boolean(data.simulated));
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  async function resetSamples() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/sample/reset", { method: "POST" });
      if (!response.ok) throw new Error("Could not reset sample data.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="topbar">
        <div>
          <h1>Client workspace</h1>
          <p className="lede">
            Import a month of parcel or LTL invoices, audit them against the contract on file, and leave with a savings report and a dispute file.
          </p>
        </div>
        <div className="row">
          <Link className="btn secondary" href="/clients/new">
            Add client
          </Link>
          <button className="btn" onClick={resetSamples} disabled={busy}>
            {busy ? "Resetting…" : "Reset sample data"}
          </button>
        </div>
      </div>
      {simulated ? (
        <div className="banner">Local preview is using a simulated viewer. Published use is limited to the signed-in owner.</div>
      ) : null}
      {viewerName ? <p className="muted">Signed in as {viewerName}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      <div className="grid cards">
        {clients.map((client) => (
          <Link key={client.id} href={`/clients/${client.id}`} className="card">
            <div className="row" style={{ marginBottom: 8 }}>
              {client.isSample ? <span className="badge sample">Sample data</span> : null}
              {client.retainer ? <span className="badge retainer">Retainer</span> : null}
            </div>
            <h3>{client.name}</h3>
            <p className="muted">
              {client.industry} · {client.city}
            </p>
            <p className="muted">{client.latestPeriod ? periodLabel(client.latestPeriod) : "No imports yet"}</p>
            <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", marginTop: 12 }}>
              <div>
                <div className="kpi-label">Spend</div>
                <div>{money(client.spend)}</div>
              </div>
              <div>
                <div className="kpi-label">Recoverable</div>
                <div className="good">{money(client.recoverable)}</div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </AppShell>
  );
}
