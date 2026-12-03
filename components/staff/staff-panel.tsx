"use client";

import Link from "next/link";
import { RecordDocuments } from "@/components/documents/document-list";
import { NotesPanel } from "@/components/notes/notes-panel";
import { EMPLOYMENT } from "@/components/staff/staff-status";
import { Avatar } from "@/components/ui/avatar";
import { DescriptionItem, DescriptionList } from "@/components/ui/description-list";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useUrlParam } from "@/hooks/use-url-param";
import type { StaffMember } from "@/lib/api/types";
import { useStaff } from "@/lib/queries/staff";

/** The URL parameter that holds the person shown: /staff?person=per_tolu. */
export const PERSON_PARAM = "person";

/**
 * One person, in a drawer over the directory: who they are and where they
 * work, and their notes and documents (contracts, certificates, IDs). The
 * person is in the URL, so the drawer can be linked to.
 */
export function StaffPanel() {
  const [personId, select] = useUrlParam(PERSON_PARAM);
  const { data: people } = useStaff();
  const person = people.find((entry) => entry.id === personId);

  return (
    <Sheet open={Boolean(person)} onOpenChange={(open) => !open && select(null)}>
      <SheetContent>{person && <PersonDetail person={person} />}</SheetContent>
    </Sheet>
  );
}

function PersonDetail({ person }: { person: StaffMember }) {
  return (
    <>
      <SheetHeader>
        <div className="flex items-center gap-3">
          <Avatar name={person.name} size="lg" />
          <div className="min-w-0">
            <SheetTitle>{person.name}</SheetTitle>
            <SheetDescription>{person.role}</SheetDescription>
          </div>
        </div>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-6">
        <DescriptionList termWidth="5.5rem">
          <DescriptionItem label="Type">{EMPLOYMENT[person.employment]}</DescriptionItem>
          <DescriptionItem label="Based at">
            {person.workplace.kind === "project" ? (
              <Link href={`/projects/${person.workplace.id}`} className="hover:underline">
                {person.workplace.name}
              </Link>
            ) : (
              person.workplace.name
            )}
          </DescriptionItem>
          <DescriptionItem label="Phone">
            {person.phone ? (
              <a
                href={`tel:${person.phone.replace(/\s/g, "")}`}
                className="tabular-nums hover:underline"
              >
                {person.phone}
              </a>
            ) : (
              "—"
            )}
          </DescriptionItem>
        </DescriptionList>

        <section aria-labelledby="person-notes" className="flex flex-col gap-3">
          <h3 id="person-notes" className="text-md font-semibold">
            Notes
          </h3>
          <NotesPanel record={{ type: "staff", id: person.id }} name={person.name} />
        </section>

        <section aria-labelledby="person-documents" className="flex flex-col gap-3">
          <h3 id="person-documents" className="text-md font-semibold">
            Documents
          </h3>
          <RecordDocuments owner={{ type: "staff", id: person.id }} name={person.name} />
        </section>
      </SheetBody>
    </>
  );
}
