import { ReportNav } from "@/components/reports/report-nav";
import { PageHeader } from "@/components/ui/page-header";

/* Every report is a page beside the same list of reports. */
export default function ReportsLayout({ children }: LayoutProps<"/reports">) {
  return (
    <>
      <PageHeader
        title="Reports"
        description="Live numbers from every module. Open one, export it, print it, or have it emailed on a schedule."
        className="print:hidden"
      />
      <div className="flex flex-wrap items-start gap-4">
        <ReportNav />
        {children}
      </div>
    </>
  );
}
