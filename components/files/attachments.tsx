"use client";

import { FileText, LoaderCircle, Paperclip, TriangleAlert, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { uploadFile } from "@/lib/api/documents";
import type { DocumentFile, Upload } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatFileSize } from "@/lib/format";

/*
 * Attaching files, as a chat app does: pick photos or documents and each one
 * starts uploading at once (POST /uploads); the note or report it goes with
 * is then sent with their ids. The server files them under the same record,
 * so they show up in Documents too.
 */

/** Ten megabytes: the server's limit, checked here first so nobody waits for a refusal. */
export const MAX_UPLOAD_BYTES = 10_000_000;

/** As many as a WhatsApp message carries. */
export const MAX_ATTACHMENTS = 10;

/** What the file picker offers: photos, PDFs, office documents, drawings, zips. */
export const ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.dwg,.zip,.csv,.txt,application/pdf";

/** Types a browser often leaves blank, by extension. */
const TYPE_BY_EXTENSION: Record<string, string> = {
  dwg: "application/acad",
  heic: "image/heic",
  csv: "text/csv",
};

export function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function contentTypeOf(file: File) {
  if (file.type) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return TYPE_BY_EXTENSION[extension] ?? "application/octet-stream";
}

export interface PendingFile {
  key: string;
  name: string;
  size: number;
  status: "uploading" | "ready" | "failed";
  upload?: Upload;
  error?: string;
}

/**
 * The files picked for one note or report, each uploading on its own. Send
 * `uploadIds` with the record; `uploading` says to wait; `reset` after it's sent.
 */
export function useAttachments() {
  const [files, setFiles] = useState<PendingFile[]>([]);
  const counter = useRef(0);

  const patch = (key: string, change: Partial<PendingFile>) =>
    setFiles((current) =>
      current.map((file) => (file.key === key ? { ...file, ...change } : file)),
    );

  const add = useCallback(
    (picked: Iterable<File>) => {
      const room = MAX_ATTACHMENTS - files.length;
      for (const [index, file] of [...picked].entries()) {
        const key = `file-${(counter.current += 1)}`;
        const base = { key, name: file.name, size: file.size };
        if (index >= room) {
          setFiles((current) => [
            ...current,
            { ...base, status: "failed", error: `Attach ${MAX_ATTACHMENTS} files at most.` },
          ]);
          continue;
        }
        if (file.size > MAX_UPLOAD_BYTES) {
          setFiles((current) => [
            ...current,
            { ...base, status: "failed", error: "Over 10 MB. Send a smaller copy." },
          ]);
          continue;
        }
        setFiles((current) => [...current, { ...base, status: "uploading" }]);
        readAsBase64(file)
          .then((content) =>
            uploadFile({ fileName: file.name, contentType: contentTypeOf(file), content }),
          )
          .then((upload) => patch(key, { status: "ready", upload }))
          .catch((error: unknown) =>
            patch(key, {
              status: "failed",
              error: error instanceof ApiError ? error.message : "It didn't upload. Try again.",
            }),
          );
      }
    },
    [files.length],
  );

  const remove = (key: string) => setFiles((current) => current.filter((file) => file.key !== key));
  const reset = () => setFiles([]);

  return {
    files,
    add,
    remove,
    reset,
    uploadIds: files.flatMap((file) =>
      file.status === "ready" && file.upload ? [file.upload.id] : [],
    ),
    uploading: files.some((file) => file.status === "uploading"),
    full: files.length >= MAX_ATTACHMENTS,
  };
}

export type Attachments = ReturnType<typeof useAttachments>;

/** A paperclip that opens the file picker. */
export function AttachButton({
  attachments,
  disabled,
  label = "Attach",
}: {
  attachments: Attachments;
  disabled?: boolean;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={disabled || attachments.full}
        onClick={() => input.current?.click()}
      >
        <Paperclip className="size-4" aria-hidden="true" />
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          if (event.target.files) attachments.add(event.target.files);
          event.target.value = "";
        }}
      />
    </>
  );
}

/** The files picked so far, each with how its upload is going and a way to take it off. */
export function PendingFiles({ attachments }: { attachments: Attachments }) {
  if (attachments.files.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Attached files">
      {attachments.files.map((file) => (
        <li
          key={file.key}
          className={cn(
            "flex max-w-full items-center gap-2 rounded-lg border py-1 pr-1 pl-2.5 text-sm",
            file.status === "failed" ? "border-danger text-danger" : "border-line-strong",
          )}
        >
          {file.status === "uploading" ? (
            <LoaderCircle
              className="size-3.5 shrink-0 animate-spin text-ink-3"
              aria-hidden="true"
            />
          ) : file.status === "failed" ? (
            <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <FileText className="size-3.5 shrink-0 text-ink-3" aria-hidden="true" />
          )}
          <span className="min-w-0 truncate">{file.name}</span>
          <span className={cn("shrink-0", file.status !== "failed" && "text-ink-3")}>
            {file.status === "failed"
              ? file.error
              : file.status === "uploading"
                ? "Uploading…"
                : formatFileSize(file.size)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6"
            aria-label={`Remove ${file.name}`}
            onClick={() => attachments.remove(file.key)}
          >
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

const isImage = (file: DocumentFile) => file.contentType.startsWith("image/");

/**
 * What a note or report brought in: photos as thumbnails, everything else as
 * a line with its size. Each opens in a new tab.
 */
export function AttachmentList({
  files,
  className,
}: {
  files: DocumentFile[];
  className?: string;
}) {
  if (files.length === 0) return null;
  const photos = files.filter(isImage);
  const others = files.filter((file) => !isImage(file));
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Photos">
          {photos.map((photo) => (
            <li key={photo.id}>
              <a
                href={photo.url}
                target="_blank"
                rel="noreferrer"
                className="block overflow-hidden rounded-lg border border-line focus-visible:outline-2 focus-visible:outline-ring"
              >
                {/* Thumbnails from the API, sized by the box: next/image would need its loader configured. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={photo.name}
                  loading="lazy"
                  className="size-24 bg-surface-muted object-cover"
                />
              </a>
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Documents">
          {others.map((file) => (
            <li key={file.id}>
              <a
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-2 text-sm text-accent hover:underline"
              >
                <FileText className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{file.name}</span>
                <span className="shrink-0 text-ink-3">{formatFileSize(file.size)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
