"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReportInfo, ReportKey } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * The reports, as pages. Their names are fixed, so the list is here (and in
 * the prerendered HTML) rather than fetched; GET /reports adds only whether
 * each is emailed.
 */
export const REPORTS: (Pick<ReportInfo, "key" | "name" | "description" | "group"> & {
  href: string;
})[] = [
  {
    key: "budget-vs-actual",
    name: "Budget vs actual",
    description: "Spend against progress",
    group: "Projects",
    href: "/reports",
  },
  {
    key: "receivables-aging",
    name: "Receivables aging",
    description: "What clients owe, by age",
    group: "Finance",
    href: "/reports/receivables",
  },
  {
    key: "stock-valuation",
    name: "Stock valuation",
    description: "Value held at each store",
    group: "Operations",
    href: "/reports/stock",
  },
  {
    key: "labour-cost",
    name: "Labour cost by site",
    description: "Regular and overtime",
    group: "Operations",
    href: "/reports/labour",
  },
  {
    key: "sales",
    name: "Sales by development",
    description: "Units and value sold",
    group: "Sales",
    href: "/reports/sales",
  },
];

export const reportByKey = (key: ReportKey) => REPORTS.find((report) => report.key === key)!;

const GROUPS = ["Projects", "Finance", "Operations", "Sales"] as const;

export function ReportNav() {
  const pathname = usePathname();
  return (
    // On a phone, one scrolling row of names, so the report itself isn't pushed off screen.
    <nav
      aria-label="Reports"
      className="flex min-w-0 gap-1 rounded-xl border border-line bg-surface p-1.5 max-md:scrollbar-none max-md:basis-full max-md:overflow-x-auto md:max-w-72 md:flex-[1_1_15rem] md:flex-col print:hidden"
    >
      {GROUPS.map((group) => (
        <div key={group} className="flex gap-0.5 md:flex-col">
          <div className="px-3 pt-2.5 pb-1 text-2xs font-medium tracking-wide text-ink-3 uppercase max-md:hidden">
            {group}
          </div>
          {REPORTS.filter((report) => report.group === group).map((report) => {
            const active = pathname === report.href;
            return (
              <Link
                key={report.key}
                href={report.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 flex-col rounded-lg px-3 py-2 transition-colors hover:bg-hover max-md:whitespace-nowrap",
                  active && "bg-hover",
                )}
              >
                <span className={cn("text-md font-medium", active && "text-ink")}>
                  {report.name}
                </span>
                <span className="text-sm text-ink-3 max-md:hidden">{report.description}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
