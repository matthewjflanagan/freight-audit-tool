"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AppShell({
  children,
  clientId,
  clientName,
}: {
  children: React.ReactNode;
  clientId?: string;
  clientName?: string;
}) {
  const pathname = usePathname();
  const links = clientId
    ? [
        { href: `/clients/${clientId}`, label: "Dashboard" },
        { href: `/clients/${clientId}/import`, label: "Import" },
        { href: `/clients/${clientId}/findings`, label: "Findings" },
        { href: `/clients/${clientId}/report`, label: "Report" },
        { href: `/clients/${clientId}/setup`, label: "Contract & setup" },
      ]
    : [
        { href: "/", label: "Clients" },
        { href: "/clients/new", label: "Add client" },
      ];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div>
          <div className="brand-kicker">Matt Flanagan, CPSM</div>
          <div className="brand-title">Freight Audit</div>
        </div>
        <nav className="nav">
          <Link href="/" className={pathname === "/" ? "active" : ""}>
            All clients
          </Link>
          {clientId ? <div className="muted" style={{ color: "#b7c0cb", padding: "8px 12px 0" }}>{clientName}</div> : null}
          {links.map((link) => (
            <Link key={link.href} href={link.href} className={pathname === link.href ? "active" : ""}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-foot">
          Private workspace. Sample clients are fictional and labeled. Contract terms and user-entered benchmarks drive every finding.
        </div>
      </aside>
      <div>
        <nav className="mobile-nav">
          <Link href="/">Clients</Link>
          {links.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
        <main className="main">{children}</main>
      </div>
    </div>
  );
}
