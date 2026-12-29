"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { CANONICAL_FIELDS, type ColumnMapping } from "@/lib/import/schema";

export default function ImportPage() {
  const params = useParams<{ id: string }>();
  const [clientName, setClientName] = useState("");
  const [isSample, setIsSample] = useState(false);
  const [step, setStep] = useState(1);
  const [carrier, setCarrier] = useState("UPS");
  const [period, setPeriod] = useState("2026-12");
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [sampleRows, setSampleRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({ fields: {}, accessorials: [] });
  const [remembered, setRemembered] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/clients/${params.id}`)
      .then((response) => response.json())
      .then((data) => {
        setClientName(data.client?.name ?? "");
        setIsSample(Boolean(data.client?.isSample));
      })
      .catch(() => setError("Could not load client."));
  }, [params.id]);

  async function preview() {
    if (!file) {
      setError("Choose a file first.");
      return;
    }
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("file", file);
    form.set("carrier", carrier);
    const response = await fetch(`/api/clients/${params.id}/import/preview`, { method: "POST", body: form });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Could not read the file.");
      return;
    }
    setHeaders(data.headers);
    setSampleRows(data.sampleRows);
    setMapping(data.mapping);
    setRemembered(Boolean(data.remembered));
    setStep(2);
  }

  async function commit() {
    if (!file) return;
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("file", file);
    form.set("carrier", carrier);
    form.set("period", period);
    form.set("mapping", JSON.stringify(mapping));
    const response = await fetch(`/api/clients/${params.id}/import`, { method: "POST", body: form });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Import failed.");
      return;
    }
    setMessage(`Imported ${data.rowCount} shipments. Mapping saved for ${carrier}.`);
    setStep(3);
  }

  return (
    <AppShell clientId={params.id} clientName={clientName}>
      <h1>Import invoice data</h1>
      <p className="lede">Upload a carrier CSV or XLSX, map the columns once, and the workspace remembers that mapping for this client and carrier.</p>
      {isSample ? (
        <div className="banner">
          SAMPLE DATA. December files for this demo live in the app:{" "}
          <a href="/samples/piedmont-ups-2026-12.csv">Piedmont UPS CSV</a>,{" "}
          <a href="/samples/piedmont-ups-2026-12.xlsx">Piedmont UPS XLSX</a>,{" "}
          <a href="/samples/queen-city-fedex-2026-12.csv">Queen City FedEx CSV</a>.
        </div>
      ) : null}
      <div className="steps">
        <span className={`step ${step === 1 ? "on" : ""}`}>1. File</span>
        <span className={`step ${step === 2 ? "on" : ""}`}>2. Map columns</span>
        <span className={`step ${step === 3 ? "on" : ""}`}>3. Imported</span>
      </div>
      {error ? <p className="error">{error}</p> : null}
      {step === 1 ? (
        <div className="card" style={{ maxWidth: 640 }}>
          <div className="field">
            <label>Carrier</label>
            <input value={carrier} onChange={(event) => setCarrier(event.target.value)} />
          </div>
          <div className="field">
            <label>Invoice month</label>
            <input value={period} onChange={(event) => setPeriod(event.target.value)} placeholder="YYYY-MM" />
          </div>
          <div className="field">
            <label>CSV or XLSX</label>
            <input type="file" accept=".csv,.xlsx,.xls" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          </div>
          <button className="btn" onClick={preview} disabled={busy}>
            {busy ? "Reading…" : "Read file"}
          </button>
        </div>
      ) : null}
      {step === 2 ? (
        <div className="card">
          <p className="muted">
            {remembered ? "Loaded the mapping saved for this client and carrier." : "Suggested mapping from the file headers. Adjust anything that looks wrong."}
          </p>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))" }}>
            {CANONICAL_FIELDS.map((field) => (
              <div className="field" key={field.key}>
                <label>{field.label}</label>
                <select
                  value={mapping.fields[field.key] ?? ""}
                  onChange={(event) =>
                    setMapping({
                      ...mapping,
                      fields: { ...mapping.fields, [field.key]: event.target.value || undefined },
                    })
                  }
                >
                  <option value="">Not in file</option>
                  {headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <h3>Accessorial columns</h3>
          {mapping.accessorials.map((item, index) => (
            <div className="row" key={`${item.column}-${index}`} style={{ marginBottom: 8 }}>
              <select
                value={item.column}
                onChange={(event) => {
                  const next = [...mapping.accessorials];
                  next[index] = { ...item, column: event.target.value };
                  setMapping({ ...mapping, accessorials: next });
                }}
              >
                {headers.map((header) => (
                  <option key={header} value={header}>
                    {header}
                  </option>
                ))}
              </select>
              <input
                value={item.label}
                onChange={(event) => {
                  const next = [...mapping.accessorials];
                  next[index] = { ...item, label: event.target.value };
                  setMapping({ ...mapping, accessorials: next });
                }}
              />
            </div>
          ))}
          <button
            className="btn secondary"
            type="button"
            onClick={() =>
              setMapping({
                ...mapping,
                accessorials: [...mapping.accessorials, { column: headers[0] ?? "", code: "other", label: "Other accessorial" }],
              })
            }
          >
            Add accessorial column
          </button>
          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table>
              <thead>
                <tr>
                  {headers.slice(0, 8).map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sampleRows.map((row, index) => (
                  <tr key={index}>
                    {headers.slice(0, 8).map((header) => (
                      <td key={header}>{row[header]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn secondary" onClick={() => setStep(1)}>
              Back
            </button>
            <button className="btn" onClick={commit} disabled={busy}>
              {busy ? "Importing…" : "Import shipments"}
            </button>
          </div>
        </div>
      ) : null}
      {step === 3 ? (
        <div className="card">
          <p>{message}</p>
          <p className="muted">Re-importing the same carrier and month replaces the earlier file. Run the audit from the dashboard when every carrier for the month is in.</p>
          <a className="btn" href={`/clients/${params.id}`}>
            Open dashboard
          </a>
        </div>
      ) : null}
    </AppShell>
  );
}
