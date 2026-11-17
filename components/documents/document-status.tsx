import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { DocumentStatus } from "@/lib/api/types";
import { cn } from "@/lib/cn";

export const DOCUMENT_STATUS: Record<DocumentStatus, { label: string; tone: BadgeTone }> = {
  approved: { label: "Approved", tone: "success" },
  in_review: { label: "In review", tone: "warning" },
  changes_requested: { label: "Changes requested", tone: "danger" },
  superseded: { label: "Superseded", tone: "neutral" },
  reference: { label: "For reference", tone: "info" },
};

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return <Badge tone={DOCUMENT_STATUS[status].tone}>{DOCUMENT_STATUS[status].label}</Badge>;
}

/** The file's type as a small page with its extension: PDF, DWG, XLSX. */
export function FileType({ type, large = false }: { type: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-[4px] border border-line-strong font-mono font-semibold text-ink-2",
        large ? "h-12 w-10 text-2xs" : "h-8 w-7 text-[0.5625rem]",
      )}
    >
      {type.slice(0, 4)}
    </span>
  );
}

/** A file read in the browser, as the base64 the upload endpoint takes. */
export function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Ten megabytes: the stand-in's limit until there's file storage. */
export const MAX_UPLOAD_BYTES = 10_000_000;
