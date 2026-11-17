import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  changeUserRole,
  createRole,
  getPermissionCatalogue,
  inviteUser,
  listAudit,
  listRoles,
  listUsers,
  saveRole,
} from "@/lib/api/access";
import type { Role, RoleInput } from "@/lib/api/types";

export const accessQueries = {
  all: () => ["access"] as const,
  catalogue: () =>
    queryOptions({
      queryKey: [...accessQueries.all(), "catalogue"],
      queryFn: ({ signal }) => getPermissionCatalogue({ signal }),
      staleTime: Infinity,
    }),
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

export function useSaveRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: RoleInput }) => saveRole(id, input),
    onSuccess: (role) =>
      queryClient.setQueryData<Role[]>(accessQueries.roles().queryKey, (roles) =>
        roles?.map((entry) => (entry.id === role.id ? role : entry)),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: accessQueries.all() }),
  });
}

export const useCreateRole = () => useAccessWrite(createRole);
export const useInviteUser = () => useAccessWrite(inviteUser);
export const useChangeUserRole = () =>
  useAccessWrite(({ id, roleId }: { id: string; roleId: string }) => changeUserRole(id, roleId));
