"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Download, UserPlus } from "lucide-react";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { AddPersonSheet } from "@/components/staff/add-person-sheet";
import { certificationState, EMPLOYMENT, PRESENCE } from "@/components/staff/staff-status";
import { Count } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { TabNav, TabNavLink } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import type { StaffMember } from "@/lib/api/types";
import { downloadCsv, type CsvColumn } from "@/lib/csv";
import { formatCount, toISODate } from "@/lib/format";
import { staffQueries, useCertifications, useTimesheets } from "@/lib/queries/staff";

const EXPORT_COLUMNS: CsvColumn<StaffMember>[] = [
  { header: "Name", value: (person) => person.name },
  { header: "Role", value: (person) => person.role },
  { header: "Type", value: (person) => EMPLOYMENT[person.employment] },
  { header: "Based at", value: (person) => person.workplace.name },
  { header: "Phone", value: (person) => person.phone },
  { header: "Today", value: (person) => PRESENCE[person.today].label },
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
        description="Your people and crews across every site and head office: staff, contract and casual."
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

const TABS = [
  { href: "/staff", label: "Directory" },
  { href: "/staff/attendance", label: "Attendance today" },
  { href: "/staff/timesheets", label: "Timesheets", waiting: "timesheets" },
  { href: "/staff/certifications", label: "Certifications", waiting: "certifications" },
] as const;

/** Each tab is a page. Timesheets counts those waiting; Certifications, those to renew. */
export function StaffTabs() {
  const pathname = usePathname();
  return (
    <TabNav aria-label="Staff sections">
      {TABS.map((tab) => (
        <TabNavLink key={tab.href} href={tab.href} active={pathname === tab.href}>
          {tab.label}
          {"waiting" in tab && (
            <QueryBoundary fallback={null} errorFallback={() => null}>
              {tab.waiting === "timesheets" ? <TimesheetsWaiting /> : <CertificatesDue />}
            </QueryBoundary>
          )}
        </TabNavLink>
      ))}
    </TabNav>
  );
}

function Waiting({ count, what }: { count: number; what: string }) {
  if (count === 0) return null;
  return (
    <>
      <Count value={count} />
      <span className="sr-only"> {what}</span>
    </>
  );
}

function TimesheetsWaiting() {
  const { data } = useTimesheets();
  return (
    <Waiting count={data.filter((sheet) => sheet.status === "pending").length} what="waiting" />
  );
}

function CertificatesDue() {
  const { data } = useCertifications();
  const now = new Date();
  return (
    <Waiting
      count={data.filter((entry) => certificationState(entry, now).attention).length}
      what="to renew"
    />
  );
}
