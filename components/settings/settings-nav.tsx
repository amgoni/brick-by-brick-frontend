"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const SECTIONS = [
  { href: "/settings", label: "Company profile" },
  { href: "/settings/finance", label: "Finance & tax" },
  { href: "/settings/approvals", label: "Approval rules" },
  { href: "/settings/notifications", label: "Notifications" },
  { href: "/settings/security", label: "Security" },
  { href: "/settings/integrations", label: "Integrations" },
] as const;

/** Each section is a page. On a phone, one scrolling row. */
export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Settings sections"
      className="flex min-w-0 gap-0.5 rounded-xl border border-line bg-surface p-1.5 max-md:scrollbar-none max-md:basis-full max-md:overflow-x-auto md:max-w-64 md:flex-[1_1_13rem] md:flex-col"
    >
      {SECTIONS.map((section) => {
        const active = pathname === section.href;
        return (
          <Link
            key={section.href}
            href={section.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-lg px-3 py-2 text-md transition-colors hover:bg-hover max-md:whitespace-nowrap",
              active && "bg-hover font-medium",
            )}
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
