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
        <Link href="/overview" className="brand">
          <span className="brand-mark" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M10.2 1.2 4.4 10.1h4.1L7.6 16.8l6.6-9.4H10.2L10.2 1.2Z" fill="white" />
            </svg>
          </span>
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
        <div className="orb orb-a" aria-hidden />
        <div className="orb orb-b" aria-hidden />
        <div className="main-body">{children}</div>
        <footer className="app-footer">{DISCLAIMER}</footer>
      </div>
    </div>
  );
}
