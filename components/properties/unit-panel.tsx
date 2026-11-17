"use client";

import { FileText, HandCoins, Receipt, Undo2, UserRound } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { UnitStatusBadge, unitPrice } from "@/components/properties/property-status";
import { ReleaseDialog, ReserveDialog } from "@/components/properties/unit-forms";
import { Button } from "@/components/ui/button";
import { DescriptionItem, DescriptionList } from "@/components/ui/description-list";
import { Progress } from "@/components/ui/progress";
import type { Development, PropertyUnit } from "@/lib/api/types";
import {
  daysBetween,
  formatCount,
  formatDate,
  formatMoney,
  formatMonthYearShort,
  formatPercent,
} from "@/lib/format";
import { useUnitAction } from "@/lib/queries/properties";

interface UnitPanelProps {
  development: Development;
  unit: PropertyUnit;
  onSell: (unit: PropertyUnit) => void;
  showTitle?: boolean;
}

/**
 * The selected unit: what it is, who holds it, how they're paying, and what
 * can happen next. Its dialogs stay mounted whatever the status, so the
 * answer to a reservation lands even though it changes the buttons.
 */
export function UnitPanel({ development, unit, onSell, showTitle = true }: UnitPanelProps) {
  const action = useUnitAction();
  const [reserving, setReserving] = useState(false);
  const [releasing, setReleasing] = useState(false);
  useLayoutEffect(
    () => () => {
      setReserving(false);
      setReleasing(false);
    },
    [],
  );
  const now = new Date();
  const holder = unit.status === "leased" ? "Tenant" : "Buyer";

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2 border-b border-line px-4.5 py-4">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-sm text-ink-3">
            {development.code} · {unit.code}
          </span>
          <UnitStatusBadge status={unit.status} />
        </div>
        {showTitle && <h2 className="text-xl font-semibold">{unit.type}</h2>}
        <p className="text-4xl font-semibold">
          {unit.lease ? (
            <>
              {formatMoney(unit.lease.rent)}
              <span className="text-md font-medium text-ink-3"> a year</span>
            </>
          ) : (
            formatMoney(unitPrice(unit))
          )}
        </p>
        {unit.sale && unit.sale.price !== unit.listPrice && (
          <p className="text-sm text-ink-3">List price {formatMoney(unit.listPrice)}</p>
        )}
      </div>

      <DescriptionList className="border-b border-line px-4.5 py-4" termWidth="5.5rem">
        <DescriptionItem label="Size">{unit.size}</DescriptionItem>
        <DescriptionItem label="Location">{unit.location}</DescriptionItem>
        <DescriptionItem label={holder}>
          {unit.client ? (
            <Link href={`/clients?client=${unit.client.id}`} className="hover:underline">
              {unit.client.name}
            </Link>
          ) : (
            "—"
          )}
        </DescriptionItem>
        <DescriptionItem label="Agent">{unit.agent?.name ?? "Unassigned"}</DescriptionItem>
      </DescriptionList>

      {unit.sale && (
        <PlanSection
          title={`Payment plan · ${unit.sale.instalments === 1 ? "one payment" : `${unit.sale.instalments} instalments`}`}
          ratio={unit.sale.price > 0 ? unit.sale.paid / unit.sale.price : 0}
          note={`${formatMoney(unit.sale.paid)} paid of ${formatMoney(unit.sale.price)} · sold ${formatDate(unit.sale.soldOn)}`}
        />
      )}
      {unit.reservation && (
        <PlanSection
          title="Reservation"
          ratio={unit.listPrice > 0 ? unit.reservation.fee / unit.listPrice : 0}
          note={`${formatMoney(unit.reservation.fee)} fee received · lapses ${formatDate(unit.reservation.until)} (${formatCount(Math.max(0, daysBetween(now, unit.reservation.until)), "day")}) unless it's sold`}
        />
      )}
      {unit.lease && (
        <PlanSection
          title="Lease"
          note={`Rent paid to ${formatMonthYearShort(unit.lease.paidTo)} · renews ${formatDate(unit.lease.renewsOn)}`}
        />
      )}

      <div className="flex flex-wrap gap-2 px-4.5 py-4">
        {unit.status === "available" && (
          <>
            <Button size="sm" onClick={() => setReserving(true)}>
              <HandCoins />
              Reserve for a buyer
            </Button>
            <Button size="sm" onClick={() => onSell(unit)}>
              <FileText />
              Record sale
            </Button>
          </>
        )}
        {unit.status === "reserved" && (
          <>
            <Button size="sm" onClick={() => onSell(unit)}>
              <FileText />
              Convert to sale
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReleasing(true)}>
              <Undo2 />
              Release
            </Button>
          </>
        )}
        {(unit.status === "sold" || unit.status === "leased") && unit.client && (
          <>
            <Button size="sm" asChild>
              <Link href={`/invoices/new?client=${unit.client.id}`}>
                <Receipt />
                {unit.status === "leased" ? "Invoice rent" : "Invoice next instalment"}
              </Link>
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <Link href={`/clients?client=${unit.client.id}`}>
                <UserRound />
                {unit.status === "leased" ? "Tenant" : "Buyer"}
              </Link>
            </Button>
          </>
        )}
      </div>

      <ReserveDialog unit={unit} open={reserving} onOpenChange={setReserving} action={action} />
      <ReleaseDialog unit={unit} open={releasing} onOpenChange={setReleasing} action={action} />
    </div>
  );
}

/** A plan and how much of it is paid; a lease has no share to show, only its dates. */
function PlanSection({ title, ratio, note }: { title: string; ratio?: number; note: string }) {
  return (
    <section className="flex flex-col gap-2.5 border-b border-line px-4.5 py-4">
      <div className="flex justify-between gap-3">
        <h3 className="text-md font-semibold">{title}</h3>
        {ratio !== undefined && (
          <span className="text-sm text-ink-2 tabular-nums">{formatPercent(ratio)} paid</span>
        )}
      </div>
      {ratio !== undefined && <Progress value={ratio * 100} aria-label={`${title}, paid`} />}
      <p className="text-sm text-ink-3">{note}</p>
    </section>
  );
}
