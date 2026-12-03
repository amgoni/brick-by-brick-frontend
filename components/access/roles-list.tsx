"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCount } from "@/lib/format";
import { useRoles } from "@/lib/queries/access";

/**
 * The roles, and what each can do, in words. They're fixed for now: the
 * server holds the rules, so every company gets the same sensible set.
 * Roles a company shapes itself can come once there's demand.
 */
export function RolesList() {
  return (
    <QueryBoundary
      fallback={
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-44 rounded-xl" />
          ))}
        </div>
      }
    >
      <Roles />
    </QueryBoundary>
  );
}

function Roles() {
  const { data: roles } = useRoles();
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {roles.map((role) => (
        <Card key={role.id}>
          <CardHeader>
            <CardTitle>{role.name}</CardTitle>
            <CardDescription>{role.description}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4">
            <ul className="flex flex-col gap-1.5">
              {role.can.map((line) => (
                <li key={line} className="flex gap-2 text-md">
                  <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                  {line}
                </li>
              ))}
            </ul>
            <div className="mt-auto">
              <Button size="sm" variant="ghost" asChild>
                <Link href={`/users?role=${role.id}`}>{formatCount(role.users, "user")}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
