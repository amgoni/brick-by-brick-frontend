"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Download, X } from "lucide-react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { ListSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useUrlParam } from "@/hooks/use-url-param";
import { ApiError } from "@/lib/api/client";
import type { AppUser, AuditEntry } from "@/lib/api/types";
import { downloadCsv } from "@/lib/csv";
import { formatCount, formatDateTime, toISODate } from "@/lib/format";
import { accessQueries, useAudit, useChangeUserRole } from "@/lib/queries/access";

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export function UsersList() {
  return (
    <QueryBoundary
      fallback={
        <Card>
          <TableSkeleton rows={10} columns={5} />
        </Card>
      }
    >
      <Users />
    </QueryBoundary>
  );
}

/** Active, invited (not signed in yet) or locked. */
function UserStatus({ user }: { user: AppUser }) {
  if (user.status === "invited") return <Badge tone="info">Invited</Badge>;
  if (user.status === "locked") return <Badge tone="danger">Locked</Badge>;
  return user.twoStep ? (
    <Badge tone="success">2-step on</Badge>
  ) : (
    <Badge tone="warning">2-step off</Badge>
  );
}

function Users() {
  const [{ data: users }, { data: roles }] = useSuspenseQueries({
    queries: [accessQueries.users(), accessQueries.roles()],
  });
  const change = useChangeUserRole();
  const [roleFilter, setRoleFilter] = useUrlParam("role");
  const filterRole = roles.find((role) => role.id === roleFilter);
  const shown = filterRole ? users.filter((user) => user.role.id === filterRole.id) : users;
  const now = new Date();

  const changeRole = (user: AppUser, roleId: string) =>
    change.mutate(
      { id: user.id, roleId },
      {
        onSuccess: (saved) =>
          toast.success(`${saved.name} is now ${saved.role.name}`, {
            description: `Access: ${saved.access}.`,
          }),
        onError: (error) =>
          toast.error(`${user.name}'s role wasn't changed`, {
            description: error instanceof ApiError ? error.message : "Try again.",
          }),
      },
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{filterRole ? `${filterRole.name}s` : "Everyone who can sign in"}</CardTitle>
        <CardDescription>
          {formatCount(shown.length, "user")}
          {filterRole
            ? ""
            : `, ${formatCount(users.filter((user) => user.external).length, "client user")}`}
          . A change of role is logged, and applies on their next action.
        </CardDescription>
        {filterRole && (
          <CardAction>
            <Button size="sm" variant="ghost" onClick={() => setRoleFilter(null)}>
              <X />
              Everyone
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <Table className="min-w-200">
        <TableHeader>
          <TableRow>
            <TableHead>User</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Access to</TableHead>
            <TableHead>Sign-in</TableHead>
            <TableHead>Last active</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((user) => (
            <TableRow key={user.id}>
              <TableCell className="py-2.5">
                <div className="flex items-center gap-2.5">
                  <Avatar name={user.name} />
                  <div className="min-w-0">
                    <div className="font-medium">{user.name}</div>
                    <div className="text-sm text-ink-3">{user.email}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell className="w-52">
                <label className="sr-only" htmlFor={`${user.id}-role`}>
                  {user.name}&rsquo;s role
                </label>
                <Select
                  id={`${user.id}-role`}
                  value={user.role.id}
                  disabled={change.isPending && change.variables?.id === user.id}
                  onChange={(event) => changeRole(user, event.target.value)}
                  className="h-control-sm text-sm"
                >
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </Select>
              </TableCell>
              <TableCell className="text-ink-2">{user.access}</TableCell>
              <TableCell>
                <UserStatus user={user} />
              </TableCell>
              <TableCell className="text-sm text-ink-2">
                {user.lastActiveAt ? formatDateTime(user.lastActiveAt, now) : "Never"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// The audit log
// ---------------------------------------------------------------------------

const KIND: Record<AuditEntry["kind"], { label: string; tone: "neutral" | "info" | "danger" }> = {
  sign_in: { label: "Sign-in", tone: "neutral" },
  role_change: { label: "Role change", tone: "info" },
  assignment: { label: "Assignment", tone: "info" },
  security: { label: "Security", tone: "danger" },
  invite: { label: "Invite", tone: "neutral" },
  settings: { label: "Settings", tone: "neutral" },
};

export function AuditLog() {
  return (
    <QueryBoundary
      fallback={
        <Card>
          <ListSkeleton rows={6} />
        </Card>
      }
    >
      <Audit />
    </QueryBoundary>
  );
}

function Audit() {
  const { data: entries } = useAudit();
  const now = new Date();
  const exportCsv = () => {
    downloadCsv(`audit-log-${toISODate(now)}.csv`, entries, [
      { header: "When", value: (entry) => entry.at },
      { header: "Who", value: (entry) => entry.actor },
      { header: "What", value: (entry) => entry.action },
      { header: "Detail", value: (entry) => entry.detail },
      { header: "Kind", value: (entry) => entry.kind },
    ]);
    toast.success(`Exported ${formatCount(entries.length, "entry", "entries")}`);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Audit log</CardTitle>
        <CardDescription>
          Access changes, sign-ins and sensitive actions · kept for 7 years
        </CardDescription>
        <CardAction>
          <Button size="sm" onClick={exportCsv}>
            <Download />
            Export CSV
          </Button>
        </CardAction>
      </CardHeader>
      <ol>
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="flex gap-4 border-t border-line px-4.5 py-3 max-sm:flex-col max-sm:gap-1"
          >
            <span className="w-36 shrink-0 pt-px text-sm text-ink-3 tabular-nums">
              {formatDateTime(entry.at, now)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-md">
                <strong className="font-medium">{entry.actor}</strong> {entry.action}
              </div>
              {entry.detail && <div className="text-sm text-ink-3">{entry.detail}</div>}
            </div>
            <span className="shrink-0">
              <Badge tone={KIND[entry.kind].tone}>{KIND[entry.kind].label}</Badge>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
