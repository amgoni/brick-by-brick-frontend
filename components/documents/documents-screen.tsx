"use client";

import {
  Check,
  Download,
  FilePlus2,
  FolderPlus,
  Link2,
  Search,
  Upload,
  X,
  FileX,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useLayoutEffect, useState } from "react";
import {
  folderPath,
  NewFolderDialog,
  RequestChangesDialog,
  UploadSheet,
} from "@/components/documents/document-forms";
import { DocumentStatusBadge, FileType } from "@/components/documents/document-status";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DescriptionItem, DescriptionList } from "@/components/ui/description-list";
import { EmptyState } from "@/components/ui/empty-state";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ListSkeleton, Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useIsDesktop } from "@/hooks/use-media-query";
import { documentFileUrl } from "@/lib/api/documents";
import type { DocumentDetail, DocumentFile, DocumentFolder } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatDateTime, formatFileSize } from "@/lib/format";
import {
  useDocument,
  useDocumentDecision,
  useDocuments,
  useFolders,
} from "@/lib/queries/documents";

/*
 * The folder and the document open are in the URL
 * (?folder=fld_lpr_drw&document=doc_lprarc101), so a copied link opens
 * straight onto a drawing.
 */

/** Both at once, in one history entry. */
function setUrl(next: { folder?: string | null; document?: string | null }) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(next)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const query = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
}

const fromUrl = (key: string) => new URLSearchParams(window.location.search).get(key);

export function DocumentsScreen() {
  const [uploading, setUploading] = useState(false);
  const [foldering, setFoldering] = useState(false);
  // Read when a button's pressed: the header isn't suspended, so no hook.
  const [startFolder, setStartFolder] = useState<string | null>(null);
  useLayoutEffect(
    () => () => {
      setUploading(false);
      setFoldering(false);
    },
    [],
  );

  return (
    <>
      <PageHeader
        title="Documents"
        description="Contracts, drawings, permits and reports: versioned, approved and shared by project."
        actions={
          <>
            <Button
              onClick={() => {
                setStartFolder(fromUrl("folder"));
                setFoldering(true);
              }}
            >
              <FolderPlus />
              New folder
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setStartFolder(fromUrl("folder"));
                setUploading(true);
              }}
            >
              <Upload />
              Upload
            </Button>
          </>
        }
      />
      <QueryBoundary fallback={<ScreenSkeleton />}>
        <Library />
      </QueryBoundary>
      <UploadSheet
        open={uploading}
        onOpenChange={setUploading}
        folderId={startFolder}
        onUploaded={(document) => setUrl({ folder: document.folderId, document: document.id })}
      />
      <NewFolderDialog
        open={foldering}
        onOpenChange={setFoldering}
        parentId={startFolder}
        onCreated={(folder) => setUrl({ folder: folder.id, document: null })}
      />
    </>
  );
}

function ScreenSkeleton() {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <Skeleton className="h-96 flex-[1_1_14rem] rounded-xl md:max-w-70" />
      <Card className="min-w-0 flex-[3_1_32rem]">
        <TableSkeleton rows={6} columns={5} />
      </Card>
      <Skeleton className="h-120 flex-[2_1_20rem] rounded-xl max-md:hidden" />
    </div>
  );
}

/** One value from the URL. Written with setUrl, which changes two at once. */
const useUrlValue = (key: string) => useSearchParams().get(key);

function Library() {
  const { data: folders } = useFolders();
  const folderId = useUrlValue("folder");
  const folder = folders.find((entry) => entry.id === folderId) ?? folders[0];
  if (!folder) return null;
  return (
    <div className="flex flex-wrap items-start gap-4">
      <FolderTree folders={folders} current={folder} />
      <QueryBoundary key={folder.id} fallback={<FolderSkeleton />}>
        <FolderView folder={folder} folders={folders} />
      </QueryBoundary>
    </div>
  );
}

function FolderSkeleton() {
  return (
    <>
      <Card className="min-w-0 flex-[3_1_32rem]">
        <TableSkeleton rows={6} columns={5} />
      </Card>
      <Card className="min-w-0 flex-[2_1_20rem] max-md:hidden">
        <ListSkeleton rows={5} />
      </Card>
    </>
  );
}

