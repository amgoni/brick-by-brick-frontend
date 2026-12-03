import type { Metadata } from "next";
import { ProjectReports } from "@/components/projects/project-reports";

export const metadata: Metadata = { title: "Site reports" };

export default function ProjectReportsPage() {
  return <ProjectReports />;
}
