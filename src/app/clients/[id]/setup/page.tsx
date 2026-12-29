"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { Benchmark, Contract, Thresholds } from "@/lib/audit/types";

type Client = {
  id: string;
  name: string;
  industry: string;
  city: string;
  contactName: string;
  contactEmail: string;
  notes: string;
  retainer: boolean;
  isSample: boolean;
};

const emptyContract = (): Contract => ({
  carrier: "",
  mode: "parcel",
  dimDivisor: 139,
  fuelBasis: "percent",
  contractedFuelPct: 15,
  fuelCapPct: null,
  fakClass: null,
  services: [{ service: "Ground", discountPct: 30, minimumCharge: null }],
  accessorials: [{ code: "residential", label: "Residential", contractedPrice: 5, allowed: true }],
});

export default function SetupPage() {
  const params = useParams<{ id: string }>();
  const [client, setClient] = useState<Client | null>(null);
  const [contracts, setContracts] = useState<Record<string, Contract>>({});
  const [draft, setDraft] = useState<Contract>(emptyContract());
  const [benchmarks, setBenchmarks] = useState<Benchmark[]>([]);
  const [thresholds, setThresholds] = useState<Thresholds | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const [clientRes, contractRes, benchRes, thresholdRes] = await Promise.all([
      fetch(`/api/clients/${params.id}`),
      fetch(`/api/clients/${params.id}/contracts`),
      fetch(`/api/clients/${params.id}/benchmarks`),
      fetch(`/api/clients/${params.id}/thresholds`),
    ]);
    const clientData = await clientRes.json();
    if (!clientRes.ok) throw new Error(clientData.error || "Could not load client.");
    setClient(clientData.client);
    setContracts((await contractRes.json()).contracts ?? {});
    setBenchmarks((await benchRes.json()).benchmarks ?? []);
    setThresholds((await thresholdRes.json()).thresholds ?? null);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [params.id]);

  async function saveProfile() {
    if (!client) return;
    const response = await fetch(`/api/clients/${params.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(client),
    });
    if (!response.ok) setError("Could not save profile.");
    else setMessage("Profile saved.");
  }

  async function saveDraft() {
    if (!draft.carrier.trim()) {
      setError("Carrier is required.");
      return;
    }
    const response = await fetch(`/api/clients/${params.id}/contracts`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contract: draft }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not save contract.");
      return;
    }
    setContracts(data.contracts);
    setMessage(`Saved ${draft.carrier} contract.`);
  }

  async function saveBenchmarks() {
    const response = await fetch(`/api/clients/${params.id}/benchmarks`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        benchmarks: benchmarks.map((row) => ({
          carrier: row.carrier,
          service: row.service,
          zone: row.zone,
          originPrefix: row.originPrefix,
          destPrefix: row.destPrefix,
          weightMin: Number(row.weightMin),
          weightMax: Number(row.weightMax),
          targetRate: Number(row.targetRate),
          label: row.label,
        })),
      }),
    });
    if (!response.ok) setError("Could not save benchmarks.");
    else {
      setBenchmarks((await response.json()).benchmarks);
      setMessage("Benchmarks saved. These are user-entered targets, not carrier tariffs.");
    }
  }

  async function saveThresholds() {
    if (!thresholds) return;
    const response = await fetch(`/api/clients/${params.id}/thresholds`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(thresholds),
    });
    if (!response.ok) setError("Could not save thresholds.");
    else setMessage("Thresholds saved. Re-run the audit to apply them.");
  }

  return (
    <AppShell clientId={params.id} clientName={client?.name}>
      <h1>Contract and setup</h1>
      <p className="lede">Profile, carrier terms, user-entered benchmarks, and audit thresholds.</p>
      {client?.isSample ? <div className="banner">SAMPLE DATA — fictional shipper for demonstration. Not a real client.</div> : null}
      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="good">{message}</p> : null}

      {client ? (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2>Profile</h2>
          <div className="split even" style={{ marginTop: 12 }}>
            <div className="field">
              <label>Name</label>
              <input value={client.name} onChange={(event) => setClient({ ...client, name: event.target.value })} />
            </div>
            <div className="field">
              <label>Industry</label>
              <input value={client.industry} onChange={(event) => setClient({ ...client, industry: event.target.value })} />
            </div>
            <div className="field">
              <label>City</label>
              <input value={client.city} onChange={(event) => setClient({ ...client, city: event.target.value })} />
            </div>
            <div className="field">
              <label>Contact</label>
              <input value={client.contactName} onChange={(event) => setClient({ ...client, contactName: event.target.value })} />
            </div>
          </div>
          <label className="row">
            <input
              type="checkbox"
              checked={client.retainer}
              onChange={(event) => setClient({ ...client, retainer: event.target.checked })}
            />
            Monthly retainer
          </label>
          <button className="btn" style={{ marginTop: 12 }} onClick={saveProfile}>
            Save profile
          </button>
        </div>
      ) : null}

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Carrier contracts</h2>
        <div className="row" style={{ margin: "12px 0" }}>
          {Object.keys(contracts).map((carrier) => (
            <button key={carrier} className="btn secondary" onClick={() => setDraft(contracts[carrier])}>
              {carrier}
            </button>
          ))}
          <button className="btn secondary" onClick={() => setDraft(emptyContract())}>
            New carrier
          </button>
        </div>
        <div className="split even">
          <div className="field">
            <label>Carrier</label>
            <input value={draft.carrier} onChange={(event) => setDraft({ ...draft, carrier: event.target.value })} />
          </div>
          <div className="field">
            <label>Mode</label>
            <select value={draft.mode} onChange={(event) => setDraft({ ...draft, mode: event.target.value as Contract["mode"] })}>
              <option value="parcel">Parcel</option>
              <option value="ltl">LTL</option>
            </select>
          </div>
          <div className="field">
            <label>DIM divisor</label>
            <input
              type="number"
              value={draft.dimDivisor ?? ""}
              onChange={(event) => setDraft({ ...draft, dimDivisor: event.target.value ? Number(event.target.value) : null })}
            />
          </div>
          <div className="field">
            <label>Fuel basis</label>
            <select
              value={draft.fuelBasis}
              onChange={(event) => setDraft({ ...draft, fuelBasis: event.target.value as Contract["fuelBasis"] })}
            >
              <option value="percent">Contracted percent</option>
              <option value="cap">Cap</option>
            </select>
          </div>
          <div className="field">
            <label>Contracted fuel %</label>
            <input
              type="number"
              value={draft.contractedFuelPct ?? ""}
              onChange={(event) =>
                setDraft({ ...draft, contractedFuelPct: event.target.value ? Number(event.target.value) : null })
              }
            />
          </div>
          <div className="field">
            <label>Fuel cap %</label>
            <input
              type="number"
              value={draft.fuelCapPct ?? ""}
              onChange={(event) => setDraft({ ...draft, fuelCapPct: event.target.value ? Number(event.target.value) : null })}
            />
          </div>
          <div className="field">
            <label>LTL FAK class</label>
            <input
              type="number"
              value={draft.fakClass ?? ""}
              onChange={(event) => setDraft({ ...draft, fakClass: event.target.value ? Number(event.target.value) : null })}
            />
          </div>
        </div>
        <h3>Service discounts</h3>
        {draft.services.map((service, index) => (
          <div className="row" key={index} style={{ marginBottom: 8 }}>
            <input
              value={service.service}
              onChange={(event) => {
                const services = [...draft.services];
                services[index] = { ...service, service: event.target.value };
                setDraft({ ...draft, services });
              }}
            />
            <input
              type="number"
              value={service.discountPct}
              onChange={(event) => {
                const services = [...draft.services];
                services[index] = { ...service, discountPct: Number(event.target.value) };
                setDraft({ ...draft, services });
              }}
            />
          </div>
        ))}
        <button
          className="btn secondary"
          onClick={() => setDraft({ ...draft, services: [...draft.services, { service: "", discountPct: 0, minimumCharge: null }] })}
        >
          Add service
        </button>
        <h3 style={{ marginTop: 16 }}>Accessorial schedule</h3>
        {draft.accessorials.map((item, index) => (
          <div className="row" key={index} style={{ marginBottom: 8 }}>
            <input
              value={item.label}
              onChange={(event) => {
                const accessorials = [...draft.accessorials];
                accessorials[index] = { ...item, label: event.target.value };
                setDraft({ ...draft, accessorials });
              }}
            />
            <input
              value={item.code}
              onChange={(event) => {
                const accessorials = [...draft.accessorials];
                accessorials[index] = { ...item, code: event.target.value };
                setDraft({ ...draft, accessorials });
              }}
            />
            <input
              type="number"
              value={item.contractedPrice ?? ""}
              onChange={(event) => {
                const accessorials = [...draft.accessorials];
                accessorials[index] = { ...item, contractedPrice: event.target.value ? Number(event.target.value) : null };
                setDraft({ ...draft, accessorials });
              }}
            />
            <label className="row">
              <input
                type="checkbox"
                checked={item.allowed}
                onChange={(event) => {
                  const accessorials = [...draft.accessorials];
                  accessorials[index] = { ...item, allowed: event.target.checked };
                  setDraft({ ...draft, accessorials });
                }}
              />
              Allowed
            </label>
          </div>
        ))}
        <button
          className="btn secondary"
          onClick={() =>
            setDraft({
              ...draft,
              accessorials: [...draft.accessorials, { code: "", label: "", contractedPrice: null, allowed: true }],
            })
          }
        >
          Add accessorial
        </button>
        <div style={{ marginTop: 12 }}>
          <button className="btn" onClick={saveDraft}>
            Save contract
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h2>User-entered benchmarks</h2>
        <p className="muted">Target rates you enter for a lane, zone, or weight band. The audit labels these as benchmarks, not carrier list rates.</p>
        {benchmarks.map((row, index) => (
          <div className="row" key={row.id || index} style={{ marginBottom: 8 }}>
            <input
              placeholder="Carrier"
              value={row.carrier}
              onChange={(event) => {
                const next = [...benchmarks];
                next[index] = { ...row, carrier: event.target.value };
                setBenchmarks(next);
              }}
            />
            <input
              placeholder="Service"
              value={row.service}
              onChange={(event) => {
                const next = [...benchmarks];
                next[index] = { ...row, service: event.target.value };
                setBenchmarks(next);
              }}
            />
            <input
              placeholder="Target $"
              type="number"
              value={row.targetRate}
              onChange={(event) => {
                const next = [...benchmarks];
                next[index] = { ...row, targetRate: Number(event.target.value) };
                setBenchmarks(next);
              }}
            />
            <input
              placeholder="Label"
              value={row.label}
              onChange={(event) => {
                const next = [...benchmarks];
                next[index] = { ...row, label: event.target.value };
                setBenchmarks(next);
              }}
            />
          </div>
        ))}
        <div className="row">
          <button
            className="btn secondary"
            onClick={() =>
              setBenchmarks([
                ...benchmarks,
                {
                  id: "",
                  carrier: "",
                  service: "",
                  zone: "",
                  originPrefix: "",
                  destPrefix: "",
                  weightMin: 0,
                  weightMax: 99999,
                  targetRate: 0,
                  label: "",
                },
              ])
            }
          >
            Add benchmark
          </button>
          <button className="btn" onClick={saveBenchmarks}>
            Save benchmarks
          </button>
        </div>
      </div>

      {thresholds ? (
        <div className="card">
          <h2>Audit thresholds</h2>
          <div className="split even" style={{ marginTop: 12 }}>
            {(
              [
                ["dimToleranceLbs", "DIM tolerance (lb)"],
                ["fuelTolerancePct", "Fuel tolerance (points)"],
                ["discountTolerancePct", "Discount tolerance (points)"],
                ["discountToleranceDollars", "Discount tolerance ($)"],
                ["benchmarkOverPct", "Over-benchmark %"],
                ["nearListDiscountPct", "Near-list discount %"],
              ] as const
            ).map(([key, label]) => (
              <div className="field" key={key}>
                <label>{label}</label>
                <input
                  type="number"
                  value={thresholds[key]}
                  onChange={(event) => setThresholds({ ...thresholds, [key]: Number(event.target.value) })}
                />
              </div>
            ))}
          </div>
          <button className="btn" onClick={saveThresholds}>
            Save thresholds
          </button>
        </div>
      ) : null}
    </AppShell>
  );
}
