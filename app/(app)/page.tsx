import type { Metadata } from "next";
import { ActiveProjectsCard } from "@/components/dashboard/active-projects-card";
import { ApprovalsCard } from "@/components/dashboard/approvals-card";
import { AttentionCard } from "@/components/dashboard/attention-card";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { KpiTiles } from "@/components/dashboard/kpi-tiles";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { SiteReportsCard } from "@/components/dashboard/site-reports-card";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * A Server Component that only arranges the cards. Each card fetches its own
 * data in the browser, so the static HTML is the whole layout with skeletons
 * where the figures go, and every card fills in as its request returns.
 *
 * Kept short on purpose: what to do (quick actions), three figures, reports
 * from site, what needs you, and the active projects.
 */
export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <DashboardHeader />
      <QuickActions />
      <KpiTiles />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[2_1_37.5rem] flex-col gap-4">
          <SiteReportsCard />
        </div>
        <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4">
          <AttentionCard />
          <ApprovalsCard />
        </div>
      </div>

      <ActiveProjectsCard />
    </div>
  );
}
