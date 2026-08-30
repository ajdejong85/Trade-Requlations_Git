"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function CloseException({ id }: { id: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function close(status: "closed" | "waived") {
    const res = await fetch(`/api/exceptions/${id}/close`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason, status }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || "Close failed.");
    else router.refresh();
  }

  return (
    <div className="card">
      <h3>Close / waive</h3>
      <p className="muted">A reason is required. This writes an audit event.</p>
      <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Resolution reason" />
      <div className="page-actions" style={{ marginTop: 8 }}>
        <button className="btn" type="button" onClick={() => void close("closed")}>
          Close
        </button>
        <button className="btn btn-ghost" type="button" onClick={() => void close("waived")}>
          Waive
        </button>
      </div>
      {error ? <div className="notice">{error}</div> : null}
    </div>
  );
}
