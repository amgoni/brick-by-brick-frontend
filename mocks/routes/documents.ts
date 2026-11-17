import type { DocumentDetail, DocumentFile, DocumentFolder, Ref } from "@/lib/api/types";
import { me } from "../purchasing";
import { created, HttpError, invalid, isRecord, requiredText, type Router } from "../router";
import type { Db, DocumentRecord, FolderRecord } from "../seed";

/*
 * Documents: folders by project (and the company's), files in them, their
 * versions and their approval. Files travel as base64 in this stand-in; the
 * real API will store them in object storage and hand out signed URLs.
 */

/** Ten megabytes, decoded. */
const MAX_BYTES = 10_000_000;

const CONTENT_TYPES: Record<string, string> = {
  PDF: "application/pdf",
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  DWG: "application/acad",
  ZIP: "application/zip",
  PNG: "image/png",
  JPG: "image/jpeg",
  JPEG: "image/jpeg",
  CSV: "text/csv",
  TXT: "text/plain",
};

function findFolder(db: Db, id: unknown): FolderRecord {
  const folder = db.folders.find((entry) => entry.id === id);
  if (!folder) throw new HttpError(404, "not_found", "There's no folder with that id.");
  return folder;
}

function findDocument(db: Db, id: string | undefined): DocumentRecord {
  const document = db.documents.find((entry) => entry.id === id);
  if (!document) throw new HttpError(404, "not_found", "There's no document with that id.");
  return document;
}

/** The folder and every folder under it. */
function within(db: Db, folderId: string): Set<string> {
  const ids = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of db.folders) {
      if (folder.parentId && ids.has(folder.parentId) && !ids.has(folder.id)) {
        ids.add(folder.id);
        grew = true;
      }
    }
  }
  return ids;
}

function toFolder(db: Db, folder: FolderRecord): DocumentFolder {
  const project = db.projects.find((entry) => entry.id === folder.projectId);
  const ids = within(db, folder.id);
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    scope: folder.scope,
    project: project ? { id: project.id, name: project.name } : null,
    count: db.documents.filter((document) => ids.has(document.folderId)).length,
  };
}

function toFile(document: DocumentRecord): DocumentFile {
  const current = document.versions[0]!;
  return {
    id: document.id,
    folderId: document.folderId,
    code: document.code,
    name: document.name,
    type: document.type,
    revision: current.revision,
    status: document.status,
    size: current.size,
    uploadedAt: current.uploadedAt,
    uploadedBy: current.uploadedBy,
  };
}

function toDetail(db: Db, document: DocumentRecord): DocumentDetail {
  const folder = db.folders.find((entry) => entry.id === document.folderId)!;
  const project = db.projects.find((entry) => entry.id === folder.projectId);
  return {
    ...toFile(document),
    folder: { id: folder.id, name: folder.name },
    project: project ? { id: project.id, name: project.name } : null,
    access: project ? `${project.name} team, Directors` : "Everyone in the company",
    review: document.review,
    versions: document.versions.map((version, index) => ({
      revision: version.revision,
      uploadedAt: version.uploadedAt,
      uploadedBy: version.uploadedBy,
      size: version.size,
      current: index === 0,
    })),
  };
}

/** Rev D → Rev E, v4 → v5, Draft 2 → Draft 3; anything else starts again at v2. */
export function nextRevision(revision: string | null): string {
  const letter = revision?.match(/^Rev ([A-Y])$/)?.[1];
  if (letter) return `Rev ${String.fromCharCode(letter.charCodeAt(0) + 1)}`;
  const numbered = revision?.match(/^(v|Draft )(\d+)$/);
  if (numbered) return `${numbered[1]}${Number(numbered[2]) + 1}`;
  return "v2";
}

/** Reads a file sent as base64: its type from its name, and its size once decoded. */
function readFile(body: Record<string, unknown>) {
  const fileName = requiredText(body.fileName, "the file", 200);
  const type = fileName.includes(".") ? fileName.split(".").pop()!.toUpperCase() : "FILE";
  if (typeof body.content !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(body.content)) {
    invalid("Send the file's content as base64.");
  }
  const size =
    Math.floor((body.content.length * 3) / 4) - (body.content.match(/=+$/)?.[0].length ?? 0);
  if (size === 0) invalid("That file is empty.");
  if (size > MAX_BYTES) invalid("Upload files up to 10 MB here; bigger ones wait on file storage.");
  return { type, size, content: body.content };
}

function readReviewer(db: Db, id: unknown): Ref | null {
  if (id === undefined) return null;
  const person = db.people.find((entry) => entry.id === id) ?? invalid("Choose who reviews it.");
  return { id: person.id, name: person.name };
}

/** Adds a version on top, and sends it for review or files it for reference. */
function addVersion(
  db: Db,
  document: DocumentRecord,
  file: ReturnType<typeof readFile>,
  reviewer: Ref | null,
  now: Date,
) {
  document.versions.unshift({
    revision: nextRevision(document.versions[0]?.revision ?? null),
    uploadedAt: now.toISOString(),
    uploadedBy: me(db).name,
    size: file.size,
    content: file.content,
  });
  document.type = file.type;
  document.status = reviewer ? "in_review" : "reference";
  document.review = reviewer && { reviewer, decidedAt: null, note: null };
}

