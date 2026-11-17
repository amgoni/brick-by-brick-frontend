"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { MAX_UPLOAD_BYTES, readAsBase64 } from "@/components/documents/document-status";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { DocumentDetail, DocumentFolder } from "@/lib/api/types";
import { formatFileSize } from "@/lib/format";
import {
  documentQueries,
  useCreateFolder,
  useDocumentDecision,
  useUpload,
  useUploadRevision,
} from "@/lib/queries/documents";
import { peopleQueries } from "@/lib/queries/people";

const refusedWith = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

/** "Lekki Palms Residences / Drawings" */
export function folderPath(folder: DocumentFolder, folders: DocumentFolder[]): string {
  const parent = folders.find((entry) => entry.id === folder.parentId);
  return parent ? `${folderPath(parent, folders)} / ${folder.name}` : folder.name;
}

function FormSkeleton() {
  return (
    <SheetBody>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-control" />
        </div>
      ))}
    </SheetBody>
  );
}

// ---------------------------------------------------------------------------
// Uploading: a new document, or a new revision of one
// ---------------------------------------------------------------------------

interface UploadSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The folder to start in. */
  folderId: string | null;
  /** A new revision of this document, rather than a new document. */
  revisionOf?: DocumentDetail | null;
  onUploaded: (document: DocumentDetail) => void;
}

