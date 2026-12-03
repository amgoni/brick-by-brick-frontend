import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { addPerson, listStaff, listWorkplaces } from "@/lib/api/staff";

import { peopleQueries } from "@/lib/queries/people";

export const staffQueries = {
  all: () => ["staff"] as const,
  directory: () =>
    queryOptions({
      queryKey: [...staffQueries.all(), "directory"],
      queryFn: ({ signal }) => listStaff({ signal }),
    }),
  workplaces: () =>
    queryOptions({
      queryKey: [...staffQueries.all(), "workplaces"],
      queryFn: ({ signal }) => listWorkplaces({ signal }),
      staleTime: 5 * 60_000,
    }),
};

export const useStaff = () => useSuspenseQuery(staffQueries.directory());

/** Lets the add-person drawer ask whether one is being added right now. */
export const ADD_PERSON = ["staff", "add-person"] as const;

/** Add someone. The pickers elsewhere (People) refetch too: they list the same people. */
export function useAddPerson() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ADD_PERSON,
    mutationFn: addPerson,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: staffQueries.directory().queryKey }),
        queryClient.invalidateQueries({ queryKey: peopleQueries.all() }),
      ]),
  });
}
