"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { FileText, FolderOpen, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { PendingFiles, AttachButton, useAttachments } from "@/components/files/attachments";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ListSkeleton, Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { OwnerFilter } from "@/lib/api/documents";
import type { DocumentFile, DocumentOwner, RecordType } from "@/lib/api/types";
import { formatCount, formatDateTime, formatFileSize, formatNumber } from "@/lib/format";
import { clientQueries } from "@/lib/queries/clients";
import { useAddDocuments, useDeleteDocument, useDocuments } from "@/lib/queries/documents";
import { projectQueries } from "@/lib/queries/projects";
import { staffQueries } from "@/lib/queries/staff";
import { supplierQueries } from "@/lib/queries/suppliers";

/*
 * The company's files: listed under what they're filed under, uploaded
 * straight to Documents or brought in by a note, a site report or a progress
 * update. Documents shows them all; a project's Documents tab and a
 * supplier's, client's or person's panel show their own.
 */

export const RECORD_LABEL: Record<RecordType, { one: string; many: string }> = {
  project: { one: "Project", many: "Projects" },
  supplier: { one: "Supplier", many: "Suppliers" },
  client: { one: "Client", many: "Clients" },
  staff: { one: "Staff", many: "Staff" },
};

/** "Lekki Palms Residences", or "Company" for the company's own. */
export const ownerName = (owner: DocumentOwner) =>
  owner.type === "company" ? "Company" : owner.name;

const SOURCE: Record<DocumentFile["source"]["kind"], string> = {
  upload: "Uploaded",
  note: "From a note",
  site_report: "From a site report",
  progress_update: "From a progress update",
};

/** An owner in the URL: "company", or "project:prj_lekki". */
export function ownerKey(owner: OwnerFilter): string {
  return owner.type === "company" ? "company" : `${owner.type}:${owner.id}`;
}

export function parseOwnerKey(key: string | null): OwnerFilter | undefined {
  if (!key) return undefined;
  if (key === "company") return { type: "company" };
  const [type, id] = key.split(":");
  if (!id || !(type! in RECORD_LABEL)) return undefined;
  return { type: type as RecordType, id };
}

interface DocumentListProps {
  /** Whose documents; left out, everyone's. */
  owner?: OwnerFilter;
  /** Matches anywhere in the name. */
  search?: string;
  /** Say what each is filed under: when the list mixes owners. */
  showOwner?: boolean;
}

/** How many show at first, and how many more each "Show more" adds. */
const PAGE = 25;

/**
 * Newest first, a page at a time. Fetches, so render it in a QueryBoundary.
 * The API sends every match for now; it should page on the server, as
 * invoices do, once companies have thousands of files.
 */
