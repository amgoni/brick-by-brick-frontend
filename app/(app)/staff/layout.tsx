import { StaffHeader, StaffTabs } from "@/components/staff/staff-header";

/*
 * The four tabs of Staff share this frame. Each is its own page, so the
 * dashboard's Timesheets can link straight to the ones waiting.
 */
export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <>
      <StaffHeader />
      <StaffTabs />
      {children}
    </>
  );
}
