import type { Metadata } from "next";
import { ProjectDocuments } from "@/components/projects/project-files";

export const metadata: Metadata = { title: "Project documents" };

export default function ProjectDocumentsPage() {
  return <ProjectDocuments />;
}
