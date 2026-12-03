import type { Metadata } from "next";
import { ProjectNotes } from "@/components/projects/project-files";

export const metadata: Metadata = { title: "Project notes" };

export default function ProjectNotesPage() {
  return <ProjectNotes />;
}
