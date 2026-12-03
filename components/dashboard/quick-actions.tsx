"use client";

import {
  ClipboardList,
  FilePlus2,
  FolderOpen,
  HardHat,
  MessageSquarePlus,
  Package,
  Plus,
  Receipt,
  ShoppingCart,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { UploadDocuments } from "@/components/documents/document-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useUiStore } from "@/store/ui.store";

/** Where the dashboard's site report box is, for "Post a site report" to jump to. */
export const REPORT_COMPOSER_ID = "post-site-report";

/**
 * The things people come to the dashboard to do, one tap away, and the pages
 * they go to most. Drawers open over the dashboard; nothing navigates away
 * that doesn't have to.
 */
export function QuickActions() {
  const openMaterialRequest = useUiStore((state) => state.openMaterialRequest);
  const openPurchaseOrder = useUiStore((state) => state.openPurchaseOrder);
  const setNewProjectOpen = useUiStore((state) => state.setNewProjectOpen);

  const postReport = () => {
    const box = document.getElementById(REPORT_COMPOSER_ID);
    box?.scrollIntoView({ behavior: "smooth", block: "center" });
    box?.querySelector("textarea")?.focus({ preventScroll: true });
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        {/* Phone: two even columns. Wider: one row that wraps. */}
        <section
          aria-label="Quick actions"
          className="grid grid-cols-2 gap-2 max-sm:*:justify-start sm:flex sm:flex-wrap"
        >
          <Button onClick={postReport}>
            <MessageSquarePlus />
            Post a site report
          </Button>
          <Button onClick={() => openMaterialRequest()}>
            <ClipboardList />
            Request materials
          </Button>
          <Button onClick={() => openPurchaseOrder()}>
            <ShoppingCart />
            Purchase order
          </Button>
          <Button asChild>
            <Link href="/invoices/new">
              <FilePlus2 />
              Invoice
            </Link>
          </Button>
          <UploadDocuments />
          <Button onClick={() => setNewProjectOpen(true)}>
            <Plus />
            Project
          </Button>
        </section>
        <nav
          aria-label="Go to"
          className="grid grid-cols-2 gap-1 border-t border-line pt-3 max-sm:*:justify-start sm:flex sm:flex-wrap sm:items-center"
        >
          <span className="col-span-full text-sm text-ink-3 sm:mr-1">Go to</span>
          <PageLink href="/projects" icon={HardHat} label="Projects" />
          <PageLink href="/inventory" icon={Package} label="Inventory" />
          <PageLink href="/invoices" icon={Receipt} label="Invoices" />
          <PageLink href="/documents" icon={FolderOpen} label="Documents" />
        </nav>
      </CardContent>
    </Card>
  );
}

function PageLink({ href, icon: Icon, label }: { href: string; icon: LucideIcon; label: string }) {
  return (
    <Button variant="ghost" size="sm" asChild>
      <Link href={href}>
        <Icon />
        {label}
      </Link>
    </Button>
  );
}
