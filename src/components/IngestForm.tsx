"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS } from "@/lib/constants";

type Broker = { id: string; name: string };

export function IngestForm({ brokers }: { brokers: Broker[] }) {
  const router = useRouter();
  const [type, setType] = useState("");
  const [brokerId, setBrokerId] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  async function handleFiles(files: FileList | File[]) {
    setBusy(true);
    setError(null);
    const fd = new FormData();
    for (const f of Array.from(files)) fd.append("files", f);
    if (type) fd.append("type", type);
    if (brokerId) fd.append("brokerId", brokerId);
    const res = await fetch("/api/ingest/upload", { method: "POST", body: fd });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(json.error || "Upload failed.");
      return;
    }
    const first = json.results?.[0];
    if (first?.documentId) router.push(`/ingest/${first.documentId}`);
    else router.refresh();
  }

  async function handleUrl(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/ingest/url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, type: type || null, brokerId: brokerId || null }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(json.error || "URL fetch failed.");
      return;
    }
    const first = json.results?.[0];
    if (first?.documentId) router.push(`/ingest/${first.documentId}`);
  }

  return (
    <div className="stack">
      <div className="grid-2">
        <div className="field">
          <label>Classification (override)</label>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Auto-detect from name / type</option>
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {DOCUMENT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Broker (for column-map reuse)</label>
          <select value={brokerId} onChange={(e) => setBrokerId(e.target.value)}>
            <option value="">None</option>
            {brokers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div
        className="dropzone"
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files.length) void handleFiles(e.dataTransfer.files);
        }}
        style={drag ? { background: "#e8f1ff" } : undefined}
      >
        <p>Drop XLS, XLSX, CSV, PDF, or DOCX here</p>
        <p className="muted">or pick files</p>
        <input
          type="file"
          multiple
          onChange={(e) => e.target.files && void handleFiles(e.target.files)}
        />
      </div>
      <form onSubmit={handleUrl} className="card">
        <div className="field">
          <label>Fetch from URL</label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
          />
        </div>
        <button className="btn" disabled={busy || !url.trim()} type="submit">
          Fetch URL
        </button>
      </form>
      {busy ? <p className="muted">Working…</p> : null}
      {error ? <div className="notice">{error}</div> : null}
    </div>
  );
}