export function registerDocumentRoutes(router: Router) {
  router.get("/folders", ({ db }) => db.folders.map((folder) => toFolder(db, folder)));

  router.post("/folders", ({ db, body }) => {
    if (!isRecord(body)) invalid("Send the folder as a JSON object.");
    const name = requiredText(body.name, "the folder's name", 60);
    const parent = body.parentId === undefined ? null : findFolder(db, body.parentId);
    const taken = db.folders.find(
      (entry) =>
        entry.parentId === (parent?.id ?? null) && entry.name.toLowerCase() === name.toLowerCase(),
    );
    if (taken)
      throw new HttpError(
        409,
        "already_exists",
        `There's already a folder called ${taken.name} there.`,
      );
    db.sequences.folder += 1;
    const folder: FolderRecord = {
      id: `fld_${db.sequences.folder}`,
      name,
      parentId: parent?.id ?? null,
      scope: parent?.scope ?? "company",
      projectId: parent?.projectId ?? null,
    };
    db.folders.push(folder);
    return created(toFolder(db, folder), `/folders/${folder.id}`);
  });

  // A folder's documents and its subfolders', by code: a project's folder shows everything filed for it.
  router.get("/documents", ({ db, query }) => {
    const folder = findFolder(db, query.get("folderId"));
    const ids = within(db, folder.id);
    return db.documents
      .filter((document) => ids.has(document.folderId))
      .sort((a, b) => a.code.localeCompare(b.code))
      .map(toFile);
  });

  router.get("/documents/:id", ({ db, params }) => toDetail(db, findDocument(db, params.id)));

  /*
   * The current version's file. The seeded documents have no content, so
   * they come back as a short text stand-in.
   */
  router.get("/documents/:id/file", ({ db, params }) => {
    const document = findDocument(db, params.id);
    const current = document.versions[0]!;
    const base = `${document.code}${current.revision ? `-${current.revision.replace(/\s+/g, "")}` : ""}`;
    if (current.content === null) {
      return new Response(
        `${document.code} ${current.revision ?? ""}: ${document.name}\r\n\r\nThis is a stand-in: the demo data has no real files. Uploaded ones download as they were sent.\r\n`,
        {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition": `attachment; filename="${base}.txt"`,
          },
        },
      );
    }
    return new Response(Buffer.from(current.content, "base64"), {
      headers: {
        "Content-Type": CONTENT_TYPES[document.type] ?? "application/octet-stream",
        "Content-Disposition": `attachment; filename="${base}.${document.type.toLowerCase()}"`,
      },
    });
  });

  /*
   * An upload. With a code that's already in the folder it's a new revision
   * of that document (the server works out the next one); otherwise a new
   * document, given a code if it hasn't one.
   */
  router.post("/documents", ({ db, body, now }) => {
    if (!isRecord(body)) invalid("Send the upload as a JSON object.");
    const folder = findFolder(db, body.folderId);
    const name = requiredText(body.name, "the document's name", 120);
    const file = readFile(body);
    const reviewer = readReviewer(db, body.reviewerId);
    let code: string | null = null;
    if (body.code !== undefined) {
      code = requiredText(body.code, "the code", 30).toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9-]{1,29}$/.test(code))
        invalid("Use letters, numbers and dashes in the code, like LPR-ARC-101.");
    }

    const existing =
      code && db.documents.find((entry) => entry.folderId === folder.id && entry.code === code);
    if (existing) {
      addVersion(db, existing, file, reviewer, now);
      return toDetail(db, existing);
    }

    db.sequences.document += 1;
    const project = db.projects.find((entry) => entry.id === folder.projectId);
    const document: DocumentRecord = {
      id: `doc_${db.sequences.document}`,
      folderId: folder.id,
      code:
        code ?? `${project?.code ?? "BBB"}-DOC-${String(db.sequences.document).padStart(3, "0")}`,
      name,
      type: file.type,
      status: reviewer ? "in_review" : "reference",
      review: reviewer && { reviewer, decidedAt: null, note: null },
      versions: [
        {
          revision: null,
          uploadedAt: now.toISOString(),
          uploadedBy: me(db).name,
          size: file.size,
          content: file.content,
        },
      ],
    };
    db.documents.push(document);
    return created(toDetail(db, document), `/documents/${document.id}`);
  });

  router.post("/documents/:id/revisions", ({ db, params, body, now }) => {
    const document = findDocument(db, params.id);
    if (!isRecord(body)) invalid("Send the revision as a JSON object.");
    addVersion(db, document, readFile(body), readReviewer(db, body.reviewerId), now);
    return toDetail(db, document);
  });

  /*
   * Approving or asking for changes: a decision on a document in review
   * (409 otherwise). An approved drawing is issued to site.
   */
  router.post("/documents/:id/approve", ({ db, params, now }) => {
    const document = findDocument(db, params.id);
    if (document.status !== "in_review" || !document.review) {
      throw new HttpError(409, "not_in_review", `${document.code} isn't waiting for approval.`);
    }
    document.status = "approved";
    document.review = { ...document.review, decidedAt: now.toISOString(), note: null };
    return toDetail(db, document);
  });

  router.post("/documents/:id/request-changes", ({ db, params, body, now }) => {
    const document = findDocument(db, params.id);
    if (document.status !== "in_review" || !document.review) {
      throw new HttpError(409, "not_in_review", `${document.code} isn't waiting for approval.`);
    }
    if (!isRecord(body)) invalid("Send the changes as a JSON object.");
    document.status = "changes_requested";
    document.review = {
      ...document.review,
      decidedAt: now.toISOString(),
      note: requiredText(body.note, "what needs changing", 300),
    };
    return toDetail(db, document);
  });
}
