"use client";

import { useIsMutating, useSuspenseQueries } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { projectHref } from "@/components/projects/project-link";
import {
  EMPTY_PROJECT,
  hasErrors,
  LIMITS,
  suggestCode,
  toProjectInput,
  validateProject,
  type ProjectDraft,
  type ProjectErrors,
} from "@/components/projects/project-rules";
import { PROJECT_TYPES } from "@/components/projects/project-status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input, MoneyInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { ProjectType } from "@/lib/api/types";
import { toISODate } from "@/lib/format";
import { clientQueries } from "@/lib/queries/clients";
import { peopleQueries } from "@/lib/queries/people";
import { CREATE_PROJECT, projectQueries, useCreateProject } from "@/lib/queries/projects";
import { useUiStore } from "@/store/ui.store";

/**
 * The new project drawer, mounted in the app shell: Projects & sites and the
 * palette open it. A project starts in planning; its phases, budget lines and
 * site store come once it's drawn up.
 */
export function NewProjectSheet() {
  const open = useUiStore((state) => state.newProjectOpen);
  const setOpen = useUiStore((state) => state.setNewProjectOpen);
  const sending = useIsMutating({ mutationKey: CREATE_PROJECT }) > 0;

  return (
    <Sheet open={open} onOpenChange={(next) => (sending ? undefined : setOpen(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>New project</SheetTitle>
          <SheetDescription>
            It starts in planning. Phases and budget lines come next.
          </SheetDescription>
        </SheetHeader>
        <QueryBoundary fallback={<FormSkeleton />}>
          <ProjectForm onDone={() => setOpen(false)} />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function FormSkeleton() {
  return (
    <SheetBody>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-control" />
        </div>
      ))}
    </SheetBody>
  );
}

function ProjectForm({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [{ data: projects }, { data: clients }, { data: people }] = useSuspenseQueries({
    queries: [projectQueries.list(), clientQueries.list(), peopleQueries.list()],
  });
  const create = useCreateProject();
  const today = toISODate(new Date());
  const [draft, setDraft] = useState<ProjectDraft>({ ...EMPTY_PROJECT, startDate: today });
  const [errors, setErrors] = useState<ProjectErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  // Until someone types a code, it follows the name.
  const [codeTouched, setCodeTouched] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const update = <K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const managers = people.filter((person) => /manager|director|lead/i.test(person.role));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateProject(draft, { projects });
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    create.mutate(toProjectInput(draft), {
      onSuccess: (project) => {
        onDone();
        toast.success(`${project.name} created`, {
          description: `${project.code} · in planning`,
        });
        router.push(projectHref(project.id));
      },
      onError: (error) =>
        setRefusal(
          error instanceof ApiError
            ? error.message
            : "The project wasn't created. Check your connection and try again.",
        ),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
          <Field label="Name" required error={errors.name}>
            <Input
              value={draft.name}
              maxLength={LIMITS.name}
              onChange={(event) => {
                update("name", event.target.value);
                if (!codeTouched) update("code", suggestCode(event.target.value));
              }}
            />
          </Field>
          <Field label="Code" required error={errors.code}>
            <Input
              value={draft.code}
              maxLength={3}
              autoCapitalize="characters"
              className="font-mono uppercase"
              onChange={(event) => {
                setCodeTouched(true);
                update("code", event.target.value.replace(/[^a-z]/gi, "").toUpperCase());
              }}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kind" required error={errors.type}>
            <Select
              value={draft.type}
              onChange={(event) => update("type", event.target.value as ProjectType)}
            >
              <option value="" disabled>
                Choose a kind
              </option>
              {Object.entries(PROJECT_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Client">
            <Select
              value={draft.clientId}
              onChange={(event) => update("clientId", event.target.value)}
            >
              <option value="">Own development</option>
              {clients
                .filter((client) => client.kind === "contract")
                .map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Area" required error={errors.area} hint="The neighbourhood: Lekki Phase 1">
            <Input
              value={draft.area}
              maxLength={LIMITS.area}
              onChange={(event) => update("area", event.target.value)}
            />
          </Field>
          <Field label="City" required error={errors.city}>
            <Input
              value={draft.city}
              maxLength={LIMITS.city}
              onChange={(event) => update("city", event.target.value)}
            />
          </Field>
        </div>
        <Field label="Site address" required error={errors.address}>
          <Input
            value={draft.address}
            maxLength={LIMITS.address}
            onChange={(event) => update("address", event.target.value)}
          />
        </Field>
        <Field label="What's being built" required error={errors.scope}>
          <Input
            value={draft.scope}
            maxLength={LIMITS.scope}
            placeholder="24 apartments, 6 floors and a penthouse"
            onChange={(event) => update("scope", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contract" required error={errors.contractType}>
            <Input
              value={draft.contractType}
              maxLength={LIMITS.contractType}
              placeholder="Design & build, fixed price"
              onChange={(event) => update("contractType", event.target.value)}
            />
          </Field>
          <Field label="Budget" required error={errors.budget}>
            <MoneyInput value={draft.budget} onValueChange={(value) => update("budget", value)} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start" required error={errors.startDate}>
            <Input
              type="date"
              value={draft.startDate}
              onChange={(event) => update("startDate", event.target.value)}
            />
          </Field>
          <Field label="Planned completion" required error={errors.targetDate}>
            <Input
              type="date"
              min={draft.startDate || undefined}
              value={draft.targetDate}
              onChange={(event) => update("targetDate", event.target.value)}
            />
          </Field>
        </div>
        <Field label="Project manager" required error={errors.managerId}>
          <Select
            value={draft.managerId}
            onChange={(event) => update("managerId", event.target.value)}
          >
            <option value="" disabled>
              Choose who manages it
            </option>
            {managers.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name} · {person.role}
              </option>
            ))}
          </Select>
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="The project wasn't created">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={create.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Create project
        </Button>
      </SheetFooter>
    </form>
  );
}
