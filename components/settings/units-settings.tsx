"use client";

import { Pencil, Plus, Ruler, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { UnitInput, UnitOfMeasure } from "@/lib/api/types";
import { formatCount, formatNumber } from "@/lib/format";
import { useCreateUnit, useDeleteUnit, useUnits, useUpdateUnit } from "@/lib/queries/units";

/*
 * The units the company counts and measures things in. Stock items and
 * invoice lines pick from these, so "bags" is written one way everywhere and
 * quantities in it round the same way (whole bags, tonnes to two places).
 */

const LIMITS = { name: 40, symbol: 12 } as const;

interface UnitDraft {
  name: string;
  symbol: string;
  wholeNumbers: boolean;
}

type UnitErrors = Partial<Record<"name" | "symbol", string>>;

function validateUnit(draft: UnitDraft, units: UnitOfMeasure[], id: string | null): UnitErrors {
  const errors: UnitErrors = {};
  if (!draft.name.trim()) errors.name = "Name the unit, like Bags (50 kg).";
  const symbol = draft.symbol.trim();
  if (!symbol) errors.symbol = "Enter what follows a quantity, like bags or m².";
  else {
    const taken = units.find(
      (unit) => unit.id !== id && unit.symbol.toLowerCase() === symbol.toLowerCase(),
    );
    if (taken) errors.symbol = `${taken.name} already uses "${symbol}".`;
  }
  return errors;
}

const toUnitInput = (draft: UnitDraft): UnitInput => ({
  name: draft.name.trim(),
  symbol: draft.symbol.trim(),
  wholeNumbers: draft.wholeNumbers,
});

export function UnitsSettings() {
  return (
    <div className="flex min-w-0 flex-[4_1_40rem] flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Units of measure</CardTitle>
          <CardDescription>
            What stock and invoice lines are counted in. Stock shows a change at once; invoices
            already saved keep the unit they were written with.
          </CardDescription>
          <CardAction>
            <QueryBoundary fallback={null} errorFallback={() => null}>
              <AddUnit />
            </QueryBoundary>
          </CardAction>
        </CardHeader>
        <QueryBoundary fallback={<ListSkeleton rows={8} />}>
          <UnitTable />
        </QueryBoundary>
      </Card>
    </div>
  );
}

function UnitTable() {
  const { data: units } = useUnits();
  if (units.length === 0) {
    return (
      <EmptyState
        icon={<Ruler />}
        title="No units yet"
        description="Add the units you buy and bill in: bags, tonnes, square metres, pieces."
      />
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Unit</TableHead>
          <TableHead>Shown as</TableHead>
          <TableHead>Quantities</TableHead>
          <TableHead numeric>Used by</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {units.map((unit) => (
          <TableRow key={unit.id}>
            <TableCell className="font-medium">{unit.name}</TableCell>
            <TableCell>
              <span className="tabular-nums">12 {unit.symbol}</span>
            </TableCell>
            <TableCell>
              {unit.wholeNumbers ? (
                <Badge tone="neutral">Whole only</Badge>
              ) : (
                <Badge tone="neutral">Decimals</Badge>
              )}
            </TableCell>
            <TableCell numeric className="text-ink-2">
              {unit.inUse > 0 ? formatNumber(unit.inUse) : "—"}
            </TableCell>
            <TableCell className="w-0 whitespace-nowrap">
              <div className="flex justify-end gap-1">
                <EditUnit unit={unit} units={units} />
                <DeleteUnit unit={unit} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function AddUnit() {
  const { data: units } = useUnits();
  const create = useCreateUnit();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => (create.isPending ? undefined : setOpen(next))}>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus />
        Add unit
      </Button>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add a unit</DialogTitle>
          <DialogDescription>For stock items and invoice lines.</DialogDescription>
        </DialogHeader>
        <UnitForm
          initial={{ name: "", symbol: "", wholeNumbers: true }}
          units={units}
          id={null}
          pending={create.isPending}
          submitLabel="Add unit"
          onSubmit={(input, fail) =>
            create.mutate(input, {
              onSuccess: (unit) => {
                setOpen(false);
                toast.success(`${unit.name} added`);
              },
              onError: fail,
            })
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function EditUnit({ unit, units }: { unit: UnitOfMeasure; units: UnitOfMeasure[] }) {
  const update = useUpdateUnit();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => (update.isPending ? undefined : setOpen(next))}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Edit ${unit.name}`}
        onClick={() => setOpen(true)}
      >
        <Pencil className="size-4" />
      </Button>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit {unit.name}</DialogTitle>
          <DialogDescription>
            {unit.inUse > 0
              ? `Used by ${formatCount(unit.inUse, "stock item or invoice line", "stock items and invoice lines")}.`
              : "Not used by anything yet."}
          </DialogDescription>
        </DialogHeader>
        <UnitForm
          initial={{ name: unit.name, symbol: unit.symbol, wholeNumbers: unit.wholeNumbers }}
          units={units}
          id={unit.id}
          pending={update.isPending}
          submitLabel="Save"
          onSubmit={(input, fail) =>
            update.mutate(
              { id: unit.id, input },
              {
                onSuccess: (saved) => {
                  setOpen(false);
                  toast.success(`${saved.name} saved`);
                },
                onError: fail,
              },
            )
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function UnitForm({
  initial,
  units,
  id,
  pending,
  submitLabel,
  onSubmit,
}: {
  initial: UnitDraft;
  units: UnitOfMeasure[];
  id: string | null;
  pending: boolean;
  submitLabel: string;
  onSubmit: (input: UnitInput, fail: (error: Error) => void) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<UnitErrors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const update = <K extends keyof UnitDraft>(key: K, value: UnitDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => (key in current ? { ...current, [key]: undefined } : current));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = validateUnit(draft, units, id);
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    onSubmit(toUnitInput(draft), (error) =>
      setRefusal(
        error instanceof ApiError
          ? error.message
          : "It wasn't saved. Check your connection and try again.",
      ),
    );
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="flex flex-col gap-4">
        <Field label="Name" required error={errors.name}>
          <Input
            value={draft.name}
            maxLength={LIMITS.name}
            placeholder="Bags (50 kg)"
            onChange={(event) => update("name", event.target.value)}
          />
        </Field>
        <Field
          label="Shown as"
          required
          error={errors.symbol}
          hint={
            draft.symbol.trim()
              ? `Quantities read "12 ${draft.symbol.trim()}"`
              : "What follows a quantity"
          }
        >
          <Input
            value={draft.symbol}
            maxLength={LIMITS.symbol}
            placeholder="bags"
            onChange={(event) => update("symbol", event.target.value)}
          />
        </Field>
        <div className="flex items-start gap-2.5">
          <Checkbox
            id="unit-whole"
            checked={draft.wholeNumbers}
            onCheckedChange={(checked) => update("wholeNumbers", checked === true)}
          />
          <Label htmlFor="unit-whole" className="flex flex-col gap-0.5 font-normal">
            <span className="font-medium">Whole numbers only</span>
            <span className="text-sm text-ink-3">
              Bags and pieces come whole; tonnes and metres can be split.
            </span>
          </Label>
        </div>
        {refusal && <Alert tone="danger">{refusal}</Alert>}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={pending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={pending}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

function DeleteUnit({ unit }: { unit: UnitOfMeasure }) {
  const remove = useDeleteUnit();
  const [open, setOpen] = useState(false);
  const inUse = unit.inUse > 0;
  return (
    <Dialog open={open} onOpenChange={(next) => (remove.isPending ? undefined : setOpen(next))}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${unit.name}`}
        className="text-ink-3"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="size-4" />
      </Button>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{inUse ? `${unit.name} is in use` : `Delete ${unit.name}?`}</DialogTitle>
          <DialogDescription>
            {inUse
              ? `${formatCount(unit.inUse, "stock item or invoice line", "stock items and invoice lines")} use it, so it can't be deleted. Change their unit first, or rename this one.`
              : "It's not used by anything, so nothing else changes."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={remove.isPending}>{inUse ? "Close" : "Keep it"}</Button>
          </DialogClose>
          {!inUse && (
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() =>
                remove.mutate(unit.id, {
                  onSuccess: () => {
                    setOpen(false);
                    toast.success(`${unit.name} deleted`);
                  },
                  onError: (error) =>
                    toast.error(error instanceof ApiError ? error.message : "It wasn't deleted."),
                })
              }
            >
              Delete
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
