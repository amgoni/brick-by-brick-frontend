import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createClient, getClient, importClients, listClients } from "@/lib/api/clients";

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
};

export const useClients = () => useSuspenseQuery(clientQueries.list());
export const useClient = (id: string) => useSuspenseQuery(clientQueries.detail(id));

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
