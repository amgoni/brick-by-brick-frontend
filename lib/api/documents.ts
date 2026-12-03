import { apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  DocumentFile,
  DocumentOwnerCount,
  DocumentsInput,
  Note,
  NoteInput,
  RecordType,
  Upload,
  UploadInput,
} from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

/** POST /uploads → 201 with the upload, to attach by id. 413 over 10 MB. */
export function uploadFile(input: UploadInput) {
  return apiFetch<Upload>("/uploads", { method: "POST", body: input });
}

/** What documents are filed under: the company's, or one record's. */
export type OwnerFilter = { type: "company" } | { type: RecordType; id: string };

export interface ListDocumentsParams {
  owner?: OwnerFilter;
  /** Matches anywhere in the name. */
  q?: string;
}

/** GET /documents?ownerType=&ownerId=&q= : newest first. */
export function listDocuments({ owner, q }: ListDocumentsParams = {}, options?: Options) {
  return apiFetch<DocumentFile[]>("/documents", {
    ...options,
    query: {
      ownerType: owner?.type,
      ownerId: owner && owner.type !== "company" ? owner.id : undefined,
      q: q || undefined,
    },
  });
}

/** GET /documents/owners: everything with documents, and how many. */
export function listDocumentOwners(options?: Options) {
  return apiFetch<DocumentOwnerCount[]>("/documents/owners", options);
}

/** POST /documents → 201 with the documents the uploads became. */
export function addDocuments(input: DocumentsInput) {
  return apiFetch<DocumentFile[]>("/documents", { method: "POST", body: input });
}

/** DELETE /documents/:id → 204. It leaves any note or report it came with too. */
export function deleteDocument(id: string) {
  return apiFetch<void>(`/documents/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** GET /notes?recordType=&recordId= : newest first. */
export function listNotes(record: { type: RecordType; id: string }, options?: Options) {
  return apiFetch<Note[]>("/notes", {
    ...options,
    query: { recordType: record.type, recordId: record.id },
  });
}

/** POST /notes → 201 with the note and its attachments. */
export function addNote(input: NoteInput) {
  return apiFetch<Note>("/notes", { method: "POST", body: input });
}

/** DELETE /notes/:id → 204. 403 unless you wrote it. Its files stay in Documents. */
export function deleteNote(id: string) {
  return apiFetch<void>(`/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
}
