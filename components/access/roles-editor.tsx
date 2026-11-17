"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Check, Lock, Plus, Users } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, MoneyInput } from "@/components/ui/input";
import { Segmented, SegmentedItem } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Tag } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";
import { useUrlParam } from "@/hooks/use-url-param";
import { ApiError } from "@/lib/api/client";
import type {
  DataScope,
  PermissionAction,
  PermissionModule,
  Role,
  RoleInput,
} from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";
import { parseNumber } from "@/lib/utils";
import { accessQueries, useCreateRole, useSaveRole } from "@/lib/queries/access";

const ACTIONS: { key: PermissionAction; label: string }[] = [
  { key: "view", label: "View" },
  { key: "create", label: "Create" },
  { key: "edit", label: "Edit" },
  { key: "approve", label: "Approve" },
  { key: "delete", label: "Delete" },
  { key: "export", label: "Export" },
];

const SCOPES: { key: DataScope; label: string; help: string }[] = [
  { key: "all", label: "All sites", help: "Sees records across every project and development." },
  {
    key: "assigned",
    label: "Assigned sites only",
    help: "Sees only the projects they manage or are based at. Moving someone between sites changes their access with it.",
  },
  {
    key: "own",
    label: "Own records only",
    help: "Sees only what they created, or what's shared with them.",
  },
];

export function RolesEditor() {
  return (
    <QueryBoundary
      fallback={
        <div className="flex flex-wrap items-start gap-4">
          <Skeleton className="h-120 flex-[1_1_16rem] rounded-xl md:max-w-80" />
          <Card className="min-w-0 flex-[3_1_40rem]">
            <TableSkeleton rows={13} columns={7} />
          </Card>
        </div>
      }
    >
      <Editor />
    </QueryBoundary>
  );
}

