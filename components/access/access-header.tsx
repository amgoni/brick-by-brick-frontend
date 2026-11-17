"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { History, UserPlus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { TabNav, TabNavLink } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { accessQueries, useInviteUser } from "@/lib/queries/access";

export function AccessHeader() {
  const [inviting, setInviting] = useState(false);
  useLayoutEffect(() => () => setInviting(false), []);
  return (
    <>
      <PageHeader
        title="Users & roles"
        description="Each person has one role. A role grants actions per module, on all sites or only the sites someone is assigned to. Every change is logged."
        actions={
          <>
            <Button asChild>
              <Link href="/users/audit">
                <History />
                Audit log
              </Link>
            </Button>
            <Button variant="primary" onClick={() => setInviting(true)}>
              <UserPlus />
              Invite user
            </Button>
          </>
        }
      />
      <InviteSheet open={inviting} onOpenChange={setInviting} />
    </>
  );
}

const TABS = [
  { href: "/users", label: "Roles & permissions" },
  { href: "/users/people", label: "Users" },
  { href: "/users/audit", label: "Audit log" },
] as const;

export function AccessTabs() {
  const pathname = usePathname();
  return (
    <TabNav aria-label="Access sections">
      {TABS.map((tab) => (
        <TabNavLink key={tab.href} href={tab.href} active={pathname === tab.href}>
          {tab.label}
        </TabNavLink>
      ))}
    </TabNav>
  );
}

function InviteSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const invite = useInviteUser();
  return (
    <Sheet open={open} onOpenChange={(next) => (invite.isPending ? undefined : onOpenChange(next))}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Invite a user</SheetTitle>
          <SheetDescription>
            They get an email to set a password and 2-step sign-in. Their role decides what they can
            see and do.
          </SheetDescription>
        </SheetHeader>
        <QueryBoundary
          fallback={
            <SheetBody>
              <Skeleton className="h-48" />
            </SheetBody>
          }
        >
          <InviteForm invite={invite} onDone={() => onOpenChange(false)} />
        </QueryBoundary>
      </SheetContent>
    </Sheet>
  );
}

function InviteForm({
  invite,
  onDone,
}: {
  invite: ReturnType<typeof useInviteUser>;
  onDone: () => void;
}) {
  const [{ data: roles }] = useSuspenseQueries({ queries: [accessQueries.roles()] });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const role = roles.find((entry) => entry.id === roleId);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setRefusal(null);
    const found = {
      name: name.trim() ? undefined : "Enter their name.",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ? undefined
        : "Enter their email, like name@company.com.",
      roleId: roleId ? undefined : "Choose their role.",
    };
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      focusFirstInvalid(form.current ?? document);
      return;
    }
    invite.mutate(
      { name: name.trim(), email: email.trim(), roleId },
      {
        onSuccess: (user) => {
          onDone();
          toast.success(`${user.name} invited`, {
            description: `As ${user.role.name}. The invitation is in the audit log.`,
          });
        },
        onError: (error) =>
          setRefusal(error instanceof ApiError ? error.message : "Nobody was invited. Try again."),
      },
    );
  };

  const clear = (key: string) => setErrors((current) => ({ ...current, [key]: undefined }));

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <SheetBody>
        <Field label="Name" required error={errors.name}>
          <Input
            value={name}
            maxLength={80}
            onChange={(event) => {
              setName(event.target.value);
              clear("name");
            }}
          />
        </Field>
        <Field label="Email" required error={errors.email}>
          <Input
            type="email"
            value={email}
            maxLength={254}
            onChange={(event) => {
              setEmail(event.target.value);
              clear("email");
            }}
          />
        </Field>
        <Field label="Role" required error={errors.roleId} hint={role?.description}>
          <Select
            value={roleId}
            onChange={(event) => {
              setRoleId(event.target.value);
              clear("roleId");
            }}
          >
            <option value="" disabled>
              Choose a role
            </option>
            {roles.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </Select>
        </Field>
        {refusal && (
          <Alert tone="danger" role="alert" title="Nobody was invited">
            {refusal}
          </Alert>
        )}
      </SheetBody>
      <SheetFooter>
        <SheetClose asChild>
          <Button disabled={invite.isPending}>Cancel</Button>
        </SheetClose>
        <Button type="submit" variant="primary" loading={invite.isPending}>
          Send invitation
        </Button>
      </SheetFooter>
    </form>
  );
}
