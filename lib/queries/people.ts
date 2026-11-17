import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { listPeople } from "@/lib/api/people";

export const peopleQueries = {
  all: () => ["people"] as const,
  list: () =>
    queryOptions({
      queryKey: [...peopleQueries.all(), "list"],
      queryFn: ({ signal }) => listPeople({ signal }),
      staleTime: 5 * 60_000,
    }),
};

export const usePeople = () => useSuspenseQuery(peopleQueries.list());
