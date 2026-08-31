"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FormulaTip, Insufficient, Tag } from "@/components/Ui";
import { money, num, pct } from "@/lib/format";
import { HEALTH_COMPONENT_HREF, KPI_DRILLDOWN } from "@/lib/constants";

export type KpiRow = {
  department: string;
  metricKey: string;
  value: number | null;
  insufficient: boolean;
  unit: string | null;
  numerator: number | null;
  denominator: number | null;
  source: string;
  formula: string;
  breakdown: string | null;
};

const TABS = [
  { id: "legal", label: "Legal" },
  { id: "operations", label: "Operations" },
  { id: "board", label: "Board" },
  { id: "finance", label: "Finance" },
] as const;

function isTab(v: string | undefined): v is (typeof TABS)[number]["id"] {
  return TABS.some((t) => t.id === v);
}

function display(row: KpiRow): string {
  if (row.insufficient || row.value == null) return "Insufficient data";
  if (row.unit === "USD") return money(row.value);
  if (row.unit === "ratio") return pct(row.value);
  if (row.unit === "score") return `${row.value.toFixed(1)}`;
  return num(row.value, 1);
}

function Card({ row }: { row: KpiRow }) {
  const href = KPI_DRILLDOWN[row.metricKey] ?? "/overview";
  return (
    <Link href={href} className="card click-tile">
      <div className="metric-label">
        {row.metricKey.replace(/_/g, " ")}
        <FormulaTip formula={row.formula} />
      </div>
      {row.insufficient || row.value == null ? (
        <Insufficient />
      ) : (
        <div className="metric-value">{display(row)}</div>
      )}
      <div className="metric-source">
        {row.source}
        {row.numerator != null && row.denominator != null ? ` · ${row.numerator}/${row.denominator}` : ""}
      </div>
      <span className="tile-go">Open source records →</span>
    </Link>
  );
}

export function KpiDashboard({ rows, initialTab }: { rows: KpiRow[]; initialTab?: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>(isTab(initialTab) ? initialTab : "legal");
  const subset = rows.filter((r) => r.department === tab);
  const financeBreak = rows.find((r) => r.metricKey === "duty_by_hts_origin_month");
  const charts = useMemo(() => {
    if (!financeBreak?.breakdown) return null;
    try {
      const b = JSON.parse(financeBreak.breakdown) as {
        byHts?: Record<string, number>;
        byOrigin?: Record<string, number>;
        byMonth?: Record<string, number>;
      };
      return {
        hts: Object.entries(b.byHts ?? {}).map(([name, value]) => ({ name, value })),
        origin: Object.entries(b.byOrigin ?? {}).map(([name, value]) => ({ name, value })),
        month: Object.entries(b.byMonth ?? {}).map(([name, value]) => ({ name, value })),
      };
    } catch {
      return null;
    }
  }, [financeBreak]);

  const topTypes = rows.find((r) => r.metricKey === "top_exception_types");
  const typeData = useMemo(() => {
    if (!topTypes?.breakdown) return [];
    try {
      const b = JSON.parse(topTypes.breakdown) as Record<string, number>;
      return Object.entries(b).map(([name, value]) => ({ name, value }));
    } catch {
      return [];
    }
  }, [topTypes]);

  const health = rows.find((r) => r.metricKey === "program_health");
  const healthComps = useMemo(() => {
    if (!health?.breakdown) return [];
    try {
      return JSON.parse(health.breakdown) as {
        key: string;
        weight: number;
        value: number | null;
        insufficient: boolean;
      }[];
    } catch {
      return [];
    }
  }, [health]);

  return (
    <div>
      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? "tab active" : "tab"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="muted">Period = last 90 days unless noted. Hover ƒ for the exact formula. Denominator 0 → insufficient data (never a fake 0% or 100%).</p>
      <div className="grid-3" style={{ marginTop: 12 }}>
        {subset.map((row) => (
          <Card key={row.metricKey} row={row} />
        ))}
      </div>
      {tab === "operations" && typeData.length > 0 ? (
        <Link href="/exceptions?status=open" className="card click-tile">
          <h3>Top open exception types</h3>
          <div style={{ height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={typeData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={70} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" fill="#e30613" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <span className="tile-go">Open exception queue →</span>
        </Link>
      ) : null}
      {tab === "board" && healthComps.length > 0 ? (
        <div className="card">
          <h3>Program health components</h3>
          <table className="data">
            <thead>
              <tr>
                <th>Component</th>
                <th>Weight</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {healthComps.map((c) => (
                <tr key={c.key}>
                  <td>
                    <Link href={HEALTH_COMPONENT_HREF[c.key] ?? "/kpis?dept=board"}>
                      {c.key.replace(/_/g, " ")}
                    </Link>
                  </td>
                  <td>{c.weight}%</td>
                  <td>
                    {c.insufficient || c.value == null ? (
                      <Tag tone="warn">dropped (no data)</Tag>
                    ) : (
                      c.value.toFixed(1)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {tab === "finance" && charts ? (
        <div className="grid-2">
          <Link href="/duty" className="card click-tile">
            <h3>Duty by month (file)</h3>
            <div style={{ height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={charts.month}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="value" name="Duty paid" fill="#e30613" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <span className="tile-go">Duty engine →</span>
          </Link>
          <Link href="/duty" className="card click-tile">
            <h3>Duty by origin (file)</h3>
            <div style={{ height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={charts.origin}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="value" fill="#161616" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <span className="tile-go">Duty engine →</span>
          </Link>
          <Link href="/duty" className="card click-tile" style={{ gridColumn: "1 / -1" }}>
            <h3>Duty by HTS (file)</h3>
            <div style={{ height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={charts.hts}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="value" fill="#b1040e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <span className="tile-go">Duty engine →</span>
          </Link>
        </div>
      ) : null}
    </div>
  );
}
