import Link from "next/link";
import { FormulaTip, Insufficient, Tag } from "@/components/Ui";
import { dt, money, pct } from "@/lib/format";
import type { OverviewData, OverviewMetric } from "@/lib/overview";

function label(key: string) {
  return key.replace(/_/g, " ");
}

function ratioText(m: OverviewMetric) {
  if (m.insufficient || m.value == null) return null;
  return pct(m.value);
}

function HealthRing({ score, insufficient }: { score: number | null; insufficient: boolean }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const ready = !insufficient && score != null;
  const frac = ready ? Math.max(0, Math.min(100, score)) / 100 : 0;
  return (
    <div className="health-ring-wrap">
      <svg viewBox="0 0 180 180" className="health-ring" aria-hidden>
        <defs>
          <linearGradient id="healthGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff6b73" />
            <stop offset="55%" stopColor="#e30613" />
            <stop offset="100%" stopColor="#b1040e" />
          </linearGradient>
        </defs>
        <circle cx="90" cy="90" r={r} fill="none" stroke="rgba(22,22,22,0.08)" strokeWidth="14" />
        {ready ? (
          <circle
            cx="90"
            cy="90"
            r={r}
            fill="none"
            stroke="url(#healthGrad)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - frac)}
            transform="rotate(-90 90 90)"
          />
        ) : null}
      </svg>
      <div className="health-ring-score">
        {ready ? (
          <>
            <strong>{score.toFixed(0)}</strong>
            <span>Program health</span>
          </>
        ) : (
          <>
            <strong className="health-na">—</strong>
            <span>Insufficient data</span>
          </>
        )}
      </div>
    </div>
  );
}

function BarTrack({
  value,
  max,
  tone = "red",
}: {
  value: number;
  max: number;
  tone?: "red" | "ink" | "ok";
}) {
  const w = max > 0 ? Math.max(4, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="comp-bar">
      <i className={`comp-bar-fill tone-${tone}`} style={{ width: `${w}%` }} />
    </div>
  );
}

function MetricOrDash({ metric, asMoney }: { metric: OverviewMetric; asMoney?: boolean }) {
  if (metric.insufficient || metric.value == null) return <Insufficient />;
  return <div className="metric-value">{asMoney ? money(metric.value) : ratioText(metric)}</div>;
}

const FLOW = [
  { href: "/ingest", label: "Ingest files" },
  { href: "/entries", label: "Entries" },
  { href: "/duty", label: "Duty & HTS" },
  { href: "/exceptions", label: "Exceptions" },
  { href: "/kpis?dept=board", label: "KPI board" },
] as const;

