import { AccessHeader, AccessTabs } from "@/components/access/access-header";

/* Roles, users and the audit log share this frame; each is its own page. */
export default function UsersLayout({ children }: LayoutProps<"/users">) {
  return (
    <>
      <AccessHeader />
      <AccessTabs />
      {children}
    </>
  );
}
