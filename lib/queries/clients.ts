import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  bookViewing,
  createClient,
  createLead,
  getClient,
  importClients,
  listClients,
  listLeads,
  logActivity,
  reserveForLead,
  sendOffer,
} from "@/lib/api/clients";
import type { ActivityInput, Lead } from "@/lib/api/types";
import { dashboardQueries } from "@/lib/queries/dashboard";
import { propertyQueries } from "@/lib/queries/properties";

export const clientQueries = {
  all: () => ["clients"] as const,
  list: () =>
    queryOptions({
      queryKey: [...clientQueries.all(), "list"],
      queryFn: ({ signal }) => listClients({ signal }),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: [...clientQueries.all(), "detail", id],
      queryFn: ({ signal }) => getClient(id, { signal }),
    }),
  leads: () =>
    queryOptions({
      queryKey: [...clientQueries.all(), "leads"],
      queryFn: ({ signal }) => listLeads({ signal }),
    }),
};

export const useClients = () => useSuspenseQuery(clientQueries.list());
export const useClient = (id: string) => useSuspenseQuery(clientQueries.detail(id));
export const useLeads = () => useSuspenseQuery(clientQueries.leads());

/** Lets the add-client drawer ask whether one is being added right now. */
export const CREATE_CLIENT = ["clients", "create"] as const;

export function useCreateClient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: CREATE_CLIENT,
    mutationFn: createClient,
    onSuccess: (client) =>
      queryClient.setQueryData(clientQueries.detail(client.id).queryKey, client),
    onSettled: () => queryClient.invalidateQueries({ queryKey: clientQueries.list().queryKey }),
  });
}

export function useImportClients() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importClients,
    onSettled: () => queryClient.invalidateQueries({ queryKey: clientQueries.list().queryKey }),
  });
}

export function useLogActivity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ActivityInput }) => logActivity(id, input),
    onSuccess: (client) =>
      queryClient.setQueryData(clientQueries.detail(client.id).queryKey, client),
    onSettled: () => queryClient.invalidateQueries({ queryKey: clientQueries.list().queryKey }),
  });
}

export function useCreateLead() {
  const queryClient = useQueryClient();
  const listKey = clientQueries.leads().queryKey;
  return useMutation({
    mutationFn: createLead,
    onSuccess: (lead) =>
      queryClient.setQueryData<Lead[]>(listKey, (list) => list && [lead, ...list]),
    onSettled: () => queryClient.invalidateQueries({ queryKey: listKey }),
  });
}

type LeadStep =
  | { step: "viewing"; id: string; at: string }
  | { step: "offer"; id: string }
  | { step: "reserve"; id: string; unitId: string; fee: number };

/**
 * Move a lead on: book a viewing, send an offer, reserve a unit. Reserving
 * holds the unit on the stacking plan and can add a client, so those refetch.
 */
export function useLeadStep() {
  const queryClient = useQueryClient();
  const listKey = clientQueries.leads().queryKey;
  return useMutation({
    mutationFn: (request: LeadStep) => {
      switch (request.step) {
        case "viewing":
          return bookViewing(request.id, request.at);
        case "offer":
          return sendOffer(request.id);
        default:
          return reserveForLead(request.id, { unitId: request.unitId, fee: request.fee });
      }
    },
    onSuccess: (lead) =>
      queryClient.setQueryData<Lead[]>(listKey, (list) =>
        list?.map((entry) => (entry.id === lead.id ? lead : entry)),
      ),
    onSettled: (_lead, _error, request) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: clientQueries.all() }),
        request.step === "reserve" &&
          queryClient.invalidateQueries({ queryKey: propertyQueries.all() }),
        request.step === "reserve" &&
          queryClient.invalidateQueries({ queryKey: dashboardQueries.summary().queryKey }),
      ]),
  });
}