export function OverviewBoard({ data }: { data: OverviewData }) {
  const maxType = Math.max(1, ...data.exceptionsByType.map((x) => x.count));
  const dutyMax = Math.max(data.duty.paid.value ?? 0, data.duty.estimated.value ?? 0, data.duty.exposure.value ?? 0, 1);
  const originMax = Math.max(1, ...data.duty.byOrigin.map((x) => x.value));

  return (
    <div className="overview">
      <p className="overview-lede">
        {data.companyName ? (
          <>
            <strong>{data.companyName}</strong>
            {data.iorNumber ? <> · IOR {data.iorNumber}</> : null}
            {" · "}
          </>
        ) : null}
        Last {data.periodDays} days from retained records. Click any tile to open the source data. Missing
        denominators stay <em>insufficient</em> — never a fake 0% or 100%.
      </p>

      <nav className="flow-rail" aria-label="How to read the program">
        {FLOW.map((step, i) => (
          <Link key={step.href} href={step.href} className="flow-step">
            <span className="flow-n">{i + 1}</span>
            {step.label}
          </Link>
        ))}
      </nav>

      <div className="card pulse">
        <Link href="/kpis?dept=board" className="pulse-score click-inner">
          <HealthRing score={data.health.score} insufficient={data.health.insufficient} />
          <p className="muted pulse-hint">
            Weighted from classification, valuation, origin, screening, policy, hygiene, and recordkeeping.
            <FormulaTip formula={data.health.formula} /> Open the board for the exact mix.
          </p>
          <span className="tile-go">Open KPI board →</span>
        </Link>
        <div className="pulse-side">
          <div className="attn-grid">
            <Link href="/exceptions?status=open" className="card click-tile attn">
              <div className="metric-label">Open exceptions</div>
              <div className="attn-num">{data.attention.openExceptions}</div>
              <span className="tile-go">Queue →</span>
            </Link>
            <Link href="/exceptions?status=open&sla=overdue" className="card click-tile attn">
              <div className="metric-label">Overdue</div>
              <div className={`attn-num ${data.attention.overdue > 0 ? "overdue" : ""}`}>
                {data.attention.overdue}
              </div>
              <span className="tile-go">Past due →</span>
            </Link>
            <Link href="/exceptions?status=open&severity=attention" className="card click-tile attn">
              <div className="metric-label">High / critical</div>
              <div className={`attn-num ${data.attention.highOrCritical > 0 ? "overdue" : ""}`}>
                {data.attention.highOrCritical}
              </div>
              <span className="tile-go">Severity →</span>
            </Link>
            <Link href="/regulations" className="card click-tile attn">
              <div className="metric-label">Upcoming regs</div>
              <div className="attn-num">{data.attention.upcomingRegs}</div>
              <span className="tile-go">Radar →</span>
            </Link>
          </div>
          {data.health.components.length > 0 ? (
            <div className="comp-list">
              {data.health.components.map((c) => (
                <Link key={c.key} href={c.href} className="comp-row">
                  <span>
                    {label(c.key)}
                    <em>{c.weight}%</em>
                  </span>
                  {c.insufficient || c.value == null ? (
                    <Tag tone="warn">dropped</Tag>
                  ) : (
                    <strong>{c.value.toFixed(0)}</strong>
                  )}
                  <BarTrack value={c.insufficient || c.value == null ? 0 : c.value} max={100} />
                </Link>
              ))}
            </div>
          ) : (
            <Insufficient label="Health components need a KPI refresh after ingest." />
          )}
        </div>
      </div>

      <h2 className="overview-h">Click into a control area</h2>
      <div className="story-grid">
        <Link href="/duty" className="card click-tile story-tile">
          <div className="story-kicker">Finance</div>
          <h3>Duty paid vs book</h3>
          <MetricOrDash metric={data.duty.paid} asMoney />
          <div className="mini-stack">
            <div>
              <span>Paid (file)</span>
              {data.duty.paid.insufficient || data.duty.paid.value == null ? (
                <em>insufficient</em>
              ) : (
                <em>{money(data.duty.paid.value)}</em>
              )}
              <BarTrack value={data.duty.paid.value ?? 0} max={dutyMax} />
            </div>
            <div>
              <span>Estimated (book)</span>
              {data.duty.estimated.insufficient || data.duty.estimated.value == null ? (
                <em>insufficient</em>
              ) : (
                <em>{money(data.duty.estimated.value)}</em>
              )}
              <BarTrack value={data.duty.estimated.value ?? 0} max={dutyMax} tone="ink" />
            </div>
            <div>
              <span>Residual exposure</span>
              {data.duty.exposure.insufficient || data.duty.exposure.value == null ? (
                <em>insufficient</em>
              ) : (
                <em>{money(data.duty.exposure.value)}</em>
              )}
              <BarTrack value={data.duty.exposure.value ?? 0} max={dutyMax} />
            </div>
          </div>
          <span className="tile-go">Duty engine →</span>
        </Link>

        <Link href="/hts" className="card click-tile story-tile">
          <div className="story-kicker">Classification</div>
          <h3>HTS fail rate</h3>
          <MetricOrDash metric={data.coverage.htsFail} />
          <p className="metric-source">
            {data.coverage.htsFail.numerator != null && data.coverage.htsFail.denominator != null
              ? `${data.coverage.htsFail.numerator} invalid/replaced / ${data.coverage.htsFail.denominator} lines`
              : data.coverage.htsFail.source}
            <FormulaTip formula={data.coverage.htsFail.formula} />
          </p>
          <span className="tile-go">HTS book →</span>
        </Link>

        <Link href="/origin" className="card click-tile story-tile">
          <div className="story-kicker">Origin &amp; FTA</div>
          <h3>Evidence coverage</h3>
          <MetricOrDash metric={data.coverage.origin} />
          <BarTrack
            value={
              data.coverage.origin.insufficient || data.coverage.origin.value == null
                ? 0
                : data.coverage.origin.value * 100
            }
            max={100}
            tone="ok"
          />
          <p className="metric-source">
            SPI claims need a declaration or COO. Missing origin always fails.
            <FormulaTip formula={data.coverage.origin.formula} />
          </p>
          <span className="tile-go">Origin checks →</span>
        </Link>

        <Link href="/screening" className="card click-tile story-tile">
          <div className="story-kicker">Legal · screening</div>
          <h3>Restricted-party coverage</h3>
          <MetricOrDash metric={data.coverage.screening} />
          <BarTrack
            value={
              data.coverage.screening.insufficient || data.coverage.screening.value == null
                ? 0
                : data.coverage.screening.value * 100
            }
            max={100}
            tone="ok"
          />
          <p className="metric-source">
            Ingested results only — no live list calls. IOR + supplier within 30 days of entry.
            <FormulaTip formula={data.coverage.screening.formula} />
          </p>
          <span className="tile-go">Screening ingest →</span>
        </Link>

        <Link href="/policies" className="card click-tile story-tile">
          <div className="story-kicker">Legal · policy</div>
          <h3>Control alignment</h3>
          <MetricOrDash metric={data.coverage.alignment} />
          <div className="mini-stack" style={{ marginTop: 10 }}>
            <div>
              <span>Open gaps</span>
              <em>{data.coverage.openGaps}</em>
              <BarTrack value={data.coverage.openGaps} max={Math.max(data.coverage.openGaps, 4)} />
            </div>
          </div>
          <p className="metric-source">
            Must/shall clauses mapped to a local control.
            <FormulaTip formula={data.coverage.alignment.formula} />
          </p>
          <span className="tile-go">Policies &amp; plans →</span>
        </Link>

        <Link href="/regulations" className="card click-tile story-tile">
          <div className="story-kicker">Radar</div>
          <h3>Upcoming regimes</h3>
          <div className="metric-value">{data.upcomingRegs.length}</div>
          <ul className="reg-preview">
            {data.upcomingRegs.slice(0, 3).map((r) => (
              <li key={r.id}>
                <strong>{r.citation}</strong>
                <span>{dt(r.effectiveDate)}</span>
              </li>
            ))}
            {data.upcomingRegs.length === 0 ? <li className="muted">No upcoming rows in the 180-day window.</li> : null}
          </ul>
          <span className="tile-go">Regulatory radar →</span>
        </Link>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="overview-section-head">
            <h2>Exception landscape</h2>
            <p className="muted">Open items only. Click a type or severity to filter the queue.</p>
          </div>
          {data.exceptionsByType.length === 0 ? (
            <Insufficient label="No open exceptions." />
          ) : (
            <div className="exc-landscape">
              {data.exceptionsByType.map((x) => (
                <Link key={x.type} href={`/exceptions?type=${encodeURIComponent(x.type)}&status=open`} className="exc-chip">
                  <span>
                    {label(x.type)}
                    <strong>{x.count}</strong>
                  </span>
                  <BarTrack value={x.count} max={maxType} />
                </Link>
              ))}
            </div>
          )}
          {data.exceptionsBySeverity.length > 0 ? (
            <div className="sev-row">
              {data.exceptionsBySeverity.map((s) => (
                <Link
                  key={s.severity}
                  href={`/exceptions?severity=${encodeURIComponent(s.severity)}&status=open`}
                  className="sev-pill"
                >
                  {s.severity} · {s.count}
                </Link>
              ))}
            </div>
          ) : null}
        </div>

        <div className="card">
          <div className="overview-section-head">
            <h2>Needs a person</h2>
            <p className="muted">Most recently opened. Closing always requires a reason.</p>
          </div>
          {data.recentOpen.length === 0 ? (
            <Insufficient label="Queue is empty." />
          ) : (
            <ul className="need-list">
              {data.recentOpen.map((x) => (
                <li key={x.id}>
                  <Link href={`/exceptions/${x.id}`}>
                    <span>
                      <strong>{label(x.type)}</strong>
                      <em>
                        {x.owner ?? "unassigned"} · due {dt(x.dueDate)}
                      </em>
                    </span>
                    <Tag tone={x.severity === "critical" || x.severity === "high" ? "bad" : "warn"}>{x.severity}</Tag>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {data.duty.byOrigin.length > 0 || data.duty.byMonth.length > 0 ? (
        <div className="card">
          <div className="overview-section-head">
            <h2>Duty from file, by origin</h2>
            <p className="muted">Same numbers as the finance KPI breakdown. Click through for estimated vs residual.</p>
          </div>
          <div className="origin-bars">
            {data.duty.byOrigin.map((row) => (
              <Link key={row.name} href="/duty" className="origin-bar">
                <span className="origin-bar-label">{row.name}</span>
                <BarTrack value={row.value} max={originMax} tone="ink" />
                <span className="origin-bar-val">{money(row.value)}</span>
              </Link>
            ))}
          </div>
          <Link href="/duty" className="tile-go" style={{ display: "inline-block", marginTop: 10 }}>
            Full duty tables →
          </Link>
        </div>
      ) : null}

      {data.upcomingRegs.length > 0 ? (
        <div>
          <h2 className="overview-h">Regulatory timeline</h2>
          <div className="reg-rail">
            {data.upcomingRegs.map((r) => (
              <Link key={r.id} href="/regulations" className="card click-tile reg-chip">
                <Tag tone="warn">upcoming</Tag>
                <h3>{r.citation}</h3>
                <p>{r.title}</p>
                <p className="muted">Effective {dt(r.effectiveDate)} · impact {r.impactRank}</p>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="volume-grid">
        <Link href="/entries" className="card click-tile volume">
          <div className="metric-label">Entries</div>
          <div className="metric-value">{data.counts.entries}</div>
          <span className="tile-go">ACE + broker →</span>
        </Link>
        <Link href="/products" className="card click-tile volume">
          <div className="metric-label">SKU master</div>
          <div className="metric-value">{data.counts.products}</div>
          <span className="tile-go">Products →</span>
        </Link>
        <Link href="/ingest" className="card click-tile volume">
          <div className="metric-label">Source files</div>
          <div className="metric-value">{data.counts.documents}</div>
          <span className="tile-go">Ingest →</span>
        </Link>
        <Link href="/entries" className="card click-tile volume">
          <div className="metric-label">Lines</div>
          <div className="metric-value">{data.counts.lines}</div>
          <span className="tile-go">Line records →</span>
        </Link>
      </div>
    </div>
  );
}
