import { API_BASE, apiFetch, type ApiRequest } from "@/lib/api/client";
import type {
  DocumentDetail,
  DocumentFile,
  DocumentFolder,
  FolderInput,
  UploadInput,
} from "@/lib/api/types";

type Options = Pick<ApiRequest, "signal">;

const path = (id: string) => `/documents/${encodeURIComponent(id)}`;

/** GET /folders: every folder, each with how many documents are in it and under it. */
export function listFolders(options?: Options) {
  return apiFetch<DocumentFolder[]>("/folders", options);
}

/** POST /folders → 201 with the folder. 409 if the name's taken there. */
export function createFolder(input: FolderInput) {
  return apiFetch<DocumentFolder>("/folders", { method: "POST", body: input });
}

/** GET /documents?folderId= : the folder's documents and its subfolders', by code. */
export function listDocuments(folderId: string, options?: Options) {
  return apiFetch<DocumentFile[]>("/documents", { ...options, query: { folderId } });
}

/** GET /documents/:id: with its review and its versions. */
export function getDocument(id: string, options?: Options) {
  return apiFetch<DocumentDetail>(path(id), options);
}

/** GET /documents/:id/file: the current version, as a download. A link, not a fetch. */
export function documentFileUrl(id: string) {
  return `${API_BASE}${path(id)}/file`;
}

/** POST /documents → 201 with a new document, or 200 with a new revision of one (same code). */
export function uploadDocument(input: UploadInput) {
  return apiFetch<DocumentDetail>("/documents", { method: "POST", body: input });
}

/** POST /documents/:id/revisions → the document, its new revision on top. */
export function uploadRevision(
  id: string,
  input: Pick<UploadInput, "fileName" | "content" | "reviewerId">,
) {
  return apiFetch<DocumentDetail>(`${path(id)}/revisions`, { method: "POST", body: input });
}

/** POST /documents/:id/approve, or /request-changes with a note. 409 unless it's in review. */
export function decideDocument(id: string, decision: "approve" | "request-changes", note?: string) {
  return apiFetch<DocumentDetail>(`${path(id)}/${decision}`, {
    method: "POST",
    ...(decision === "request-changes" && { body: { note } }),
  });
}
