"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { AppShell } from "@/components/AppShell";

export default function NewClientPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/clients", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        industry: form.get("industry"),
        city: form.get("city"),
        contactName: form.get("contactName"),
        contactEmail: form.get("contactEmail"),
        notes: form.get("notes"),
        retainer: form.get("retainer") === "on",
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not create client.");
      return;
    }
    router.push(`/clients/${data.client.id}/setup`);
  }

  return (
    <AppShell>
      <h1>Add client</h1>
      <p className="lede">Create the shipper profile first, then enter carrier contract terms before the first audit.</p>
      <form className="card" style={{ maxWidth: 560, marginTop: 18 }} onSubmit={onSubmit}>
        <div className="field">
          <label>Client name</label>
          <input name="name" required />
        </div>
        <div className="field">
          <label>Industry</label>
          <input name="industry" placeholder="Manufacturer, distributor, e-commerce" />
        </div>
        <div className="field">
          <label>City</label>
          <input name="city" defaultValue="Charlotte, NC" />
        </div>
        <div className="field">
          <label>Contact name</label>
          <input name="contactName" />
        </div>
        <div className="field">
          <label>Contact email</label>
          <input name="contactEmail" type="email" />
        </div>
        <div className="field">
          <label>Notes</label>
          <textarea name="notes" rows={3} />
        </div>
        <label className="row" style={{ marginBottom: 14 }}>
          <input name="retainer" type="checkbox" /> Monthly audit retainer
        </label>
        {error ? <p className="error">{error}</p> : null}
        <button className="btn" type="submit">
          Save client
        </button>
      </form>
    </AppShell>
  );
}