/** Projects' folders (with their subfolders indented), then the company's. On a phone, a select. */
function FolderTree({ folders, current }: { folders: DocumentFolder[]; current: DocumentFolder }) {
  const open = (id: string) => setUrl({ folder: id, document: null });
  const tops = (scope: DocumentFolder["scope"]) =>
    folders.filter((folder) => folder.parentId === null && folder.scope === scope);
  const children = (id: string) => folders.filter((folder) => folder.parentId === id);

  const item = (folder: DocumentFolder, depth: number) => (
    <li key={folder.id}>
      <button
        type="button"
        aria-current={folder.id === current.id ? "true" : undefined}
        onClick={() => open(folder.id)}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-lg py-2 pr-3 text-left text-md transition-colors hover:bg-hover aria-[current]:bg-hover aria-[current]:font-medium",
          depth ? "pl-7" : "pl-3",
        )}
      >
        <span className="min-w-0 truncate">{folder.name}</span>
        <span className="text-sm text-ink-3 tabular-nums">{folder.count}</span>
      </button>
      {children(folder.id).length > 0 && (
        <ul>{children(folder.id).map((child) => item(child, depth + 1))}</ul>
      )}
    </li>
  );

  return (
    <>
      <div className="w-full md:hidden">
        <label className="sr-only" htmlFor="folder-picker">
          Folder
        </label>
        <Select
          id="folder-picker"
          value={current.id}
          onChange={(event) => open(event.target.value)}
        >
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folderPath(folder, folders)} ({folder.count})
            </option>
          ))}
        </Select>
      </div>
      <nav
        aria-label="Folders"
        className="flex-[1_1_14rem] rounded-xl border border-line bg-surface p-1.5 max-md:hidden md:max-w-70"
      >
        {(["project", "company"] as const).map((scope) => (
          <div key={scope}>
            <div className="px-3 pt-2.5 pb-1 text-2xs font-medium tracking-wide text-ink-3 uppercase">
              {scope === "project" ? "Projects" : "Company"}
            </div>
            <ul>{tops(scope).map((folder) => item(folder, 0))}</ul>
          </div>
        ))}
      </nav>
    </>
  );
}

function matches(document: DocumentFile, words: string[]) {
  const text = `${document.name} ${document.code}`.toLowerCase();
  return words.every((word) => text.includes(word));
}