export function UploadSheet({
  open,
  onOpenChange,
  folderId,
  revisionOf,
  onUploaded,
}: UploadSheetProps) {
  const upload = useUpload();
  const revise = useUploadRevision();
  const busy = upload.isPending || revise.isPending;
  return (
    <Sheet open={open} onOpenChange={(next) => (busy ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>
            {revisionOf ? `New revision of ${revisionOf.code}` : "Upload a document"}
          </SheetTitle>
          <SheetDescription>
            {revisionOf
              ? `${revisionOf.name}, now ${revisionOf.revision ?? "unrevised"}. The server numbers the new revision; the old one is kept.`
              : "Up to 10 MB here. A code that's already in the folder makes it a new revision of that document."}
          </SheetDescription>
        </SheetHeader>
        <QueryBoundary fallback={<FormSkeleton />}>
          <UploadForm
            folderId={folderId}
            revisionOf={revisionOf ?? null}
            upload={upload}
            revise={revise}
            onDone={(document) => {
              onOpenChange(false);
              onUploaded(document);
            }}
          />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function UploadForm({
  folderId,
  revisionOf,
  upload,
  revise,
  onDone,
}: {
  folderId: string | null;
  revisionOf: DocumentDetail | null;
  upload: ReturnType<typeof useUpload>;
  revise: ReturnType<typeof useUploadRevision>;
  onDone: (document: DocumentDetail) => void;
}) {
  const [{ data: folders }, { data: people }] = useSuspenseQueries({
    queries: [documentQueries.folders(), peopleQueries.list()],
  });
  const [folder, setFolder] = useState(folderId ?? folders[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [review, setReview] = useState(Boolean(revisionOf?.review));
  const [reviewerId, setReviewerId] = useState(revisionOf?.review?.reviewer.id ?? "");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const busy = reading || upload.isPending || revise.isPending;

  const chooseFile = (chosen: File | undefined) => {
    setFile(chosen ?? null);
    setErrors((current) => ({ ...current, file: undefined }));
    // The name defaults to the file's, without its extension.
    if (chosen && !name) setName(chosen.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found: Record<string, string | undefined> = {
      file: !file
        ? "Choose the file."
        : file.size > MAX_UPLOAD_BYTES
          ? `That's ${formatFileSize(file.size)}; up to 10 MB for now.`
          : undefined,
      folder: revisionOf || folder ? undefined : "Choose a folder.",
      name: revisionOf || name.trim() ? undefined : "Enter what it is.",
      code:
        !revisionOf && code.trim() && !/^[A-Za-z0-9][A-Za-z0-9-]{1,29}$/.test(code.trim())
          ? "Use letters, numbers and dashes, like LPR-ARC-101."
          : undefined,
      reviewerId: review && !reviewerId ? "Choose who reviews it." : undefined,
    };
    if (Object.values(found).some(Boolean) || !file) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    setReading(true);
    let content: string;
    try {
      content = await readAsBase64(file);
    } catch {
      setRefusal("The file couldn't be read. Try choosing it again.");
      return;
    } finally {
      setReading(false);
    }
    const reviewer = review ? { reviewerId } : {};
    const handlers = {
      onSuccess: (saved: DocumentDetail) => {
        onDone(saved);
        toast.success(`${saved.code}${saved.revision ? ` ${saved.revision}` : ""} uploaded`, {
          description:
            saved.status === "in_review"
              ? `Sent to ${saved.review?.reviewer.name} for approval.`
              : "Filed for reference.",
        });
      },
      onError: (error: unknown) =>
        setRefusal(refusedWith(error, "Nothing was uploaded. Try again.")),
    };
    if (revisionOf) {
      revise.mutate(
        { id: revisionOf.id, input: { fileName: file.name, content, ...reviewer } },
        handlers,
      );
    } else {
      upload.mutate(
        {
          folderId: folder,
          name: name.trim(),
          fileName: file.name,
          content,
          ...(code.trim() && { code: code.trim().toUpperCase() }),
          ...reviewer,
        },
        handlers,
      );
    }
  };

  return (
    <form
      ref={form}
      onSubmit={(event) => void submit(event)}
      noValidate
      className="flex min-h-0 flex-1 flex-col"
    >
      <SheetBody>
        <Field
          label="File"
          required
          error={errors.file}
          hint={file ? `${file.name} · ${formatFileSize(file.size)}` : undefined}
        >
          <input
            type="file"
            onChange={(event) => chooseFile(event.target.files?.[0])}
            className="text-md file:mr-3 file:h-control-sm file:rounded-lg file:border file:border-line-strong file:bg-transparent file:px-3 file:text-sm file:font-medium file:text-ink"
          />
        </Field>
        {!revisionOf && (
          <>
            <Field label="Folder" required error={errors.folder}>
              <Select value={folder} onChange={(event) => setFolder(event.target.value)}>
                {folders.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {folderPath(entry, folders)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="What it is" required error={errors.name}>
              <Input
                value={name}
                maxLength={120}
                placeholder="Ground floor plan"
                onChange={(event) => {
                  setName(event.target.value);
                  setErrors((current) => ({ ...current, name: undefined }));
                }}
              />
            </Field>
            <Field
              label="Code"
              error={errors.code}
              hint="Optional. An existing code in this folder makes it a new revision; left blank, one is given."
            >
              <Input
                value={code}
                maxLength={30}
                placeholder="LPR-ARC-101"
                className="font-mono"
                onChange={(event) => {
                  setCode(event.target.value);
                  setErrors((current) => ({ ...current, code: undefined }));
                }}
              />
            </Field>
          </>
        )}
        <label className="flex items-center gap-2.5 text-md">
          <Checkbox checked={review} onCheckedChange={(checked) => setReview(checked === true)} />
          Send it for approval
        </label>
        {review && (
          <Field label="Reviewer" required error={errors.reviewerId}>
            <Select
              value={reviewerId}
              onChange={(event) => {
                setReviewerId(event.target.value);
                setErrors((current) => ({ ...current, reviewerId: undefined }));
              }}
            >
              <option value="" disabled>
                Choose who approves it
              </option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name} · {person.role}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {refusal && (
          <Alert tone="danger" role="alert" title="Nothing was uploaded">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={busy}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={busy}>
          Upload
        </Button>
      </SheetFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// A new folder
// ---------------------------------------------------------------------------

export function NewFolderDialog({
  open,
  onOpenChange,
  parentId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parentId: string | null;
  onCreated: (folder: DocumentFolder) => void;
}) {
  const create = useCreateFolder();
  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New folder</DialogTitle>
          <DialogDescription>
            Inside a project&rsquo;s folder, or one of the company&rsquo;s.
          </DialogDescription>
        </DialogHeader>
        <QueryBoundary fallback={<FormSkeleton />}>
          <FolderForm
            parentId={parentId}
            create={create}
            onDone={(folder) => {
              onOpenChange(false);
              onCreated(folder);
            }}
          />
        </QueryBoundary>
      </DialogContent>
    </Dialog>
  );
}

function FolderForm({
  parentId,
  create,
  onDone,
}: {
  parentId: string | null;
  create: ReturnType<typeof useCreateFolder>;
  onDone: (folder: DocumentFolder) => void;
}) {
  const [{ data: folders }] = useSuspenseQueries({ queries: [documentQueries.folders()] });
  // Folders go one level under a project's or the company's top-level folders.
  const tops = folders.filter((folder) => folder.parentId === null);
  const [parent, setParent] = useState(
    tops.some((folder) => folder.id === parentId)
      ? parentId!
      : (folders.find((folder) => folder.id === parentId)?.parentId ?? ""),
  );
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Name the folder.");
      return;
    }
    create.mutate(
      { name: name.trim(), ...(parent && { parentId: parent }) },
      {
        onSuccess: (folder) => {
          onDone(folder);
          toast.success(`${folder.name} folder made`);
        },
        onError: (failure) => setError(refusedWith(failure, "It wasn't made. Try again.")),
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <DialogBody>
        <Field label="Inside">
          <Select value={parent} onChange={(event) => setParent(event.target.value)}>
            <option value="">The company (top level)</option>
            {tops.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Name" required error={error ?? undefined}>
          <Input
            value={name}
            maxLength={60}
            placeholder="Snagging"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={create.isPending}>Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Make folder
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Asking for changes
// ---------------------------------------------------------------------------

export function RequestChangesDialog({
  document,
  open,
  onOpenChange,
  decide,
}: {
  document: DocumentDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  decide: ReturnType<typeof useDocumentDecision>;
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const send = () => {
    if (!note.trim()) {
      setError("Say what needs changing.");
      return;
    }
    decide.mutate(
      { id: document.id, decision: "request-changes", note: note.trim() },
      {
        onSuccess: (saved) => {
          onOpenChange(false);
          setNote("");
          toast.success(`Changes requested on ${saved.code}`);
        },
        onError: (failure) => setError(refusedWith(failure, "Nothing was sent. Try again.")),
      },
    );
  };
  return (
    <Dialog open={open} onOpenChange={(next) => !decide.isPending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request changes to {document.code}</DialogTitle>
          <DialogDescription>
            {document.name}, {document.revision ?? "unrevised"}. It goes back to{" "}
            {document.uploadedBy}.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="What needs changing" required error={error ?? undefined}>
            <Textarea
              value={note}
              maxLength={300}
              placeholder="Lap lengths at grid C don't match the schedule"
              onChange={(event) => {
                setNote(event.target.value);
                setError(null);
              }}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={decide.isPending}>Cancel</Button>
          </DialogClose>
          <Button variant="primary" loading={decide.isPending} onClick={send}>
            Request changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
