"use client";

import { CalendarCheck, ClipboardPen, LayoutGrid, Stamp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useSyncExternalStore } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Count } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { useApprovalQueue } from "@/lib/queries/field";

/*
 * The field app's frame: a phone-width column with its own header on each
 * page and a tab bar along the bottom, for people on site. On a desktop it
 * sits in the middle of the screen at the same width.
 */

const TABS = [
  { href: "/field", label: "Today", icon: CalendarCheck },
  { href: "/field/report", label: "Report", icon: ClipboardPen },
  { href: "/field/approvals", label: "Approvals", icon: Stamp },
  { href: "/", label: "All modules", icon: LayoutGrid },
] as const;

export function FieldTabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Field app"
      className="sticky bottom-0 z-20 grid grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-15 flex-col items-center justify-center gap-1 text-2xs font-medium text-ink-3",
              active && "text-ink",
            )}
          >
            <span className="relative">
              <Icon aria-hidden="true" className="size-5" />
              {href === "/field/approvals" && (
                <QueryBoundary fallback={null} errorFallback={() => null}>
                  <Waiting />
                </QueryBoundary>
              )}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function Waiting() {
  const { data } = useApprovalQueue();
  if (data.items.length === 0) return null;
  return (
    <span className="absolute -top-1.5 left-3.5">
      <Count value={data.items.length} />
      <span className="sr-only"> waiting</span>
    </span>
  );
}

/** A page's bar along the top: what it is, and what you can do from it. */
export function FieldHeader({ children }: { children: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-line bg-surface px-3">
      {children}
    </header>
  );
}

/*
 * The site you're working at, remembered on this phone. The server answers
 * for the first site under way when there's none (or it's gone), so a stale
 * value can't break anything.
 */
const SITE_KEY = "bbb-field-site";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
/** For a browser that won't store anything: remembered for this visit instead. */
let memory: string | null = null;
const read = () => {
  try {
    return window.localStorage.getItem(SITE_KEY) ?? memory;
  } catch {
    return memory;
  }
};

export function useFieldSite(): [string | null, (id: string) => void] {
  const site = useSyncExternalStore(subscribe, read, () => null);
  const setSite = useCallback((id: string) => {
    memory = id;
    try {
      window.localStorage.setItem(SITE_KEY, id);
    } catch {
      // Not remembered, then: this visit only.
    }
    for (const listener of listeners) listener();
  }, []);
  return [site, setSite];
}
