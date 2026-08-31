"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LinkSku({ lineId, skus }: { lineId: string; skus: string[] }) {
  const router = useRouter();
  const [sku, setSku] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!sku) return;
        await fetch(`/api/lines/${lineId}/sku`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sku, keepLineHts: true }),
        });
        router.refresh();
      }}
      style={{ marginTop: 4 }}
    >
      <select
        value={sku}
        onChange={(e) => {
          setSku(e.target.value);
          e.currentTarget.form?.requestSubmit();
        }}
      >
        <option value="">Link SKU…</option>
        {skus.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </form>
  );
}
