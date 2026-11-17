"use client";

import { useQueryClient } from "@tanstack/react-query";
import { FileUp, Plus } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import {
  EMPTY_CLIENT,
  hasErrors,
  IMPORT_TEMPLATE,
  LIMITS,
  markDuplicates,
  readImport,
  toClientInput,
  validateClient,
  type ClientDraft,
  type ImportRow,
} from "@/components/clients/client-rules";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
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
import { TabNav, TabNavLink } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { ClientKind, ImportResult } from "@/lib/api/types";
import { formatCount } from "@/lib/format";
import { clientQueries, useCreateClient, useImportClients } from "@/lib/queries/clients";

export const CLIENT_KINDS: Record<ClientKind, { label: string; plural: string }> = {
  contract: { label: "Contract client", plural: "Contract clients" },
  buyer: { label: "Property buyer", plural: "Property buyers" },
};

export function ClientsHeader() {
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  useLayoutEffect(
    () => () => {
      setAdding(false);
      setImporting(false);
    },
    [],
  );
  return (
    <>
      <PageHeader
        title="Clients"
        description="Contract clients and property buyers in one place, with every project, unit, invoice and conversation linked."
        actions={
          <>
            <Button onClick={() => setImporting(true)}>
              <FileUp />
              Import
            </Button>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus />
              Add client
            </Button>
          </>
        }
      />
      <AddClientSheet open={adding} onOpenChange={setAdding} />
      <ImportSheet open={importing} onOpenChange={setImporting} />
    </>
  );
}

const TABS = [
  { href: "/clients", label: "Directory" },
  { href: "/clients/pipeline", label: "Sales pipeline" },
] as const;

export function ClientsTabs() {
  const pathname = usePathname();
  return (
    <TabNav aria-label="Client sections">
      {TABS.map((tab) => (
        <TabNavLink key={tab.href} href={tab.href} active={pathname === tab.href}>
          {tab.label}
        </TabNavLink>
      ))}
    </TabNav>
  );
}

// ---------------------------------------------------------------------------
// Adding one
// ---------------------------------------------------------------------------

function AddClientSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const create = useCreateClient();
  return (
    <Sheet open={open} onOpenChange={(next) => (create.isPending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Add a client</SheetTitle>
          <SheetDescription>
            Someone the company builds for, or a buyer of its units.
          </SheetDescription>
        </SheetHeader>
        <ClientForm create={create} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function ClientForm({
  create,
  onDone,
}: {
  create: ReturnType<typeof useCreateClient>;
  onDone: () => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(EMPTY_CLIENT);
  const [errors, setErrors] = useState<Partial<Record<keyof ClientDraft, string>>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const update = <K extends keyof ClientDraft>(key: K, value: ClientDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateClient(draft);
    if (hasErrors(found)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    create.mutate(toClientInput(draft), {
      onSuccess: (client) => {
        onDone();
        toast.success(`${client.name} added`);
        router.push(`/clients?client=${client.id}`);
      },
      onError: (error) =>
        setRefusal(error instanceof ApiError ? error.message : "They weren't added. Try again."),
    });
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="Name" required error={errors.name}>
          <Input
            value={draft.name}
            maxLength={LIMITS.name}
            onChange={(event) => update("name", event.target.value)}
          />
        </Field>
        <Field label="Kind" required error={errors.kind}>
          <Select
            value={draft.kind}
            onChange={(event) => update("kind", event.target.value as ClientKind)}
          >
            <option value="" disabled>
              Choose
            </option>
            {Object.entries(CLIENT_KINDS).map(([value, kind]) => (
              <option key={value} value={value}>
                {kind.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Contact" hint="Who to deal with, and their role. Blank for a private buyer.">
          <Input
            value={draft.contact}
            maxLength={LIMITS.contact}
            placeholder="Bayo Akande, Head of Development"
            onChange={(event) => update("contact", event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email for invoices" required error={errors.email}>
            <Input
              type="email"
              value={draft.email}
              maxLength={LIMITS.email}
              onChange={(event) => update("email", event.target.value)}
            />
          </Field>
          <Field label="Phone" error={errors.phone}>
            <Input
              type="tel"
              inputMode="tel"
              value={draft.phone}
              maxLength={LIMITS.phone}
              onChange={(event) => update("phone", event.target.value)}
            />
          </Field>
        </div>
        {refusal && (
          <Alert tone="danger" role="alert" title="They weren't added">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={create.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Add client
        </Button>
      </SheetFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Importing many
// ---------------------------------------------------------------------------

/** The browser builds the template file; nothing to fetch. */
function downloadTemplate() {
  const url = URL.createObjectURL(new Blob(["﻿", IMPORT_TEMPLATE], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "clients-template.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function ImportSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const importer = useImportClients();
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const reset = () => {
    setRows(null);
    setFileName(null);
    setProblem(null);
    setResult(null);
  };

  const read = async (file: File | undefined) => {
    reset();
    if (!file) return;
    if (file.size > 1_000_000) {
      setProblem("That file is over 1 MB. Split it, or keep to the five columns.");
      return;
    }
    setFileName(file.name);
    const parsed = readImport(await file.text());
    // Who's already on file, so duplicates show before anything is sent.
    const existing = await queryClient.fetchQuery(clientQueries.list()).catch(() => []);
    setProblem(parsed.error);
    setRows(markDuplicates(parsed.rows, existing));
  };

  const ready = rows?.filter((row) => row.input) ?? [];

  const runImport = () => {
    importer.mutate(
      ready.map((row) => row.input!),
      {
        onSuccess: (outcome) => {
          setResult(outcome);
          toast.success(`${formatCount(outcome.created.length, "client")} imported`, {
            description: outcome.skipped.length
              ? `${formatCount(outcome.skipped.length, "row")} skipped: see why in the drawer.`
              : undefined,
          });
        },
        onError: (error) =>
          setProblem(
            error instanceof ApiError ? error.message : "Nothing was imported. Try again.",
          ),
      },
    );
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (importer.isPending) return;
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Import clients</SheetTitle>
          <SheetDescription>
            From a CSV with a header row: Name, Type (Contract or Buyer), Contact, Email, Phone.
            Clients already on file, by name or email, are skipped.
          </SheetDescription>
        </SheetHeader>
        <SheetBody>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex">
              <span className="sr-only">CSV file</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(event) => void read(event.target.files?.[0])}
                className="text-md file:mr-3 file:h-control-sm file:rounded-lg file:border file:border-line-strong file:bg-transparent file:px-3 file:text-sm file:font-medium file:text-ink"
              />
            </label>
            <Button size="sm" variant="ghost" onClick={downloadTemplate}>
              Download a template
            </Button>
          </div>

          {problem && (
            <Alert tone="danger" role="alert" title="It can't be imported">
              {problem}
            </Alert>
          )}

          {rows && rows.length > 0 && !result && (
            <section aria-label="Preview" className="flex flex-col gap-2">
              <p className="text-md text-ink-2">
                {fileName}: {formatCount(rows.length, "row")}, {ready.length} ready
                {rows.length > ready.length &&
                  `, ${formatCount(rows.length - ready.length, "with a problem", "with problems")}`}
                .
              </p>
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {rows.slice(0, 50).map((row) => (
                  <li
                    key={row.row}
                    className="flex items-start justify-between gap-3 px-3 py-2 text-md"
                  >
                    <span className="min-w-0">
                      <span className="text-ink-3 tabular-nums">{row.row}. </span>
                      {row.name || <span className="text-ink-3">No name</span>}
                      {row.problem && (
                        <span className="block text-sm text-danger">{row.problem}</span>
                      )}
                    </span>
                    {row.input && <Badge tone="success">Ready</Badge>}
                  </li>
                ))}
              </ul>
              {rows.length > 50 && (
                <p className="text-sm text-ink-3">
                  And {formatCount(rows.length - 50, "more row")}.
                </p>
              )}
            </section>
          )}

          {result && (
            <Alert
              tone={result.skipped.length ? "warning" : "success"}
              title={`${formatCount(result.created.length, "client")} imported`}
            >
              {result.skipped.length > 0 && (
                <ul className="mt-1 list-disc pl-4">
                  {result.skipped.map((skip) => (
                    <li key={skip.row}>
                      Row {skip.row}
                      {skip.name && ` (${skip.name})`}: {skip.reason}
                    </li>
                  ))}
                </ul>
              )}
            </Alert>
          )}
        </SheetBody>
        <SheetFooter>
          <SheetClose asChild>
            <Button disabled={importer.isPending}>{result ? "Done" : "Cancel"}</Button>
          </SheetClose>
          {!result && (
            <Button
              variant="primary"
              disabled={ready.length === 0}
              loading={importer.isPending}
              onClick={runImport}
            >
              Import {ready.length > 0 && formatCount(ready.length, "client")}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
