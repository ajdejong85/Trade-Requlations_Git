"use client";

import { useRouter } from "next/navigation";

export function KpiRefresh() {
  const router = useRouter();
  return (
    <button
      className="btn btn-ghost"
      type="button"
      onClick={async () => {
        await fetch("/api/kpis/refresh", { method: "POST" });
        router.refresh();
      }}
    >
      Recalculate
    </button>
  );
}
