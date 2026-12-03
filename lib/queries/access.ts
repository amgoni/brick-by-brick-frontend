import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { changeUserRole, inviteUser, listAudit, listRoles, listUsers } from "@/lib/api/access";

export const accessQueries = {
  all: () => ["access"] as const,
  roles: () =>
    queryOptions({
      queryKey: [...accessQueries.all(), "roles"],
      queryFn: ({ signal }) => listRoles({ signal }),
    }),
  users: () =>
    queryOptions({
      queryKey: [...accessQueries.all(), "users"],
      queryFn: ({ signal }) => listUsers({ signal }),
    }),
  audit: () =>
    queryOptions({
      queryKey: [...accessQueries.all(), "audit"],
      queryFn: ({ signal }) => listAudit({ signal }),
    }),
};

export const useRoles = () => useSuspenseQuery(accessQueries.roles());
export const useUsers = () => useSuspenseQuery(accessQueries.users());
export const useAudit = () => useSuspenseQuery(accessQueries.audit());

/** Everything here writes to the audit log, and changes counts elsewhere: refetch it all. */
function useAccessWrite<Variables, Result>(mutationFn: (variables: Variables) => Promise<Result>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: accessQueries.all() }),
  });
}

export const useInviteUser = () => useAccessWrite(inviteUser);
export const useChangeUserRole = () =>
  useAccessWrite(({ id, roleId }: { id: string; roleId: string }) => changeUserRole(id, roleId));
