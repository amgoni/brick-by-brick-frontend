"use client";

import { useSuspenseQueries } from "@tanstack/react-query";
import { Check, ImageUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { QueryBoundary } from "@/components/data/query-boundary";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import type {
  CompanyProfile,
  FinanceSettings,
  NotificationChannel,
  NotificationRule,
  SecuritySettings,
  Settings,
  SettingsInput,
} from "@/lib/api/types";
import { formatDateTime, formatMonth, formatPercent } from "@/lib/format";
import { invoiceQueries } from "@/lib/queries/invoices";
import {
  settingsQueries,
  useEndSession,
  useSaveSettings,
  useSessions,
  useSetIntegration,
} from "@/lib/queries/settings";

/*
 * Each section edits a draft of its own settings and saves them together,
 * from a bar that appears once something's changed, as the design does.
 * The server checks everything again and logs the save in the audit log.
 */

type SectionKey = keyof SettingsInput;

function SectionShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-[4_1_40rem] flex-col gap-4">
      <QueryBoundary
        fallback={
          <Card>
            <ListSkeleton rows={6} />
          </Card>
        }
      >
        {children}
      </QueryBoundary>
    </div>
  );
}

/** A draft of one section, whether it differs from what's saved, and its save. */
function useSection<K extends SectionKey>(section: K, saved: SettingsInput[K]) {
  const save = useSaveSettings();
  const [draft, setDraft] = useState(saved);
  const [baseline, setBaseline] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);

  const update = (patch: Partial<SettingsInput[K]>) => {
    setJustSaved(false);
    setError(null);
    setDraft((current) => ({ ...current, ...patch }));
  };

  const submit = (pick: (settings: Settings) => SettingsInput[K], check?: () => string | null) => {
    const problem = check?.() ?? null;
    if (problem) {
      setError(problem);
      return;
    }
    save.mutate({ section, input: draft } as Parameters<typeof save.mutate>[0], {
      onSuccess: (settings) => {
        const next = pick(settings);
        setDraft(next);
        setBaseline(next);
        setJustSaved(true);
        toast.success("Settings saved", { description: "Recorded in the audit log." });
      },
      onError: (failure) =>
        setError(failure instanceof ApiError ? failure.message : "Nothing was saved. Try again."),
    });
  };

  return {
    draft,
    update,
    dirty,
    error,
    justSaved,
    pending: save.isPending,
    discard: () => {
      setDraft(baseline);
      setError(null);
    },
    submit,
  };
}

function SaveBar({
  section,
  onSave,
}: {
  section: Pick<
    ReturnType<typeof useSection>,
    "error" | "dirty" | "justSaved" | "pending" | "discard"
  >;
  onSave: () => void;
}) {
  return (
    <>
      {section.error && (
        <Alert tone="danger" role="alert" title="Nothing was saved">
          {section.error}
        </Alert>
      )}
      {section.dirty ? (
        <div
          role="status"
          className="sticky bottom-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface px-4.5 py-3 shadow-pop"
        >
          <span className="text-md">
            <strong className="font-semibold">Unsaved changes</strong> · they apply to everyone once
            saved
          </span>
          <span className="flex gap-2">
            <Button size="sm" disabled={section.pending} onClick={section.discard}>
              Discard
            </Button>
            <Button size="sm" variant="primary" loading={section.pending} onClick={onSave}>
              Save
            </Button>
          </span>
        </div>
      ) : (
        section.justSaved && (
          <p role="status" className="flex items-center gap-2 text-sm text-success">
            <Check className="size-4" /> Saved and recorded in the audit log.
          </p>
        )
      )}
    </>
  );
}

/** A setting that's on or off, with what it does. */
function SwitchRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-line px-4.5 py-3.5">
      <div className="min-w-0">
        <div className="text-md font-medium">{title}</div>
        <div className="text-sm text-ink-3">{description}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={title} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Company profile
// ---------------------------------------------------------------------------

export function CompanySettings() {
  return (
    <SectionShell>
      <Company />
    </SectionShell>
  );
}

const MAX_LOGO_BYTES = 300_000;

