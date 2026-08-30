"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DISCLAIMER, NAV_ITEMS } from "@/lib/constants";

export function AppShell({
  children,
  openExceptions,
}: {
  children: React.ReactNode;
  openExceptions: number;
}) {
  const pathname = usePathname();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/kpis" className="brand">
          <span className="brand-mark">TC</span>
          <span>
            <strong>TradeComply</strong>
            <em>Program hub</em>
          </span>
        </Link>
        <nav>
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link key={item.href} href={item.href} className={active ? "nav-item active" : "nav-item"}>
                <span>{item.label}</span>
                {item.href === "/exceptions" && openExceptions > 0 ? (
                  <span className="badge-count">{openExceptions}</span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <p className="sidebar-note">Single-user local program OS. No live filing.</p>
      </aside>
      <div className="main">
        <div className="main-body">{children}</div>
        <footer className="app-footer">{DISCLAIMER}</footer>
      </div>
    </div>
  );
}
