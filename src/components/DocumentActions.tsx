"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LINE_CANONICAL_FIELDS } from "@/lib/constants";

export function DocumentActions({
  id,
  status,
  lowConfidence,
  headers,
  mapping,
  brokers,
  brokerId,
}: {
  id: string;
  status: string;
  lowConfidence: boolean;
  headers: string[];
  mapping: Record<string, string>;
  brokers: { id: string; name: string }[];
  brokerId: string | null;
}) {
  const router = useRouter();
  const [map, setMap] = useState(mapping);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [broker, setBroker] = useState(brokerId ?? "");

  async function saveMap() {
    setError(null);
    const res = await fetch(`/api/documents/${id}/map`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mapping: map, brokerId: broker || null }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || "Map save failed.");
    else router.refresh();
  }

  async function accept() {
    setError(null);
    const res = await fetch(`/api/documents/${id}/accept`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) setError(json.error || "Accept failed.");
    else router.refresh();
  }

  async function reject() {
    setError(null);
    const res = await fetch(`/api/documents/${id}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || "Reject failed.");
    else router.refresh();
  }

  return (
    <div className="stack">
      {lowConfidence ? (
        <div className="notice">
          Low-confidence extract. This file cannot auto-post. Review, edit the mapping if needed, then
          explicitly accept or reject.
        </div>
      ) : null}
      {headers.length > 0 ? (
        <div className="card">
          <h3>Column map</h3>
          <p className="muted">Persisted per broker + file type and reused on the next ingest.</p>
          <div className="field">
            <label>Broker for this map</label>
            <select value={broker} onChange={(e) => setBroker(e.target.value)}>
              <option value="">None</option>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <table className="data">
            <thead>
              <tr>
                <th>Canonical field</th>
                <th>Source column</th>
              </tr>
            </thead>
            <tbody>
              {LINE_CANONICAL_FIELDS.map((field) => (
                <tr key={field}>
                  <td>{field}</td>
                  <td>
                    <select
                      value={map[field] ?? ""}
                      onChange={(e) => setMap({ ...map, [field]: e.target.value })}
                    >
                      <option value="">—</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 8 }}>
            <button className="btn" type="button" onClick={() => void saveMap()}>
              Save map
            </button>
          </div>
        </div>
      ) : null}
      {status === "pending" ? (
        <div className="card">
          <div className="page-actions">
            <button className="btn" type="button" onClick={() => void accept()}>
              Accept and post
            </button>
          </div>
          <div className="field" style={{ marginTop: 10 }}>
            <label>Reject reason</label>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <button className="btn btn-ghost" type="button" onClick={() => void reject()}>
            Reject
          </button>
        </div>
      ) : (
        <p className="muted">Status: {status}. Re-upload to create a new document version.</p>
      )}
      {error ? <div className="notice">{error}</div> : null}
    </div>
  );
}
