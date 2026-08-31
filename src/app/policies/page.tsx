import { prisma } from "@/lib/prisma";
import { PageHeader, Tag } from "@/components/Ui";
import { dt } from "@/lib/format";

export default async function PoliciesPage() {
  const [policies, plans, gaps] = await Promise.all([
    prisma.policy.findMany({ include: { clauses: { include: { mappings: { include: { control: true } } } } } }),
    prisma.controlPlan.findMany({ include: { controls: true, site: true, company: true } }),
    prisma.gap.findMany({ include: { clause: true } }),
  ]);
  const requiring = policies.flatMap((p) => p.clauses.filter((c) => c.requiresControl));
  const aligned = requiring.filter((c) => c.mappings.some((m) => m.alignment === "aligned")).length;
  const score = requiring.length === 0 ? null : aligned / requiring.length;
  return (
    <>
      <PageHeader
        title="Policies & local control plans"
        subtitle="Program management, not a legal opinion. Clauses with must/shall require a mapped control. Unresolved gaps open exceptions."
      />
      <div className="grid-3">
        <div className="card">
          <div className="metric-label">Alignment score</div>
          <div className="metric-value">{score == null ? "Insufficient data" : `${(score * 100).toFixed(0)}%`}</div>
          <div className="metric-source">
            {aligned} aligned / {requiring.length} clauses requiring a control
          </div>
        </div>
        <div className="card">
          <div className="metric-label">Open gaps (≠ aligned)</div>
          <div className="metric-value">{gaps.filter((g) => g.alignment !== "aligned").length}</div>
        </div>
        <div className="card">
          <div className="metric-label">Control plans</div>
          <div className="metric-value">{plans.length}</div>
        </div>
      </div>
      {policies.map((p) => (
        <div className="card" key={p.id}>
          <h3>{p.title}</h3>
          <p className="muted">
            Owner {p.owner} · effective {dt(p.effectiveDate)}
          </p>
          <table className="data">
            <thead>
              <tr>
                <th>#</th>
                <th>Clause</th>
                <th>Requires control</th>
                <th>Mapped control</th>
                <th>Alignment</th>
              </tr>
            </thead>
            <tbody>
              {p.clauses.map((c) => (
                <tr key={c.id}>
                  <td>{c.number}</td>
                  <td>{c.text}</td>
                  <td>{c.requiresControl ? "yes" : "no"}</td>
                  <td>{c.mappings[0]?.control.title ?? "—"}</td>
                  <td>
                    {c.mappings[0] ? (
                      <Tag
                        tone={
                          c.mappings[0].alignment === "aligned"
                            ? "ok"
                            : c.mappings[0].alignment === "partial"
                              ? "warn"
                              : "bad"
                        }
                      >
                        {c.mappings[0].alignment}
                      </Tag>
                    ) : (
                      <Tag tone="bad">missing</Tag>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {plans.map((plan) => (
        <div className="card" key={plan.id}>
          <h3>{plan.title}</h3>
          <p className="muted">
            {plan.company.name} · {plan.site?.name ?? plan.country} · {plan.owner} · {dt(plan.effectiveDate)}
          </p>
          <ul>
            {plan.controls.map((c) => (
              <li key={c.id}>
                <strong>{c.title}</strong> — {c.text}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="card">
        <h3>Gaps</h3>
        <table className="data">
          <thead>
            <tr>
              <th>Title</th>
              <th>Alignment</th>
              <th>Severity</th>
              <th>Owner</th>
              <th>Due</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {gaps.map((g) => (
              <tr key={g.id}>
                <td>
                  {g.title}
                  <div className="muted">{g.detail}</div>
                </td>
                <td>
                  <Tag tone={g.alignment === "aligned" ? "ok" : g.alignment === "partial" ? "warn" : "bad"}>
                    {g.alignment}
                  </Tag>
                </td>
                <td>{g.severity}</td>
                <td>{g.owner}</td>
                <td>{dt(g.dueDate)}</td>
                <td>{g.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
