import {
  ContactRound,
  Folder,
  HardHat,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { WorkspaceCounts } from "@/lib/api/types";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** One line on what the section is for: page subtitles and the palette. */
  description: string;
  /** Which of the workspace counts shows beside it. */
  badge?: keyof Pick<WorkspaceCounts, "inventory">;
}

export interface NavSection {
  /** Small caps heading above the group; the first section has none. */
  label?: string;
  items: NavItem[];
}

/**
 * The sidebar. A small core on purpose: what a firm new to software needs
 * first. Everything else waits on the full-design branch (see docs/roadmap.md).
 */
export const NAV: NavSection[] = [
  {
    items: [
      {
        label: "Dashboard",
        href: "/",
        icon: LayoutDashboard,
        description: "Where things stand across every site, and what needs you today.",
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        label: "Projects & sites",
        href: "/projects",
        icon: HardHat,
        description:
          "Every project's progress, reports from site, budget and team, from groundbreaking to handover.",
      },
      {
        label: "Inventory",
        href: "/inventory",
        icon: Package,
        badge: "inventory",
        description:
          "Stock across sites and the yard, material requests from site, and purchase orders.",
      },
      {
        label: "Suppliers",
        href: "/suppliers",
        icon: Truck,
        description: "Who you buy from, with their details, notes and documents.",
      },
      {
        label: "Staff",
        href: "/staff",
        icon: Users,
        description: "Your people: who they are, what they do and where they're based.",
      },
    ],
  },
  {
    label: "Finance",
    items: [
      {
        label: "Invoices",
        href: "/invoices",
        icon: Receipt,
        description: "Valuations and other bills: what's been billed, paid and overdue.",
      },
      {
        label: "Clients",
        href: "/clients",
        icon: ContactRound,
        description: "Who you build for, with what they owe, their notes and documents.",
      },
    ],
  },
  {
    label: "Workspace",
    items: [
      {
        label: "Documents",
        href: "/documents",
        icon: Folder,
        description:
          "Every file in one place: the company's, and each project's, supplier's, client's and person's.",
      },
      {
        label: "Users & roles",
        href: "/users",
        icon: ShieldCheck,
        description: "Who can sign in, what their role lets them do, and the audit log.",
      },
      {
        label: "Settings",
        href: "/settings",
        icon: Settings,
        description: "Company details, invoicing, units of measure and notifications.",
      },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV.flatMap((section) => section.items);

export function findNavItem(href: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.href === href);
}

/** Whether `href` is the current section: exact for "/", otherwise by prefix. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