function Company() {
  const { data } = useSuspenseQueries({ queries: [settingsQueries.settings()] })[0];
  const section = useSection("company", data.company);
  const draft = section.draft as CompanyProfile;
  const set = (patch: Partial<CompanyProfile>) => section.update(patch);
  const bank = draft.bank ?? { name: "", accountName: "", accountNumber: "" };
  const setBank = (patch: Partial<typeof bank>) => {
    const next = { ...bank, ...patch };
    set({ bank: next.name || next.accountName || next.accountNumber ? next : null });
  };
  const text = (value: string) => value.trim() || null;

  const chooseLogo = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|svg\+xml|jpeg)$/.test(file.type)) {
      toast.error("That isn't a PNG, SVG or JPEG");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.error("That logo is over 300 KB", { description: "Export a smaller PNG, or an SVG." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set({ logo: String(reader.result) });
    reader.readAsDataURL(file);
  };

  const check = () => {
    if (!draft.tradingName.trim()) return "Enter the trading name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.accountsEmail.trim()))
      return "Enter the accounts email.";
    if (
      draft.bank &&
      (!draft.bank.name.trim() ||
        !draft.bank.accountName.trim() ||
        !/^\d{10}$/.test(draft.bank.accountNumber))
    ) {
      return "Give the bank, the account name and the 10-digit account number, or leave all three blank.";
    }
    return null;
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Company profile</CardTitle>
          <CardDescription>
            Shown on invoices, purchase orders and the client portal
          </CardDescription>
        </CardHeader>
        <div className="flex flex-wrap items-center gap-4 px-4.5 pb-2">
          <div className="grid size-18 place-items-center overflow-hidden rounded-xl border border-line-strong bg-surface">
            {draft.logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data URL: nothing for next/image to optimise
              <img src={draft.logo} alt="Company logo" className="size-full object-contain p-1.5" />
            ) : (
              <span className="text-2xs text-ink-3">No logo</span>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-md font-medium">Logo</span>
            <span className="text-sm text-ink-3">
              PNG, SVG or JPEG, up to 300 KB. Shown on invoices.
            </span>
            <span className="flex gap-2">
              <Button size="sm" asChild>
                <label className="cursor-pointer">
                  <ImageUp />
                  Upload
                  <input
                    type="file"
                    accept="image/png,image/svg+xml,image/jpeg"
                    className="sr-only"
                    onChange={(event) => chooseLogo(event.target.files?.[0])}
                  />
                </label>
              </Button>
              {draft.logo && (
                <Button size="sm" variant="ghost" onClick={() => set({ logo: null })}>
                  <Trash2 />
                  Remove
                </Button>
              )}
            </span>
          </div>
        </div>
        <div className="grid gap-4 px-4.5 py-4 sm:grid-cols-2">
          <Field label="Trading name" required>
            <Input
              value={draft.tradingName}
              maxLength={80}
              onChange={(event) => set({ tradingName: event.target.value })}
            />
          </Field>
          <Field label="Legal name" hint="As registered with the CAC.">
            <Input
              value={draft.legalName ?? ""}
              maxLength={120}
              onChange={(event) => set({ legalName: text(event.target.value) })}
            />
          </Field>
          <Field label="RC number">
            <Input
              value={draft.rcNumber ?? ""}
              maxLength={20}
              className="font-mono"
              placeholder="RC 1234567"
              onChange={(event) => set({ rcNumber: text(event.target.value) })}
            />
          </Field>
          <Field label="Tax ID (TIN)">
            <Input
              value={draft.tin ?? ""}
              maxLength={20}
              className="font-mono"
              placeholder="12345678-0001"
              onChange={(event) => set({ tin: text(event.target.value) })}
            />
          </Field>
          <Field label="Registered address" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={draft.address ?? ""}
              maxLength={300}
              onChange={(event) => set({ address: text(event.target.value) })}
            />
          </Field>
          <Field label="Phone">
            <Input
              type="tel"
              inputMode="tel"
              value={draft.phone ?? ""}
              maxLength={20}
              onChange={(event) => set({ phone: text(event.target.value) })}
            />
          </Field>
          <Field
            label="Accounts email"
            required
            hint="Invoices are sent from it; replies come back to it."
          >
            <Input
              type="email"
              value={draft.accountsEmail}
              maxLength={254}
              onChange={(event) => set({ accountsEmail: event.target.value })}
            />
          </Field>
        </div>
        <div className="border-t border-line px-4.5 py-4">
          <h3 className="text-md font-semibold">Bank account for payments</h3>
          <p className="text-sm text-ink-3">
            Printed on every invoice. Leave blank if clients pay another way.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <Field label="Bank">
              <Input
                value={bank.name}
                maxLength={60}
                placeholder="Zenith Bank"
                onChange={(event) => setBank({ name: event.target.value })}
              />
            </Field>
            <Field label="Account name">
              <Input
                value={bank.accountName}
                maxLength={120}
                onChange={(event) => setBank({ accountName: event.target.value })}
              />
            </Field>
            <Field label="Account number" hint="10 digits (NUBAN)">
              <Input
                value={bank.accountNumber}
                inputMode="numeric"
                maxLength={10}
                className="font-mono"
                onChange={(event) =>
                  setBank({ accountNumber: event.target.value.replace(/\D/g, "") })
                }
              />
            </Field>
          </div>
        </div>
      </Card>
      <SaveBar
        section={section}
        onSave={() => section.submit((settings) => settings.company, check)}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Finance & tax
// ---------------------------------------------------------------------------

export function FinanceSettingsSection() {
  return (
    <SectionShell>
      <Finance />
    </SectionShell>
  );
}

function Finance() {
  const [{ data }, { data: invoicing }] = useSuspenseQueries({
    queries: [settingsQueries.settings(), invoiceQueries.settings()],
  });
  const section = useSection("finance", data.finance);
  const draft = section.draft as FinanceSettings;
  const set = (patch: Partial<FinanceSettings>) => section.update(patch);
  const vat = formatPercent(invoicing.vatRate, { decimals: 1 });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Finance &amp; tax</CardTitle>
          <CardDescription>
            Defaults for new invoices, purchase orders and supplier bills
          </CardDescription>
        </CardHeader>
        <div className="grid gap-4 px-4.5 pb-4 sm:grid-cols-2">
          <Field label="Base currency" hint="Everything is in naira for now.">
            <Select value="NGN" disabled onChange={() => undefined}>
              <option value="NGN">NGN · Nigerian naira (₦)</option>
            </Select>
          </Field>
          <Field label="Financial year starts">
            <Select
              value={String(draft.yearStartMonth)}
              onChange={(event) => set({ yearStartMonth: Number(event.target.value) })}
            >
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index} value={index + 1}>
                  {formatMonth(`2026-${String(index + 1).padStart(2, "0")}`, "name")}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Default payment terms">
            <Select
              value={String(draft.defaultPaymentTermsDays)}
              onChange={(event) => set({ defaultPaymentTermsDays: Number(event.target.value) })}
            >
              {invoicing.paymentTerms.map((days) => (
                <option key={days} value={days}>
                  Net {days}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Default retention"
            hint="On contract clients' invoices; property sales carry none."
          >
            <Select
              value={String(draft.defaultRetentionRate)}
              onChange={(event) => set({ defaultRetentionRate: Number(event.target.value) })}
            >
              {invoicing.retentionRates.map((rate) => (
                <option key={rate} value={rate}>
                  {rate === 0 ? "None" : formatPercent(rate)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <SwitchRow
          title="Charge VAT"
          description={`At ${vat} on taxable invoices, shown separately on each one. Home sales carry none.`}
          checked={draft.chargeVat}
          onChange={(chargeVat) => set({ chargeVat })}
        />
        <SwitchRow
          title="Deduct withholding tax on supplier bills"
          description="Deducted at payment and listed on the remittance advice"
          checked={draft.withholdingTax}
          onChange={(withholdingTax) => set({ withholdingTax })}
        />
        <div className="border-t border-line px-4.5 py-4">
          <h3 className="text-md font-semibold">Numbering</h3>
          <p className="text-sm text-ink-3">
            The server numbers every document. The formats are fixed for now.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Invoices" hint={`Next: ${data.numbering.nextInvoice}`}>
              <Input value={data.numbering.invoice} readOnly className="font-mono" />
            </Field>
            <Field label="Purchase orders" hint={`Next: ${data.numbering.nextPurchaseOrder}`}>
              <Input value={data.numbering.purchaseOrder} readOnly className="font-mono" />
            </Field>
          </div>
        </div>
      </Card>
      <SaveBar section={section} onSave={() => section.submit((settings) => settings.finance)} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Approval rules
// ---------------------------------------------------------------------------

export function ApprovalSettings() {
  return (
    <SectionShell>
      <Approvals />
    </SectionShell>
  );
}

function Approvals() {
  const { data } = useSuspenseQueries({ queries: [settingsQueries.settings()] })[0];
  const section = useSection("approvals", {
    escalateAfter48Hours: data.approvals.escalateAfter48Hours,
  });
  const draft = section.draft as SettingsInput["approvals"];
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Approval rules</CardTitle>
          <CardDescription>
            Who signs off what. The limits come from the roles, set in{" "}
            <Link href="/users" className="underline">
              Users &amp; roles
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <Table className="min-w-170">
          <TableHeader>
            <TableRow>
              <TableHead>Record</TableHead>
              <TableHead>When</TableHead>
              <TableHead>First approver</TableHead>
              <TableHead>Then</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.approvals.rules.map((rule) => (
              <TableRow key={`${rule.record}-${rule.when}`}>
                <TableCell className="font-medium">{rule.record}</TableCell>
                <TableCell className="text-ink-2">{rule.when}</TableCell>
                <TableCell>{rule.first}</TableCell>
                <TableCell className="text-ink-2">{rule.then ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <SwitchRow
          title="Escalate stalled approvals"
          description="If nobody acts within 48 hours, the next approver up is notified"
          checked={draft.escalateAfter48Hours}
          onChange={(escalateAfter48Hours) => section.update({ escalateAfter48Hours })}
        />
      </Card>
      <SaveBar
        section={section}
        onSave={() =>
          section.submit((settings) => ({
            escalateAfter48Hours: settings.approvals.escalateAfter48Hours,
          }))
        }
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

const CHANNELS: { key: NotificationChannel; label: string }[] = [
  { key: "inApp", label: "In app" },
  { key: "email", label: "Email" },
  { key: "sms", label: "SMS" },
];

export function NotificationSettings() {
  return (
    <SectionShell>
      <Notifications />
    </SectionShell>
  );
}

function Notifications() {
  const { data } = useSuspenseQueries({ queries: [settingsQueries.settings()] })[0];
  const pick = (settings: Settings): SettingsInput["notifications"] => ({
    rules: settings.notifications.rules.map(({ key, channels }) => ({ key, channels })),
    morningDigest: settings.notifications.morningDigest,
  });
  const section = useSection("notifications", pick(data));
  const draft = section.draft as SettingsInput["notifications"];
  const byKey = (key: string) => draft.rules.find((rule) => rule.key === key)?.channels;

  const toggle = (rule: NotificationRule, channel: NotificationChannel) =>
    section.update({
      rules: draft.rules.map((entry) =>
        entry.key === rule.key
          ? { ...entry, channels: { ...entry.channels, [channel]: !entry.channels[channel] } }
          : entry,
      ),
    });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Notifications</CardTitle>
          <CardDescription>
            Company defaults; each person can turn channels off for themselves
          </CardDescription>
        </CardHeader>
        <Table className="min-w-150">
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              {CHANNELS.map((channel) => (
                <TableHead key={channel.key} className="w-24 text-center">
                  {channel.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.notifications.rules.map((rule) => (
              <TableRow key={rule.key}>
                <TableCell>
                  <div className="font-medium">{rule.event}</div>
                  <div className="text-sm text-ink-3">{rule.audience}</div>
                </TableCell>
                {CHANNELS.map((channel) => (
                  <TableCell key={channel.key} className="text-center">
                    <Checkbox
                      checked={byKey(rule.key)?.[channel.key] ?? false}
                      aria-label={`${rule.event} by ${channel.label.toLowerCase()}`}
                      onCheckedChange={() => toggle(rule, channel.key)}
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <SwitchRow
          title="Morning digest"
          description="One email at 07:00 with yesterday's reports, today's deliveries and what needs approval"
          checked={draft.morningDigest}
          onChange={(morningDigest) => section.update({ morningDigest })}
        />
      </Card>
      <SaveBar section={section} onSave={() => section.submit(pick)} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Security
// ---------------------------------------------------------------------------

const IDLE_CHOICES = [
  { minutes: 15, label: "After 15 minutes" },
  { minutes: 30, label: "After 30 minutes" },
  { minutes: 60, label: "After 1 hour" },
  { minutes: 240, label: "After 4 hours" },
  { minutes: 480, label: "After 8 hours" },
];

export function SecuritySettingsSection() {
  return (
    <SectionShell>
      <Security />
    </SectionShell>
  );
}

function Security() {
  const { data } = useSuspenseQueries({ queries: [settingsQueries.settings()] })[0];
  const pick = (settings: Settings): SecuritySettings => {
    const { usersWithoutTwoStep: _count, ...rest } = settings.security;
    void _count;
    return rest;
  };
  const section = useSection("security", pick(data));
  const draft = section.draft as SecuritySettings;
  const set = (patch: Partial<SecuritySettings>) => section.update(patch);
  const missing = data.security.usersWithoutTwoStep;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Security</CardTitle>
          <CardDescription>
            Sign-in rules for everyone, including clients on the portal
          </CardDescription>
        </CardHeader>
        <SwitchRow
          title="Require 2-step verification"
          description={`An authenticator app or SMS code at every new sign-in${missing ? ` · ${missing} ${missing === 1 ? "person still needs" : "people still need"} to set it up` : ""}`}
          checked={draft.requireTwoStep}
          onChange={(requireTwoStep) => set({ requireTwoStep })}
        />
        <SwitchRow
          title="Company single sign-on"
          description="Let staff sign in with their work account instead of a password"
          checked={draft.singleSignOn}
          onChange={(singleSignOn) => set({ singleSignOn })}
        />
        <SwitchRow
          title="Clock-in only inside the site boundary"
          description="The field app checks location before recording attendance"
          checked={draft.geofencedClockIn}
          onChange={(geofencedClockIn) => set({ geofencedClockIn })}
        />
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-4.5 py-3.5">
          <div className="min-w-0">
            <label htmlFor="idle" className="text-md font-medium">
              Sign out after inactivity
            </label>
            <div className="text-sm text-ink-3">
              Applies to the web app; the field app stays signed in on approved phones
            </div>
          </div>
          <Select
            id="idle"
            value={String(draft.idleTimeoutMinutes)}
            onChange={(event) => set({ idleTimeoutMinutes: Number(event.target.value) })}
            className="w-48"
          >
            {IDLE_CHOICES.map((choice) => (
              <option key={choice.minutes} value={choice.minutes}>
                {choice.label}
              </option>
            ))}
          </Select>
        </div>
      </Card>
      <SaveBar section={section} onSave={() => section.submit(pick)} />
      <QueryBoundary
        fallback={
          <Card>
            <ListSkeleton rows={2} />
          </Card>
        }
      >
        <Sessions />
      </QueryBoundary>
    </>
  );
}

function Sessions() {
  const { data: sessions } = useSessions();
  const end = useEndSession();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your active sessions</CardTitle>
        <CardDescription>
          Where you&rsquo;re signed in. Sign out anywhere you don&rsquo;t recognise.
        </CardDescription>
      </CardHeader>
      <ul>
        {sessions.map((session) => (
          <li
            key={session.id}
            className="flex items-center justify-between gap-4 border-t border-line px-4.5 py-3.5"
          >
            <div className="min-w-0">
              <div className="text-md font-medium">
                {session.device} · {session.location}
              </div>
              <div className="text-sm text-ink-3">
                {session.current
                  ? `This browser · signed in ${formatDateTime(session.signedInAt)}`
                  : `Last active ${formatDateTime(session.lastActiveAt)}`}
              </div>
            </div>
            {session.current ? (
              <Badge tone="success">Current</Badge>
            ) : (
              <Button
                size="sm"
                loading={end.isPending && end.variables === session.id}
                onClick={() =>
                  end.mutate(session.id, {
                    onSuccess: () => toast.success(`Signed out of ${session.device}`),
                    onError: (error) =>
                      toast.error("It wasn't signed out", {
                        description: error instanceof ApiError ? error.message : "Try again.",
                      }),
                  })
                }
              >
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Integrations
// ---------------------------------------------------------------------------

export function IntegrationSettings() {
  return (
    <SectionShell>
      <Integrations />
    </SectionShell>
  );
}

function Integrations() {
  const { data } = useSuspenseQueries({ queries: [settingsQueries.settings()] })[0];
  const toggle = useSetIntegration();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Integrations</CardTitle>
        <CardDescription>
          The services Brick By Brick sends to and reads from. Connecting is recorded here; the
          connections themselves come with the backend.
        </CardDescription>
      </CardHeader>
      <ul>
        {data.integrations.map((integration) => (
          <li
            key={integration.key}
            className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-4.5 py-3.5"
          >
            <div className="min-w-0 flex-[1_1_16rem]">
              <div className="text-md font-medium">{integration.name}</div>
              <div className="text-sm text-ink-3">{integration.description}</div>
            </div>
            <span className="flex items-center gap-2">
              <Badge tone={integration.connected ? "success" : "neutral"}>
                {integration.connected ? "Connected" : "Not connected"}
              </Badge>
              <Button
                size="sm"
                loading={toggle.isPending && toggle.variables?.key === integration.key}
                onClick={() =>
                  toggle.mutate(
                    { key: integration.key, connect: !integration.connected },
                    {
                      onSuccess: () =>
                        toast.success(
                          `${integration.name} ${integration.connected ? "disconnected" : "connected"}`,
                        ),
                      onError: (error) =>
                        toast.error("Nothing changed", {
                          description: error instanceof ApiError ? error.message : "Try again.",
                        }),
                    },
                  )
                }
              >
                {integration.connected ? "Disconnect" : "Connect"}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
