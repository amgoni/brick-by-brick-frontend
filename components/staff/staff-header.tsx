"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Download, UserPlus } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { AddPersonSheet } from "@/components/staff/add-person-sheet";
import { EMPLOYMENT } from "@/components/staff/staff-status";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/toast";
import type { StaffMember } from "@/lib/api/types";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import { formatCount, toISODate } from "@/lib/format";
import { findNavItem } from "@/lib/nav";
import { staffQueries } from "@/lib/queries/staff";

const EXPORT_COLUMNS: CsvColumn<StaffMember>[] = [
  { header: "Name", value: (person) => person.name },
  { header: "Role", value: (person) => person.role },
  { header: "Type", value: (person) => EMPLOYMENT[person.employment] },
  { header: "Based at", value: (person) => person.workplace.name },
  { header: "Phone", value: (person) => person.phone },
];

export function StaffHeader() {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  // The page stays mounted when it's left; the drawer shouldn't be open on return.
  useLayoutEffect(() => () => setAdding(false), []);

  // The whole directory, whichever tab is showing: it's fetched if it isn't loaded yet.
  const exportDirectory = async () => {
    setExporting(true);
    try {
      const people = await queryClient.fetchQuery(staffQueries.directory());
      downloadCsv(`staff-${toISODate(new Date())}.csv`, people, EXPORT_COLUMNS);
      toast.success(`Exported ${formatCount(people.length, "person", "people")}`);
    } catch {
      toast.error("The staff list wasn't exported", { description: "Try again in a moment." });
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Staff"
        description={findNavItem("/staff")?.description}
        actions={
          <>
            <Button loading={exporting} onClick={exportDirectory}>
              {!exporting && <Download />}
              Export
            </Button>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <UserPlus />
              Add person
            </Button>
          </>
        }
      />
      <AddPersonSheet open={adding} onOpenChange={setAdding} />
    </>
  );
}
