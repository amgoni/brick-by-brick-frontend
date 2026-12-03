"use client";

import { Ban, CircleCheck, Undo2 } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type { SupplierDetail } from "@/lib/api/types";
import { useSupplierDecision } from "@/lib/queries/suppliers";

const REASON_LIMIT = 200;

/**
 * What can be decided about a supplier now: approve one under review (the
 * server checks its documents), block an approved one (with a reason), or
 * unblock a blocked one, which puts it back under review.
 */
export function SupplierDecision({ supplier }: { supplier: SupplierDetail }) {
  const decide = useSupplierDecision();
  const [blocking, setBlocking] = useState(false);
  const [reason, setReason] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);
  // The page stays mounted when it's left; the dialog shouldn't be open on return.
  useLayoutEffect(() => () => setBlocking(false), []);

  const failed = (error: unknown) =>
    toast.error(`${supplier.name} wasn't changed`, {
      description: error instanceof ApiError ? error.message : "Something went wrong. Try again.",
    });

  const approve = () =>
    decide.mutate(
      { id: supplier.id, action: "approve" },
      { onSuccess: (updated) => toast.success(`${updated.name} approved`), onError: failed },
    );

  const unblock = () =>
    decide.mutate(
      { id: supplier.id, action: "unblock" },
      {
        onSuccess: (updated) =>
          toast.success(`${updated.name} unblocked`, { description: "It's back under review." }),
        onError: failed,
      },
    );

  const block = () => {
    if (!reason.trim()) {
      setRefusal("Say why it's blocked: buyers see it.");
      return;
    }
    setRefusal(null);
    decide.mutate(
      { id: supplier.id, action: "block", reason: reason.trim() },
      {
        onSuccess: (updated) => {
          setBlocking(false);
          setReason("");
          toast.success(`${updated.name} blocked`, { description: "It can't be sent new orders." });
        },
        onError: (error) =>
          setRefusal(error instanceof ApiError ? error.message : "It wasn't blocked. Try again."),
      },
    );
  };

  return (
    <>
      {supplier.status === "under_review" && (
        <Button size="sm" loading={decide.isPending} onClick={approve}>
          {!decide.isPending && <CircleCheck />}
          Approve
        </Button>
      )}
      {supplier.status === "blocked" && (
        <Button size="sm" loading={decide.isPending} onClick={unblock}>
          {!decide.isPending && <Undo2 />}
          Unblock
        </Button>
      )}
      {supplier.status === "approved" && (
        <Button size="sm" variant="ghost" onClick={() => setBlocking(true)}>
          <Ban />
          Block
        </Button>
      )}
      <Dialog open={blocking} onOpenChange={(open) => !decide.isPending && setBlocking(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Block {supplier.name}?</DialogTitle>
            <DialogDescription>
              It won&rsquo;t be sent new orders or asked for quotes.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Field
              label="Why"
              required
              error={refusal ?? undefined}
              hint={`Shown to buyers. ${reason.length} of ${REASON_LIMIT} characters`}
            >
              <Textarea
                value={reason}
                maxLength={REASON_LIMIT}
                placeholder="Tax clearance expired; deliveries short three times"
                onChange={(event) => {
                  setReason(event.target.value);
                  setRefusal(null);
                }}
              />
            </Field>
            <Alert tone="info">
              Orders already placed carry on. Unblocking puts it back under review.
            </Alert>
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={decide.isPending}>Cancel</Button>
            </DialogClose>
            <Button variant="danger" loading={decide.isPending} onClick={block}>
              Block supplier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
