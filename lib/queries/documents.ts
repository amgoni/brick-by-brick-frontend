import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  createFolder,
  decideDocument,
  getDocument,
  listDocuments,
  listFolders,
  uploadDocument,
  uploadRevision,
} from "@/lib/api/documents";
import type { DocumentDetail, UploadInput } from "@/lib/api/types";

export const documentQueries = {
  all: () => ["documents"] as const,
  folders: () =>
    queryOptions({
      queryKey: [...documentQueries.all(), "folders"],
      queryFn: ({ signal }) => listFolders({ signal }),
    }),
  list: (folderId: string) =>
    queryOptions({
      queryKey: [...documentQueries.all(), "list", folderId],
      queryFn: ({ signal }) => listDocuments(folderId, { signal }),
    }),
  detail: (id: string) =>
    queryOptions({
      queryKey: [...documentQueries.all(), "detail", id],
      queryFn: ({ signal }) => getDocument(id, { signal }),
    }),
};

export const useFolders = () => useSuspenseQuery(documentQueries.folders());
export const useDocuments = (folderId: string) => useSuspenseQuery(documentQueries.list(folderId));
export const useDocument = (id: string) => useSuspenseQuery(documentQueries.detail(id));

/**
 * Anything that changes a document answers with it in full: it replaces the
 * cached detail, and the lists and folder counts refetch.
 */
function useDocumentWrite<Variables>(
  mutationFn: (variables: Variables) => Promise<DocumentDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (document) =>
      queryClient.setQueryData(documentQueries.detail(document.id).queryKey, document),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [...documentQueries.all(), "list"] }),
        queryClient.invalidateQueries({ queryKey: documentQueries.folders().queryKey }),
      ]),
  });
}

export const useUpload = () => useDocumentWrite((input: UploadInput) => uploadDocument(input));

export const useUploadRevision = () =>
  useDocumentWrite(
    ({
      id,
      input,
    }: {
      id: string;
      input: Pick<UploadInput, "fileName" | "content" | "reviewerId">;
    }) => uploadRevision(id, input),
  );

export const useDocumentDecision = () =>
  useDocumentWrite(
    ({
      id,
      decision,
      note,
    }: {
      id: string;
      decision: "approve" | "request-changes";
      note?: string;
    }) => decideDocument(id, decision, note),
  );

export function useCreateFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createFolder,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: documentQueries.folders().queryKey }),
  });
}
