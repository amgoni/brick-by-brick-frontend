import type { DocumentFile, DocumentOwner, RecordType } from "@/lib/api/types";
import { HttpError, invalid } from "./router";
import type { Db, DocumentRecord } from "./seed";

/*
 * Files: uploads waiting to be attached, and the documents they become.
 * Every note, site report and progress update files its attachments through
 * `fileUploads`, so they all land in Documents the same way.
 */

export const RECORD_TYPES = [
  "project",
  "supplier",
  "client",
  "staff",
] as const satisfies readonly RecordType[];

/** Ten megabytes a file, decoded: a phone photo is two to five. */
export const MAX_FILE_BYTES = 10_000_000;

/** Ten files to a note or a report, as a WhatsApp message caps its photos. */
export const MAX_ATTACHMENTS = 10;

/** What can be uploaded: photos, PDFs, office documents, drawings, archives. */
export const ACCEPTED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/acad",
  "image/vnd.dwg",
  "application/zip",
  "text/csv",
  "text/plain",
]);

/** The record a document or note belongs to, with its name; a 400 if there's no such record. */
export function findRecord(
  db: Db,
  type: unknown,
  id: unknown,
): { type: RecordType; id: string; name: string } {
  if (!RECORD_TYPES.includes(type as RecordType)) {
    invalid("Say what it's for: a project, a supplier, a client or someone on the staff.");
  }
  const lists: Record<RecordType, { id: string; name: string }[]> = {
    project: db.projects,
    supplier: db.suppliers,
    client: db.clients,
    staff: db.people,
  };
  const found =
    lists[type as RecordType].find((entry) => entry.id === id) ??
    invalid("That record doesn't exist.");
  return { type: type as RecordType, id: found.id, name: found.name };
}

/** The owner as the API sends it, with the record's current name. */
function toOwner(db: Db, owner: DocumentRecord["owner"]): DocumentOwner {
  if (owner.type === "company") return { type: "company" };
  try {
    return findRecord(db, owner.type, owner.id);
  } catch {
    // The record's gone; its files stay, under the id they were filed with.
    return { ...owner, name: "Deleted record" };
  }
}

export function toDocument(db: Db, record: DocumentRecord): DocumentFile {
  return {
    id: record.id,
    name: record.name,
    contentType: record.contentType,
    size: record.size,
    owner: toOwner(db, record.owner),
    source: record.source,
    uploadedBy: record.uploadedBy,
    uploadedAt: record.uploadedAt,
    url: `/api/documents/${record.id}/file`,
  };
}

/** The files a note, report or update brought in, in the order they were attached. */
export function attachmentsOf(
  db: Db,
  kind: "note" | "site_report" | "progress_update",
  id: string,
) {
  return db.documents
    .filter(
      (record) => record.source.kind === kind && "id" in record.source && record.source.id === id,
    )
    .map((record) => toDocument(db, record));
}

/** Reads `uploadIds` from a request body: absent is none; anything else is checked. */
export function readUploadIds(db: Db, value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((id) => typeof id !== "string")) {
    invalid("Send uploadIds as a list of upload ids.");
  }
  const ids = [...new Set(value as string[])];
  if (ids.length > MAX_ATTACHMENTS) invalid(`Attach ${MAX_ATTACHMENTS} files at most.`);
  for (const id of ids) {
    if (!db.uploads.some((upload) => upload.id === id)) {
      throw new HttpError(
        400,
        "upload_missing",
        "A file didn't finish uploading, or was uploaded over a day ago. Attach it again.",
      );
    }
  }
  return ids;
}

/**
 * Turns uploads into documents, filed under `owner` and marked with where
 * they came in. Call it only once everything else in the request has been
 * checked, so a refused request leaves the uploads to try again with.
 */
export function fileUploads(
  db: Db,
  ids: string[],
  owner: DocumentRecord["owner"],
  source: DocumentRecord["source"],
  now: Date,
): DocumentRecord[] {
  const filed = ids.map((id) => {
    const upload = db.uploads.find((entry) => entry.id === id)!;
    db.sequences.document += 1;
    const record: DocumentRecord = {
      id: `doc_${db.sequences.document}`,
      name: upload.name,
      contentType: upload.contentType,
      size: upload.size,
      owner,
      source,
      uploadedBy: { id: db.currentUser.id, name: db.currentUser.name },
      uploadedAt: now.toISOString(),
      content: upload.content,
    };
    db.documents.push(record);
    return record;
  });
  db.uploads = db.uploads.filter((upload) => !ids.includes(upload.id));
  return filed;
}

/** Uploads older than a day were never attached to anything: the server drops them. */
export function dropStaleUploads(db: Db, now: Date) {
  const cutoff = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  db.uploads = db.uploads.filter((upload) => upload.uploadedAt > cutoff);
}

const escapeXml = (text: string) => text.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * A stand-in for a seeded photo, which has no content: a grey frame with the
 * file's name, so the screens built around photos have something to show.
 */
export function placeholderImage(name: string): string {
  const label = escapeXml(name.replace(/\.[a-z0-9]+$/i, ""));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <rect width="800" height="600" fill="#d9d6cf"/>
  <path d="M0 470 L230 260 L390 410 L520 300 L800 520 L800 600 L0 600 Z" fill="#c4c0b6"/>
  <circle cx="610" cy="160" r="54" fill="#e8e5de"/>
  <text x="40" y="70" font-family="Arial, sans-serif" font-size="34" fill="#5c5850">${label}</text>
  <text x="40" y="110" font-family="Arial, sans-serif" font-size="22" fill="#7a766d">Sample photo</text>
</svg>`;
}
