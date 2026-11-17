import { SettingsNav } from "@/components/settings/settings-nav";
import { PageHeader } from "@/components/ui/page-header";

/* Each section of Settings is a page beside the same list of sections. */
export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Company-wide setup. Changes apply to everyone and are recorded in the audit log."
      />
      <div className="flex flex-wrap items-start gap-4">
        <SettingsNav />
        {children}
      </div>
    </>
  );
}