function FolderView({ folder, folders }: { folder: DocumentFolder; folders: DocumentFolder[] }) {
  const { data: documents } = useDocuments(folder.id);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const documentId = useUrlValue("document");
  const desktop = useIsDesktop();
  const words = deferred.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = documents.filter((document) => matches(document, words));
  // A document waiting for approval first: it's what most visits are for.
  const selected =
    documents.find((document) => document.id === documentId) ??
    (desktop
      ? (documents.find((document) => document.status === "in_review") ?? documents[0])
      : undefined);
  const [sheetDocument, setSheetDocument] = useState(selected);
  if (selected && selected.id !== sheetDocument?.id) setSheetDocument(selected);
  const select = (id: string | null) => setUrl({ document: id });
  const parent = folders.find((entry) => entry.id === folder.parentId);

  return (
    <>
      <Card className="min-w-0 flex-[3_1_32rem]" aria-labelledby="folder-title">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4.5 py-3.5">
          <div className="min-w-0">
            <div className="text-sm text-ink-3">
              {folder.scope === "project" ? "Projects" : "Company"}
              {parent && ` / ${parent.name}`}
            </div>
            <h2 id="folder-title" className="text-lg font-semibold">
              {folder.name}
            </h2>
          </div>
          <InputGroup className="w-full sm:w-64">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search this folder"
              aria-label="Search this folder"
              className="[&::-webkit-search-cancel-button]:appearance-none"
            />
            {query && (
              <InputGroupAddon>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <X />
                </Button>
              </InputGroupAddon>
            )}
          </InputGroup>
        </div>

        {shown.length === 0 ? (
          <EmptyState
            icon={<FileX />}
            title={documents.length === 0 ? "Nothing here yet" : "Nothing matches"}
            description={
              documents.length === 0
                ? "Upload a file, or drop a new revision of a drawing in by its code."
                : "Try another name or code."
            }
          />
        ) : (
          <>
            <ul className="md:hidden">
              {shown.map((document) => (
                <li key={document.id} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => select(document.id)}
                    className="flex w-full items-start gap-3 px-4.5 py-3 text-left hover:bg-hover"
                  >
                    <FileType type={document.type} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="font-medium">{document.name}</span>
                      <span className="font-mono text-sm text-ink-3">
                        {document.code}
                        {document.revision && ` · ${document.revision}`}
                      </span>
                      <DocumentStatusBadge status={document.status} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {/* Narrow beside the folders and the panel, so the size goes under the code. */}
            <Table className="min-w-120 max-md:hidden">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Uploaded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((document) => {
                  const isSelected = document.id === selected?.id;
                  return (
                    <TableRow
                      key={document.id}
                      data-state={isSelected ? "selected" : undefined}
                      onClick={() => select(document.id)}
                      className="cursor-pointer"
                    >
                      <TableCell className="py-2.5">
                        <div className="flex items-center gap-3">
                          <FileType type={document.type} />
                          <div className="min-w-0">
                            <button
                              type="button"
                              aria-pressed={isSelected}
                              onClick={(event) => {
                                event.stopPropagation();
                                select(document.id);
                              }}
                              className="rounded-sm text-left font-medium"
                            >
                              {document.name}
                            </button>
                            <div className="text-sm text-ink-3">
                              <span className="font-mono">{document.code}</span> ·{" "}
                              {formatFileSize(document.size)}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-sm text-ink-2">
                        {document.revision ?? "—"}
                      </TableCell>
                      <TableCell>
                        <DocumentStatusBadge status={document.status} />
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="text-ink-2">{formatDate(document.uploadedAt, "short")}</div>
                        <div className="text-ink-3">{document.uploadedBy}</div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </>
        )}
      </Card>

      {desktop && selected && (
        <Card className="min-w-0 flex-[2_1_20rem]" aria-label={selected.name}>
          <QueryBoundary key={selected.id} fallback={<ListSkeleton rows={5} />}>
            <DocumentPanel id={selected.id} />
          </QueryBoundary>
        </Card>
      )}
      {!desktop && (
        <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && select(null)}>
          <SheetContent aria-describedby={undefined}>
            {sheetDocument && (
              <>
                <SheetHeader>
                  <SheetTitle>{sheetDocument.name}</SheetTitle>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto">
                  <QueryBoundary key={sheetDocument.id} fallback={<ListSkeleton rows={5} />}>
                    <DocumentPanel id={sheetDocument.id} showTitle={false} />
                  </QueryBoundary>
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

/**
 * The selected document: download, copy a link to it, add a revision; who
 * can see it; where its approval stands (with the decision, when it's in
 * review); and every version. Its dialogs stay mounted through a decision,
 * which changes its buttons.
 */
function DocumentPanel({ id, showTitle = true }: { id: string; showTitle?: boolean }) {
  const { data: document } = useDocument(id);
  const decide = useDocumentDecision();
  const [revising, setRevising] = useState(false);
  const [asking, setAsking] = useState(false);
  useLayoutEffect(
    () => () => {
      setRevising(false);
      setAsking(false);
    },
    [],
  );

  const copyLink = async () => {
    const url = `${window.location.origin}/documents?folder=${document.folderId}&document=${document.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied", {
        description: "Anyone with access to the project can open it.",
      });
    } catch {
      toast.error("The link wasn't copied", { description: url });
    }
  };

  const approve = () =>
    decide.mutate(
      { id: document.id, decision: "approve" },
      {
        onSuccess: (saved) =>
          toast.success(`${saved.code}${saved.revision ? ` ${saved.revision}` : ""} approved`, {
            description: saved.project ? "Issued to the site team." : undefined,
          }),
        onError: (error) =>
          toast.error(`${document.code} wasn't approved`, {
            description: error instanceof Error ? error.message : "Try again.",
          }),
      },
    );

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3 border-b border-line px-4.5 py-4">
        <div className="grid h-32 place-items-center rounded-lg border-[1.5px] border-dashed border-line-strong text-ink-3">
          <span className="flex flex-col items-center gap-2">
            <FileType type={document.type} large />
            <span className="text-sm">{formatFileSize(document.size)}</span>
          </span>
        </div>
        <div>
          <span className="font-mono text-sm text-ink-3">
            {document.code}
            {document.revision && ` · ${document.revision}`}
          </span>
          {showTitle && <h2 className="mt-0.5 text-lg font-semibold">{document.name}</h2>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" asChild>
            <a href={documentFileUrl(document.id)} download>
              <Download />
              Download
            </a>
          </Button>
          <Button size="sm" onClick={() => void copyLink()}>
            <Link2 />
            Copy link
          </Button>
          <Button size="sm" onClick={() => setRevising(true)}>
            <FilePlus2 />
            New revision
          </Button>
        </div>
      </div>

      <DescriptionList className="border-b border-line px-4.5 py-4" termWidth="6.5rem">
        <DescriptionItem label="Status">
          <DocumentStatusBadge status={document.status} />
        </DescriptionItem>
        <DescriptionItem label="Uploaded">
          {formatDateTime(document.uploadedAt)} · {document.uploadedBy}
        </DescriptionItem>
        <DescriptionItem label="Linked to">
          {document.project ? (
            <Link href={`/projects/${document.project.id}`} className="hover:underline">
              {document.project.name}
            </Link>
          ) : (
            "Company-wide"
          )}
        </DescriptionItem>
        <DescriptionItem label="Who can see">{document.access}</DescriptionItem>
      </DescriptionList>

      {document.review && <Approval document={document} />}
      {document.status === "in_review" && (
        <div className="flex flex-wrap gap-2 border-b border-line px-4.5 py-3.5">
          <Button size="sm" disabled={decide.isPending} onClick={() => setAsking(true)}>
            Request changes
          </Button>
          <Button size="sm" loading={decide.isPending} onClick={approve}>
            {!decide.isPending && <Check />}
            Approve
          </Button>
        </div>
      )}

      <section aria-labelledby={`${document.id}-versions`} className="px-4.5 py-3.5">
        <h3 id={`${document.id}-versions`} className="text-md font-semibold">
          Versions
        </h3>
        <ul className="mt-1.5">
          {document.versions.map((version, index) => (
            <li key={index} className="flex items-baseline gap-3 py-1.5 text-md">
              <span className="w-14 shrink-0 font-mono text-sm text-ink-2">
                {version.revision ?? "—"}
              </span>
              <span className="flex-1 text-ink-2">
                {version.current ? "Current" : "Earlier"} · {version.uploadedBy}
              </span>
              <span className="text-sm text-ink-3">{formatDate(version.uploadedAt, "short")}</span>
            </li>
          ))}
        </ul>
      </section>

      <UploadSheet
        open={revising}
        onOpenChange={setRevising}
        folderId={document.folderId}
        revisionOf={document}
        onUploaded={() => undefined}
      />
      <RequestChangesDialog
        document={document}
        open={asking}
        onOpenChange={setAsking}
        decide={decide}
      />
    </div>
  );
}

/** Prepared, then reviewed, then approved (or sent back with what to change). */
function Approval({ document }: { document: DocumentDetail }) {
  const review = document.review!;
  const steps = [
    {
      title: "Prepared",
      detail: `${formatDateTime(document.uploadedAt)} · ${document.uploadedBy}`,
      done: true,
    },
    {
      title:
        document.status === "in_review"
          ? `Review: ${review.reviewer.name}`
          : document.status === "changes_requested"
            ? `Changes requested: ${review.reviewer.name}`
            : `Reviewed: ${review.reviewer.name}`,
      detail:
        document.status === "in_review"
          ? `Waiting since ${formatDate(document.uploadedAt, "short")}`
          : (review.note ?? (review.decidedAt ? formatDateTime(review.decidedAt) : "")),
      done: document.status !== "in_review" && document.status !== "changes_requested",
      current: document.status === "in_review" || document.status === "changes_requested",
    },
    {
      title: document.project ? "Issued to site" : "Published",
      detail: document.status === "approved" ? "Shared with the team" : "After approval",
      done: document.status === "approved" || document.status === "superseded",
    },
  ];
  return (
    <section
      aria-labelledby={`${document.id}-approval`}
      className="border-b border-line px-4.5 py-3.5"
    >
      <h3 id={`${document.id}-approval`} className="text-md font-semibold">
        Approval
      </h3>
      <ol className="mt-2.5 flex flex-col gap-3">
        {steps.map((step) => (
          <li key={step.title} className="flex gap-3">
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full border-[1.5px]",
                step.done
                  ? "border-success bg-success text-on-primary"
                  : step.current
                    ? "border-warning"
                    : "border-line-strong",
              )}
            >
              {step.done && <Check className="size-3 stroke-3" />}
            </span>
            <div className="min-w-0">
              <div className="text-md font-medium">{step.title}</div>
              {step.detail && <div className="text-sm text-ink-3">{step.detail}</div>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
