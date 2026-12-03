import type { DocumentOwnerCount, Note, RecordType, Upload } from "@/lib/api/types";
import {
  ACCEPTED_TYPES,
  attachmentsOf,
  dropStaleUploads,
  fileUploads,
  findRecord,
  MAX_FILE_BYTES,
  placeholderImage,
  readUploadIds,
  RECORD_TYPES,
  toDocument,
} from "../files";
import { me } from "../purchasing";
import { created, HttpError, invalid, isRecord, optionalText, type Router } from "../router";
import type { Db, DocumentRecord, NoteRecord } from "../seed";

/*
 * Files, documents and notes.
 *
 * A file is uploaded on its own first (POST /uploads) and then attached to
 * whatever it goes with: a note, a site report, a progress update, or
 * Documents directly. Whatever it's attached to, it becomes a document filed
 * under the same record. Files travel as base64 in this stand-in; the real
 * API will hand out an upload URL to object storage instead.
 */

const OWNER_ORDER: Record<DocumentOwnerCount["owner"]["type"], number> = {
  company: 0,
  project: 1,
  supplier: 2,
  client: 3,
  staff: 4,
};

function findDocument(db: Db, id: string | undefined): DocumentRecord {
  const document = db.documents.find((entry) => entry.id === id);
  if (!document) throw new HttpError(404, "not_found", "There's no document with that id.");
  return document;
}

const sameOwner = (owner: DocumentRecord["owner"], type: string, id: string | null) =>
  owner.type === type && (owner.type === "company" || owner.id === id);

function toNote(db: Db, note: NoteRecord): Note {
  return { ...note, attachments: attachmentsOf(db, "note", note.id) };
}