export function DocumentList({ owner, search, showOwner }: DocumentListProps) {
  const { data: documents } = useDocuments({ owner, q: search?.trim() || undefined });
  const [limit, setLimit] = useState(PAGE);
  const now = new Date();

  if (documents.length === 0) {
    return search ? (
      <EmptyState
        icon={<FolderOpen />}
        title="Nothing matches"
        description="Try part of the file's name."
      />
    ) : (
      <EmptyState
        icon={<FolderOpen />}
        title="No documents yet"
        description="Upload drawings, contracts, permits and photos, or attach them to a note or a site report."
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-line" aria-label="Documents">
        {documents.slice(0, limit).map((document) => (
          <li key={document.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <Thumbnail document={document} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <a
                href={document.url}
                target="_blank"
                rel="noreferrer"
                className="truncate text-md font-medium hover:underline"
              >
                {document.name}
              </a>
              <p className="truncate text-sm text-ink-3">
                {[
                  showOwner && ownerName(document.owner),
                  SOURCE[document.source.kind],
                  document.uploadedBy.name,
                  formatDateTime(document.uploadedAt, now),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <span className="hidden shrink-0 text-sm text-ink-3 tabular-nums sm:block">
              {formatFileSize(document.size)}
            </span>
            <DeleteDocument document={document} />
          </li>
        ))}
      </ul>
      {documents.length > limit && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <p className="text-sm text-ink-3 tabular-nums">
            {formatNumber(limit)} of {formatNumber(documents.length)}
          </p>
          <Button size="sm" onClick={() => setLimit((current) => current + PAGE)}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}

function Thumbnail({ document }: { document: DocumentFile }) {
  if (document.contentType.startsWith("image/")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={document.url}
        alt=""
        loading="lazy"
        className="size-10 shrink-0 rounded-md border border-line bg-surface-muted object-cover"
      />
    );
  }
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-line text-ink-3">
      <FileText className="size-4.5" aria-hidden="true" />
    </span>
  );
}

function DeleteDocument({ document }: { document: DocumentFile }) {
  const remove = useDeleteDocument();
  const [open, setOpen] = useState(false);
  const from =
    document.source.kind === "upload" ? null : SOURCE[document.source.kind].toLowerCase();
  return (
    <Dialog open={open} onOpenChange={(next) => (remove.isPending ? undefined : setOpen(next))}>
      <Button
        variant="ghost"
        size="icon-sm"
        className="shrink-0 text-ink-3"
        aria-label={`Delete ${document.name}`}
        onClick={() => setOpen(true)}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {document.name}?</DialogTitle>
          <DialogDescription>
            {from
              ? `It goes from Documents, and from the ${from.replace(/^from an? /, "")} it came with.`
              : "It goes from Documents for everyone. It can't be brought back."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={remove.isPending}>Keep it</Button>
          </DialogClose>
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(document.id, {
                onSuccess: () => {
                  setOpen(false);
                  toast.success(`${document.name} deleted`);
                },
                onError: (error) =>
                  toast.error(
                    error instanceof ApiError ? error.message : "The document wasn't deleted.",
                  ),
              })
            }
          >
            {remove.isPending ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface UploadDocumentsProps {
  /** Files go under this. Left out, the dialog asks what they're for. */
  owner?: OwnerFilter;
  /** "Lekki Palms Residences", for the dialog's title when `owner` is given. */
  ownerLabel?: string;
  primary?: boolean;
  size?: "sm" | "md";
}

/** Upload files straight to Documents. */
export function UploadDocuments({ owner, ownerLabel, primary, size }: UploadDocumentsProps) {
  const [open, setOpen] = useState(false);
  const add = useAddDocuments();
  return (
    <Dialog open={open} onOpenChange={(next) => (add.isPending ? undefined : setOpen(next))}>
      <Button variant={primary ? "primary" : "outline"} size={size} onClick={() => setOpen(true)}>
        <Upload />
        Upload
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload documents</DialogTitle>
          <DialogDescription>
            {ownerLabel ? `Filed under ${ownerLabel}.` : "Up to ten files, 10 MB each."}
          </DialogDescription>
        </DialogHeader>
        {owner ? (
          <UploadForm owner={owner} add={add} onDone={() => setOpen(false)} />
        ) : (
          <QueryBoundary
            fallback={
              <DialogBody>
                <Skeleton className="h-control" />
              </DialogBody>
            }
          >
            <UploadFormWithOwners add={add} onDone={() => setOpen(false)} />
          </QueryBoundary>
        )}
      </DialogContent>
    </Dialog>
  );
}

function UploadFormWithOwners(props: Omit<UploadFormProps, "owner" | "owners">) {
  const [{ data: projects }, { data: suppliers }, { data: clients }, { data: staff }] =
    useSuspenseQueries({
      queries: [
        projectQueries.list(),
        supplierQueries.list(),
        clientQueries.list(),
        staffQueries.directory(),
      ],
    });
  const owners: Record<RecordType, { id: string; name: string }[]> = {
    project: [...projects].sort((a, b) => a.name.localeCompare(b.name)),
    supplier: suppliers,
    client: clients,
    staff,
  };
  return <UploadForm {...props} owners={owners} />;
}

interface UploadFormProps {
  owner?: OwnerFilter;
  /** What can be picked, when `owner` isn't given. */
  owners?: Record<RecordType, { id: string; name: string }[]>;
  add: ReturnType<typeof useAddDocuments>;
  onDone: () => void;
}

function UploadForm({ owner, owners, add, onDone }: UploadFormProps) {
  const attachments = useAttachments();
  const [picked, setPicked] = useState(owner ? ownerKey(owner) : "company");
  const [refusal, setRefusal] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const target = parseOwnerKey(picked);
    if (!target || attachments.uploading || attachments.uploadIds.length === 0) return;
    add.mutate(
      { owner: target, uploadIds: attachments.uploadIds },
      {
        onSuccess: (documents) => {
          onDone();
          toast.success(`Uploaded ${formatCount(documents.length, "document")}`);
        },
        onError: (error) =>
          setRefusal(
            error instanceof ApiError
              ? error.message
              : "Nothing was uploaded. Check your connection and try again.",
          ),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="flex flex-col gap-4">
        {owners && (
          <Field label="File under" required>
            <Select value={picked} onChange={(event) => setPicked(event.target.value)}>
              <option value="company">Company</option>
              {(Object.keys(owners) as RecordType[]).map((type) => (
                <optgroup key={type} label={RECORD_LABEL[type].many}>
                  {owners[type].map((record) => (
                    <option key={record.id} value={ownerKey({ type, id: record.id })}>
                      {record.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
        )}
        <div className="flex flex-col gap-2">
          <PendingFiles attachments={attachments} />
          <div>
            <AttachButton attachments={attachments} label="Choose files" disabled={add.isPending} />
          </div>
        </div>
        {refusal && <Alert tone="danger">{refusal}</Alert>}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={add.isPending}>Cancel</Button>
        </DialogClose>
        <Button
          type="submit"
          variant="primary"
          disabled={add.isPending || attachments.uploading || attachments.uploadIds.length === 0}
        >
          {add.isPending ? "Saving…" : attachments.uploading ? "Uploading…" : "Upload"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** A record's documents with an Upload button: a project's tab, a panel's section. */
export function RecordDocuments({
  owner,
  name,
}: {
  owner: { type: RecordType; id: string };
  name: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <UploadDocuments owner={owner} ownerLabel={name} size="sm" />
      </div>
      <QueryBoundary fallback={<ListSkeleton rows={3} />}>
        <DocumentList owner={owner} />
      </QueryBoundary>
    </div>
  );
}
