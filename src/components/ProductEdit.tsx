"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ProductEdit({
  product,
}: {
  product: {
    id: string;
    description: string;
    htsCode: string | null;
    tariffEdition: string | null;
    originCountry: string | null;
    eccn: string | null;
    preferencePrograms: string | null;
    valuationNotes: string | null;
  };
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await fetch(`/api/products/${product.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description: fd.get("description"),
        htsCode: fd.get("htsCode"),
        tariffEdition: fd.get("tariffEdition"),
        originCountry: fd.get("originCountry"),
        eccn: fd.get("eccn"),
        preferencePrograms: fd.get("preferencePrograms"),
        valuationNotes: fd.get("valuationNotes"),
        reason,
      }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || "Save failed");
    else router.refresh();
  }

  return (
    <form className="card" onSubmit={onSubmit}>
      <h3>Edit master (writes audit on HTS change)</h3>
      <div className="field">
        <label>Description</label>
        <input name="description" defaultValue={product.description} />
      </div>
      <div className="field">
        <label>HTS</label>
        <input name="htsCode" defaultValue={product.htsCode ?? ""} />
      </div>
      <div className="field">
        <label>Edition</label>
        <input name="tariffEdition" defaultValue={product.tariffEdition ?? ""} />
      </div>
      <div className="field">
        <label>Origin</label>
        <input name="originCountry" defaultValue={product.originCountry ?? ""} />
      </div>
      <div className="field">
        <label>ECCN</label>
        <input name="eccn" defaultValue={product.eccn ?? ""} />
      </div>
      <div className="field">
        <label>Preference programs</label>
        <input name="preferencePrograms" defaultValue={product.preferencePrograms ?? ""} />
      </div>
      <div className="field">
        <label>Valuation notes</label>
        <textarea name="valuationNotes" defaultValue={product.valuationNotes ?? ""} />
      </div>
      <div className="field">
        <label>Reason (required for HTS change)</label>
        <input value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <button className="btn" type="submit">
        Save
      </button>
      {error ? <div className="notice">{error}</div> : null}
    </form>
  );
}
