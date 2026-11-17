import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  endSession,
  getSettings,
  listSessions,
  saveSettings,
  setIntegration,
  type SettingsSection,
} from "@/lib/api/settings";
import type { Settings, SettingsInput } from "@/lib/api/types";
import { accessQueries } from "@/lib/queries/access";
import { invoiceQueries } from "@/lib/queries/invoices";

export const settingsQueries = {
  all: () => ["settings"] as const,
  settings: () =>
    queryOptions({
      queryKey: [...settingsQueries.all(), "company"],
      queryFn: ({ signal }) => getSettings({ signal }),
    }),
  sessions: () =>
    queryOptions({
      queryKey: [...settingsQueries.all(), "sessions"],
      queryFn: ({ signal }) => listSessions({ signal }),
    }),
};

export const useSettings = () => useSuspenseQuery(settingsQueries.settings());
export const useSessions = () => useSuspenseQuery(settingsQueries.sessions());

/**
 * Settings answer with every section, which replaces the cache. Invoices read
 * the company and their defaults from here, and every save is audited, so
 * those refetch too.
 */
function useSettingsWrite<Variables>(mutationFn: (variables: Variables) => Promise<Settings>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (settings) =>
      queryClient.setQueryData(settingsQueries.settings().queryKey, settings),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: invoiceQueries.settings().queryKey }),
        queryClient.invalidateQueries({ queryKey: accessQueries.audit().queryKey }),
      ]),
  });
}

/** One section and what it holds, kept together so the two can't disagree. */
type SectionSave = {
  [S in SettingsSection]: { section: S; input: SettingsInput[S] };
}[SettingsSection];

export const useSaveSettings = () =>
  useSettingsWrite(({ section, input }: SectionSave) => saveSettings(section, input));

export const useSetIntegration = () =>
  useSettingsWrite(({ key, connect }: { key: string; connect: boolean }) =>
    setIntegration(key, connect),
  );

export function useEndSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: endSession,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: settingsQueries.sessions().queryKey }),
  });
}
