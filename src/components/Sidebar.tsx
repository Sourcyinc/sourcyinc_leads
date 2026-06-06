"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  {
    href: "/overview",
    label: "Overview",
    icon: <path d="M3 3v18h18M7 14l4-4 4 4 5-5" />,
  },
  {
    href: "/dashboard",
    label: "Leads",
    icon: <path d="M3 5h18M3 12h18M3 19h18" />,
  },
  {
    href: "/audiences",
    label: "Audiences",
    icon: (
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    ),
  },
  {
    href: "/agents",
    label: "Call Agents",
    icon: (
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
    ),
  },
  {
    href: "/billing",
    label: "Billing",
    icon: (
      <path d="M1 4h22v16H1zM1 10h22" />
    ),
  },
];

const TEAM_ITEM = {
  href: "/team",
  label: "Team",
  icon: (
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
  ),
};
const ADMIN_ITEM = {
  href: "/admin",
  label: "Admin",
  icon: (
    <path d="M12 1l9 4v6c0 5-3.8 9.7-9 11-5.2-1.3-9-6-9-11V5l9-4z" />
  ),
};
const DATA_SOURCES_ITEM = {
  href: "/data-sources",
  label: "Data Sources",
  icon: (
    <path d="M12 2C7 2 3 4 3 7v10c0 3 4 5 9 5s9-2 9-5V7c0-3-4-5-9-5zM3 12c0 3 4 5 9 5s9-2 9-5" />
  ),
};

export default function Sidebar({ role }: { role?: string }) {
  const pathname = usePathname();

  const items = [
    ...NAV,
    ...(role === "admin" || role === "superadmin" ? [TEAM_ITEM] : []),
    ...(role === "superadmin" ? [DATA_SOURCES_ITEM, ADMIN_ITEM] : []),
  ];

  return (
    <aside className="w-56 shrink-0 border-r border-slate-200 bg-white hidden md:block">
      <nav className="p-3 space-y-1">
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-brand-50 text-brand-700"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {item.icon}
              </svg>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
