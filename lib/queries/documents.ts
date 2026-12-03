import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  addDocuments,
  addNote,
  deleteDocument,
  deleteNote,
  listDocumentOwners,
  listDocuments,
  listNotes,
  type ListDocumentsParams,
} from "@/lib/api/documents";
import type { RecordType } from "@/lib/api/types";

export const documentQueries = {
  all: () => ["documents"] as const,
  owners: () =>
    queryOptions({
      queryKey: [...documentQueries.all(), "owners"],
      queryFn: ({ signal }) => listDocumentOwners({ signal }),
    }),
  list: (params: ListDocumentsParams = {}) =>
    queryOptions({
      queryKey: [...documentQueries.all(), "list", params],
      queryFn: ({ signal }) => listDocuments(params, { signal }),
    }),
};

export const noteQueries = {
  all: () => ["notes"] as const,
  list: (record: { type: RecordType; id: string }) =>
    queryOptions({
      queryKey: [...noteQueries.all(), record.type, record.id],
      queryFn: ({ signal }) => listNotes(record, { signal }),
    }),
};

export const useDocumentOwners = () => useSuspenseQuery(documentQueries.owners());
export const useDocuments = (params: ListDocumentsParams = {}) =>
  useSuspenseQuery(documentQueries.list(params));
export const useNotes = (record: { type: RecordType; id: string }) =>
  useSuspenseQuery(noteQueries.list(record));

/** Anything that adds or removes a file changes the lists and their counts. */
function useRefreshDocuments() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: documentQueries.all() });
}

export function useAddDocuments() {
  const refresh = useRefreshDocuments();
  return useMutation({ mutationFn: addDocuments, onSettled: refresh });
}

/**
 * A deleted document also leaves the note or report it came with, so those
 * refetch too.
 */
export function useDeleteDocument() {
  const queryClient = useQueryClient();
  const refresh = useRefreshDocuments();
  return useMutation({
    mutationFn: deleteDocument,
    onSettled: () =>
      Promise.all([
        refresh(),
        queryClient.invalidateQueries({ queryKey: noteQueries.all() }),
        // Site reports and progress updates live under their project.
        queryClient.invalidateQueries({ queryKey: ["projects"] }),
      ]),
  });
}

export function useAddNote() {
  const queryClient = useQueryClient();
  const refresh = useRefreshDocuments();
  return useMutation({
    mutationFn: addNote,
    onSuccess: (note) =>
      queryClient.invalidateQueries({ queryKey: noteQueries.list(note.record).queryKey }),
    onSettled: refresh,
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteNote,
    onSettled: () => queryClient.invalidateQueries({ queryKey: noteQueries.all() }),
  });
}
