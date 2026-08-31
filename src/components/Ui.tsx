import Link from "next/link";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p className="muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function Tag({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "ok" | "warn" | "bad" | "info" | "est" | "file";
}) {
  return <span className={`tag tag-${tone}`}>{children}</span>;
}

export function SourceTag({ source }: { source?: string | null }) {
  if (source === "ACE") return <Tag tone="info">ACE</Tag>;
  if (source === "broker") return <Tag>broker</Tag>;
  if (source === "estimated" || source === "computed") return <Tag tone="est">estimated</Tag>;
  if (source === "file" || source === "entered" || source === "invoice") return <Tag tone="file">file</Tag>;
  if (source === "insufficient") return <Tag tone="warn">insufficient data</Tag>;
  return source ? <Tag>{source}</Tag> : <Tag tone="warn">insufficient data</Tag>;
}

export function Insufficient({ label = "Insufficient data" }: { label?: string }) {
  return <div className="insufficient">{label}</div>;
}

export function FormulaTip({ formula }: { formula: string }) {
  return (
    <span className="formula" title={formula} aria-label={formula}>
      ƒ
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "ghost";
}) {
  return (
    <Link href={href} className={variant === "primary" ? "btn" : "btn btn-ghost"}>
      {children}
    </Link>
  );
}
