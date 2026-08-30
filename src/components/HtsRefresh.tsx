"use client";

import { useState } from "react";

export function HtsRefresh() {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <button
      className="btn btn-ghost"
      type="button"
      onClick={async () => {
        const res = await fetch("/api/hts/refresh", { method: "POST" });
        const json = await res.json();
        setMsg(
          json.liveFetch === "ok"
            ? `USITC reachable. Snapshot rows verified: ${json.snapshotRows}.`
            : `Live USITC failed (${json.liveError}). Using bundled snapshot (${json.snapshotRows} rows).`,
        );
      }}
    >
      Refresh from USITC (optional)
      {msg ? <span className="muted"> — {msg}</span> : null}
    </button>
  );
}
