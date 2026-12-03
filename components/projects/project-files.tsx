"use client";

import { QueryBoundary } from "@/components/data/query-boundary";
import { RecordDocuments } from "@/components/documents/document-list";
import { NotesPanel } from "@/components/notes/notes-panel";
import { useProjectId } from "@/components/projects/project-link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { useProject } from "@/lib/queries/projects";

/** A project's notes: agreements, calls, things to remember, with files. */
export function ProjectNotes() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Notes</CardTitle>
        <CardDescription>Calls, agreements and anything else worth keeping</CardDescription>
      </CardHeader>
      <CardContent>
        <QueryBoundary fallback={<ListSkeleton rows={3} />}>
          <Notes />
        </QueryBoundary>
      </CardContent>
    </Card>
  );
}

function Notes() {
  const { data: project } = useProject(useProjectId());
  return <NotesPanel record={{ type: "project", id: project.id }} name={project.name} />;
}

/** Every file filed under the project: uploaded here, or from its notes and reports. */
export function ProjectDocuments() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Documents</CardTitle>
        <CardDescription>Drawings, contracts, permits and photos from site</CardDescription>
      </CardHeader>
      <CardContent>
        <QueryBoundary fallback={<ListSkeleton rows={4} />}>
          <Documents />
        </QueryBoundary>
      </CardContent>
    </Card>
  );
}

function Documents() {
  const { data: project } = useProject(useProjectId());
  return <RecordDocuments owner={{ type: "project", id: project.id }} name={project.name} />;
}