function Editor() {
  const [{ data: roles }, { data: catalogue }] = useSuspenseQueries({
    queries: [accessQueries.roles(), accessQueries.catalogue()],
  });
  const [roleId, select] = useUrlParam("role");
  const [creating, setCreating] = useState(false);
  useLayoutEffect(() => () => setCreating(false), []);
  const role =
    roles.find((entry) => entry.id === roleId) ??
    roles.find((entry) => entry.id === "rol_pm") ??
    roles[0];
  if (!role) return null;

  return (
    <div className="flex flex-wrap items-start gap-4">
      <nav
        aria-label="Roles"
        className="flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5 rounded-xl border border-line bg-surface p-1.5 md:max-w-80"
      >
        {roles.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={entry.id === role.id}
            onClick={() => select(entry.id)}
            className="flex flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-hover aria-pressed:bg-hover"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-md font-medium">
                {entry.system && <Lock aria-label="System role" className="size-3.5 text-ink-3" />}
                {entry.name}
              </span>
              <span className="text-sm text-ink-3 tabular-nums">
                {formatCount(entry.users, "user")}
              </span>
            </span>
            <span className="text-sm text-ink-3">{entry.description}</span>
          </button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          className="mt-1 justify-start"
          onClick={() => setCreating(true)}
        >
          <Plus />
          New role
        </Button>
      </nav>
      {/* Keyed by role: switching roles starts from what's saved, as the design does. */}
      <RoleCard key={role.id} role={role} modules={catalogue.modules} />
      <NewRoleDialog
        open={creating}
        onOpenChange={setCreating}
        roles={roles}
        startFrom={role.id}
        onCreated={(created) => select(created.id)}
      />
    </div>
  );
}

interface Draft {
  scope: DataScope;
  limit: string;
  permissions: Record<string, PermissionAction[]>;
}

const draftOf = (role: Role): Draft => ({
  scope: role.scope,
  limit: role.approvalLimit === null ? "" : String(role.approvalLimit),
  permissions: role.permissions,
});

function RoleCard({ role, modules }: { role: Role; modules: PermissionModule[] }) {
  const save = useSaveRole();
  const [draft, setDraft] = useState(() => draftOf(role));
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const locked = role.system;

  const has = (permissions: Draft["permissions"], key: string, action: PermissionAction) =>
    (permissions[key] ?? []).includes(action);
  // One for each box that differs from what's saved, and for the scope and the limit.
  const changes =
    modules.reduce(
      (count, area) =>
        count +
        area.actions.filter(
          (action) =>
            has(draft.permissions, area.key, action) !== has(role.permissions, area.key, action),
        ).length,
      0,
    ) +
    Number(draft.scope !== role.scope) +
    Number(role.approvalLimit !== null && parseNumber(draft.limit) !== role.approvalLimit);

  const toggle = (key: string, action: PermissionAction) => {
    setJustSaved(false);
    setDraft((current) => {
      const granted = current.permissions[key] ?? [];
      return {
        ...current,
        permissions: {
          ...current.permissions,
          [key]: granted.includes(action)
            ? granted.filter((entry) => entry !== action)
            : [...granted, action],
        },
      };
    });
  };

  const submit = () => {
    setError(null);
    const limit = parseNumber(draft.limit);
    if (role.approvalLimit !== null && !limit) {
      setError("Enter the approval limit in naira.");
      return;
    }
    const input: RoleInput = {
      scope: draft.scope,
      permissions: draft.permissions,
      ...(role.approvalLimit !== null && limit && { approvalLimit: limit }),
    };
    save.mutate(
      { id: role.id, input },
      {
        onSuccess: (saved) => {
          setDraft(draftOf(saved));
          setJustSaved(true);
          toast.success(`${saved.name} saved`, { description: "The change is in the audit log." });
        },
        onError: (failure) =>
          setError(failure instanceof ApiError ? failure.message : "Nothing was saved. Try again."),
      },
    );
  };

  return (
    <div className="flex min-w-0 flex-[3_1_40rem] flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2.5 text-lg">
            {role.name}
            {locked && <Tag>System role · can&rsquo;t be changed</Tag>}
          </CardTitle>
          <CardDescription>
            {role.description} · {formatCount(role.users, "user")}
          </CardDescription>
          <CardAction>
            <Button size="sm" asChild>
              <Link href={`/users/people?role=${role.id}`}>
                <Users />
                View users
              </Link>
            </Button>
          </CardAction>
        </CardHeader>

        <div className="flex flex-wrap items-end gap-5 border-b border-line px-4.5 pt-1 pb-4">
          <div className="flex flex-col gap-2">
            <span id="scope-label" className="text-sm text-ink-3">
              Data scope
            </span>
            <Segmented
              aria-labelledby="scope-label"
              value={draft.scope}
              onValueChange={(value) => {
                setJustSaved(false);
                setDraft((current) => ({ ...current, scope: value as DataScope }));
              }}
              disabled={locked}
            >
              {SCOPES.map((scope) => (
                <SegmentedItem key={scope.key} value={scope.key}>
                  {scope.label}
                </SegmentedItem>
              ))}
            </Segmented>
          </div>
          {role.approvalLimit !== null && (
            <Field label="Approval limit per request" className="w-56">
              <MoneyInput
                value={draft.limit}
                disabled={locked}
                onValueChange={(value) => {
                  setJustSaved(false);
                  setDraft((current) => ({ ...current, limit: value }));
                }}
              />
            </Field>
          )}
          <p className="flex-[1_1_15rem] text-sm text-ink-3">
            {SCOPES.find((scope) => scope.key === draft.scope)?.help}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-150 text-md" aria-label={`${role.name} permissions`}>
            <thead>
              <tr className="border-b border-line text-sm text-ink-3">
                <th scope="col" className="px-4.5 py-2.5 text-left font-medium">
                  Module
                </th>
                {ACTIONS.map((action) => (
                  <th
                    key={action.key}
                    scope="col"
                    className="w-20 px-2 py-2.5 text-center font-medium"
                  >
                    {action.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modules.map((area) => (
                <tr key={area.key} className="border-b border-line last:border-b-0">
                  <th scope="row" className="px-4.5 py-2 text-left font-normal">
                    {area.label}
                  </th>
                  {ACTIONS.map((action) => {
                    const applies = area.actions.includes(action.key);
                    const on = has(draft.permissions, area.key, action.key);
                    const changed = on !== has(role.permissions, area.key, action.key);
                    return (
                      <td
                        key={action.key}
                        className={cn("px-2 py-2 text-center", changed && "bg-hover")}
                      >
                        {applies ? (
                          <Checkbox
                            checked={on}
                            disabled={locked}
                            aria-label={`${action.label} on ${area.label}`}
                            onCheckedChange={() => toggle(area.key, action.key)}
                          />
                        ) : (
                          <span className="text-ink-3" aria-label="Not applicable">
                            —
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {error && (
        <Alert tone="danger" role="alert" title="The role wasn't saved">
          {error}
        </Alert>
      )}
      {changes > 0 ? (
        <div
          role="status"
          className="sticky bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface px-4.5 py-3 shadow-pop"
        >
          <span className="text-md">
            <strong className="font-semibold">{formatCount(changes, "unsaved change")}</strong> to{" "}
            {role.name} · applies to {formatCount(role.users, "user")} on their next action
          </span>
          <span className="flex gap-2">
            <Button size="sm" disabled={save.isPending} onClick={() => setDraft(draftOf(role))}>
              Discard
            </Button>
            <Button size="sm" loading={save.isPending} onClick={submit}>
              {!save.isPending && <Check />}
              Save role
            </Button>
          </span>
        </div>
      ) : (
        justSaved && (
          <p role="status" className="flex items-center gap-2 text-sm text-success">
            <Check className="size-4" /> Saved. The change is in the audit log.
          </p>
        )
      )}
    </div>
  );
}

function NewRoleDialog({
  open,
  onOpenChange,
  roles,
  startFrom,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roles: Role[];
  startFrom: string;
  onCreated: (role: Role) => void;
}) {
  const create = useCreateRole();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [copyFrom, setCopyFrom] = useState(startFrom);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const found = {
      name: name.trim() ? undefined : "Name the role.",
      description: description.trim() ? undefined : "Say what it's for.",
    };
    if (found.name || found.description) {
      setErrors(found);
      return;
    }
    create.mutate(
      { name: name.trim(), description: description.trim(), copyFromId: copyFrom },
      {
        onSuccess: (role) => {
          onOpenChange(false);
          setName("");
          setDescription("");
          onCreated(role);
          toast.success(`${role.name} made`, { description: "Tick what it can do, then save." });
        },
        onError: (failure) =>
          setErrors({
            name: failure instanceof ApiError ? failure.message : "It wasn't made. Try again.",
          }),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New role</DialogTitle>
          <DialogDescription>
            It starts with another role&rsquo;s permissions, to change from there.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody>
            <Field label="Name" required error={errors.name}>
              <Input
                value={name}
                maxLength={40}
                placeholder="Quantity surveyor"
                onChange={(event) => {
                  setName(event.target.value);
                  setErrors({});
                }}
              />
            </Field>
            <Field label="What it's for" required error={errors.description}>
              <Input
                value={description}
                maxLength={120}
                placeholder="Valuations, variations and final accounts"
                onChange={(event) => {
                  setDescription(event.target.value);
                  setErrors({});
                }}
              />
            </Field>
            <Field label="Start from">
              <Select value={copyFrom} onChange={(event) => setCopyFrom(event.target.value)}>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </Select>
            </Field>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={create.isPending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Make role
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
