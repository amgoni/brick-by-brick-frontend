"use client";

import { useSearchParams } from "next/navigation";

/**
 * One query-string value as state, so it can be linked to: the selected
 * supplier in `/suppliers?supplier=sup_apex`.
 *
 * Read with `useSearchParams`; written with the native History API, which
 * Next keeps `useSearchParams` in step with, without a navigation.
 * `replaceState`, so picking things doesn't fill the back button.
 *
 * `useSearchParams` suspends while a page is prerendered, so only call this
 * inside a QueryBoundary or BrowserOnly.
 */
export function useUrlParam(name: string) {
  const searchParams = useSearchParams();
  const value = searchParams.get(name);

  /** This page's URL with the value changed (or removed, for null). */
  const hrefWith = (next: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set(name, next);
    else params.delete(name);
    const query = params.toString();
    return `${window.location.pathname}${query ? `?${query}` : ""}`;
  };

  const set = (next: string | null) => window.history.replaceState(null, "", hrefWith(next));

  return [value, set, hrefWith] as const;
}