export function registerDocumentRoutes(router: Router) {
  /*
   * One file, as base64. It waits here until something attaches it; one
   * that's never attached is dropped after a day.
   */
  router.post("/uploads", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the file as a JSON object.");
    dropStaleUploads(db, now);
    const name = typeof body.fileName === "string" ? body.fileName.trim() : "";
    if (!name) invalid("Send the file's name.");
    if (name.length > 160) invalid("Keep the file's name to 160 characters.");
    const contentType = typeof body.contentType === "string" ? body.contentType : "";
    if (!ACCEPTED_TYPES.has(contentType)) {
      invalid(
        `${name} isn't a kind of file that can be uploaded: photos, PDFs, office documents, drawings and zips can.`,
      );
    }
    if (typeof body.content !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(body.content)) {
      invalid("Send the file's content as base64.");
    }
    const size = Buffer.from(body.content, "base64").length;
    if (size === 0) invalid(`${name} is empty.`);
    if (size > MAX_FILE_BYTES) {
      throw new HttpError(413, "too_large", `${name} is over 10 MB. Send a smaller copy.`);
    }
    db.sequences.upload += 1;
    const upload: Upload = { id: `upl_${db.sequences.upload}`, name, contentType, size };
    db.uploads.push({ ...upload, content: body.content, uploadedAt: now.toISOString() });
    return created(upload, `/uploads/${upload.id}`);
  });

  // Everything that has documents, and how many: the company's first, then by record.
  router.get("/documents/owners", ({ db }): DocumentOwnerCount[] => {
    const counts = new Map<string, DocumentOwnerCount>();
    for (const record of db.documents) {
      const key =
        record.owner.type === "company" ? "company" : `${record.owner.type}:${record.owner.id}`;
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { owner: toDocument(db, record).owner, count: 1 });
    }
    const name = (entry: DocumentOwnerCount) => ("name" in entry.owner ? entry.owner.name : "");
    return [...counts.values()].sort(
      (a, b) =>
        OWNER_ORDER[a.owner.type] - OWNER_ORDER[b.owner.type] || name(a).localeCompare(name(b)),
    );
  });

  /*
   * Newest first. Filtered by what they're filed under (ownerType, and
   * ownerId unless it's the company's) and by a search on the name.
   */
  router.get("/documents", ({ db, query }) => {
    const type = query.get("ownerType");
    const id = query.get("ownerId");
    if (type && type !== "company" && !RECORD_TYPES.includes(type as RecordType)) {
      invalid("ownerType must be company, project, supplier, client or staff.");
    }
    const search = query.get("q")?.trim().toLowerCase();
    return db.documents
      .filter((record) => !type || sameOwner(record.owner, type, id))
      .filter((record) => !search || record.name.toLowerCase().includes(search))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .map((record) => toDocument(db, record));
  });

  // Files uploaded straight to Documents, under the company or a record.
  router.post("/documents", ({ db, body, now }) => {
    if (!isRecord(body) || !isRecord(body.owner)) invalid("Say what the files are for.");
    const owner: DocumentRecord["owner"] =
      body.owner.type === "company"
        ? { type: "company" }
        : (({ type, id }) => ({ type, id }))(findRecord(db, body.owner.type, body.owner.id));
    const ids = readUploadIds(db, body.uploadIds);
    if (ids.length === 0) invalid("Choose at least one file.");
    const filed = fileUploads(db, ids, owner, { kind: "upload" }, now);
    return created(
      filed.map((record) => toDocument(db, record)),
      `/documents?ownerType=${owner.type}${owner.type === "company" ? "" : `&ownerId=${owner.id}`}`,
    );
  });

  /*
   * The file itself. Seeded documents have no content, so a photo comes back
   * as a stand-in picture and anything else as a short text file.
   */
  router.get("/documents/:id/file", ({ db, params }) => {
    const document = findDocument(db, params.id);
    const disposition = `inline; filename*=UTF-8''${encodeURIComponent(document.name)}`;
    if (document.content === null) {
      if (document.contentType.startsWith("image/")) {
        return new Response(placeholderImage(document.name), {
          headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, max-age=3600" },
        });
      }
      return new Response(
        `${document.name}\r\n\r\nThis is a stand-in: the demo data has no real files. Uploaded ones come back as they were sent.\r\n`,
        {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${document.name}.txt`)}`,
          },
        },
      );
    }
    return new Response(Buffer.from(document.content, "base64"), {
      headers: {
        "Content-Type": document.contentType,
        "Content-Disposition": disposition,
        "Cache-Control": "private, max-age=3600",
      },
    });
  });

  // Gone from Documents, and from the note or report it came with.
  router.delete("/documents/:id", ({ db, params, now }) => {
    const document = findDocument(db, params.id);
    db.documents = db.documents.filter((entry) => entry !== document);
    db.sequences.audit += 1;
    db.audit.push({
      id: `aud_${String(db.sequences.audit).padStart(4, "0")}`,
      at: now.toISOString(),
      actor: db.currentUser.name,
      action: `deleted the document ${document.name}`,
      detail: null,
      kind: "record",
    });
  });

  // A record's notes, newest first.
  router.get("/notes", ({ db, query }) => {
    const record = findRecord(db, query.get("recordType"), query.get("recordId"));
    return db.notes
      .filter((note) => note.record.type === record.type && note.record.id === record.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((note) => toNote(db, note));
  });

  // A note needs words, a file or both. Its files are filed under the same record.
  router.post("/notes", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the note as a JSON object.");
    const record = findRecord(db, body.recordType, body.recordId);
    const text = optionalText(body.body, "The note", 2000) ?? "";
    const ids = readUploadIds(db, body.uploadIds);
    if (!text && ids.length === 0) invalid("Write something or attach a file.");
    db.sequences.note += 1;
    const note: NoteRecord = {
      id: `note_${String(db.sequences.note).padStart(3, "0")}`,
      record: { type: record.type, id: record.id },
      body: text,
      author: me(db),
      createdAt: now.toISOString(),
    };
    db.notes.push(note);
    fileUploads(db, ids, note.record, { kind: "note", id: note.id }, now);
    return created(toNote(db, note), `/notes/${note.id}`);
  });

  // Only whoever wrote a note can delete it. Its files stay in Documents.
  router.delete("/notes/:id", ({ db, params }) => {
    const note = db.notes.find((entry) => entry.id === params.id);
    if (!note) throw new HttpError(404, "not_found", "There's no note with that id.");
    if (note.author.id !== db.currentUser.id) {
      throw new HttpError(403, "not_yours", "Only the person who wrote a note can delete it.");
    }
    db.notes = db.notes.filter((entry) => entry !== note);
  });
}
