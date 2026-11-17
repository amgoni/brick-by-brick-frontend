import type { Metadata } from "next";
import { NotificationSettings } from "@/components/settings/settings-sections";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return <NotificationSettings />;
}
