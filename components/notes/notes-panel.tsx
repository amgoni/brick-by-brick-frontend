"use client";

import { StickyNote, Trash2 } from "lucide-react";
import { useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import {
  AttachButton,
  AttachmentList,
  PendingFiles,
  useAttachments,
} from "@/components/files/attachments";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { Note, RecordType } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { useAddNote, useDeleteNote, useNotes } from "@/lib/queries/documents";
import { useCurrentUser } from "@/lib/queries/me";

/** As long as the server takes. */
const MAX_NOTE = 2000;

interface NotesPanelProps {
  record: { type: RecordType; id: string };
  /** "Lekki Palms Residences": for the empty state and screen readers. */
  name: string;
  className?: string;
}

/**
 * Notes on one record, newest first, with a box to add one: a few words,
 * files, or both. The files are filed under the same record in Documents.
 */
export function NotesPanel({ record, name, className }: NotesPanelProps) {
  return (
    <section aria-label={`Notes on ${name}`} className={className}>
      <div className="flex flex-col gap-4">
        <NoteComposer record={record} />
        <QueryBoundary fallback={<ListSkeleton rows={3} />}>
          <NoteList record={record} name={name} />
        </QueryBoundary>
      </div>
    </section>
  );
}

function NoteComposer({ record }: { record: NotesPanelProps["record"] }) {
  const add = useAddNote();
  const attachments = useAttachments();
  const [body, setBody] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);

  const empty = !body.trim() && attachments.uploadIds.length === 0;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    if (empty || attachments.uploading) return;
    add.mutate(
      {
        recordType: record.type,
        recordId: record.id,
        ...(body.trim() && { body: body.trim() }),
        ...(attachments.uploadIds.length > 0 && { uploadIds: attachments.uploadIds }),
      },
      {
        onSuccess: () => {
          setBody("");
          attachments.reset();
        },
        onError: (error) =>
          setRefusal(
            error instanceof ApiError
              ? error.message
              : "The note wasn't saved. Check your connection and try again.",
          ),
      },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2" noValidate>
      <Textarea
        aria-label="New note"
        placeholder="Add a note…"
        rows={2}
        maxLength={MAX_NOTE}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      <PendingFiles attachments={attachments} />
      {refusal && <Alert tone="danger">{refusal}</Alert>}
      <div className="flex items-center justify-between gap-2">
        <AttachButton attachments={attachments} disabled={add.isPending} />
        <Button
          type="submit"
          size="sm"
          disabled={empty || attachments.uploading || add.isPending}
        >
          {add.isPending ? "Saving…" : attachments.uploading ? "Uploading…" : "Add note"}
        </Button>
      </div>
    </form>
  );
}

function NoteList({ record, name }: { record: NotesPanelProps["record"]; name: string }) {
  const { data: notes } = useNotes(record);
  const { data: me } = useCurrentUser();
  if (notes.length === 0) {
    return (
      <EmptyState
        icon={<StickyNote />}
        title="No notes yet"
        description={`Anything worth remembering about ${name}: calls, agreements, photos, papers.`}
      />
    );
  }
  return (
    <ol className="flex flex-col divide-y divide-line">
      {notes.map((note) => (
        <NoteItem key={note.id} note={note} mine={note.author.id === me.id} />
      ))}
    </ol>
  );
}

function NoteItem({ note, mine }: { note: Note; mine: boolean }) {
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <Avatar name={note.author.name} size="sm" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm">
            <span className="font-medium">{note.author.name}</span>{" "}
            <span className="text-ink-3">· {formatDateTime(note.createdAt)}</span>
          </p>
          {mine && <DeleteNote note={note} />}
        </div>
        {note.body && <p className="text-md whitespace-pre-wrap">{note.body}</p>}
        <AttachmentList files={note.attachments} />
      </div>
    </li>
  );
}

function DeleteNote({ note }: { note: Note }) {
  const remove = useDeleteNote();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => (remove.isPending ? undefined : setOpen(next))}>
      <Button
        variant="ghost"
        size="icon-sm"
        className="-my-1 size-7 text-ink-3"
        aria-label="Delete note"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
      </Button>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete this note?</DialogTitle>
          <DialogDescription>
            {note.attachments.length > 0
              ? "Its files stay in Documents."
              : "It can't be brought back."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={remove.isPending}>Keep it</Button>
          </DialogClose>
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(note.id, {
                onSuccess: () => {
                  setOpen(false);
                  toast.success("Note deleted");
                },
                onError: (error) =>
                  toast.error(
                    error instanceof ApiError ? error.message : "The note wasn't deleted.",
                  ),
              })
            }
          >
            {remove.isPending ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
