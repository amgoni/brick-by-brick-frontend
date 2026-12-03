import type {
  AuditKind,
  CompanyProfile,
  FinanceSettings,
  NotificationRule,
  Settings,
} from "@/lib/api/types";
import { me } from "../purchasing";
import { HttpError, invalid, isRecord, optionalText, requiredText, type Router } from "../router";
import type { Db } from "../seed";
import { lagosDay } from "../time";

/*
 * Company-wide settings, a section at a time. Each save goes in the audit
 * log, and the parts other modules use (the company on invoices, an
 * invoice's defaults) are read from here, so they change everywhere at once.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s-]{7,20}$/;
/** About 300 KB of image, as base64. */
const MAX_LOGO_LENGTH = 400_000;

const SECTION_NAMES = {
  company: "the company profile",
  finance: "finance and tax",
  notifications: "notifications",
} as const;
type Section = keyof typeof SECTION_NAMES;

export function toSettings(db: Db, now: Date): Settings {
  const { settings } = db;
  const year = lagosDay(now).slice(0, 4);
  return {
    company: settings.company,
    finance: settings.finance,
    numbering: {
      invoice: "INV-{YYYY}-{####}",
      purchaseOrder: "PO-{YYYY}-{####}",
      nextInvoice: `INV-${year}-${String(db.sequences.invoice + 1).padStart(4, "0")}`,
      nextPurchaseOrder: `PO-${year}-${String(db.sequences.purchaseOrder + 1).padStart(4, "0")}`,
    },
    notifications: { rules: settings.notifications, morningDigest: settings.morningDigest },
  };
}

const bool = (value: unknown, what: string): boolean => {
  if (typeof value !== "boolean") invalid(`Say whether to ${what}.`);
  return value;
};

/** The profile is sent whole, so a field left empty comes as null: the same as left out. */
const cleared = (value: unknown) => (value === null ? undefined : value);

function readCompany(body: Record<string, unknown>): CompanyProfile {
  const phone = optionalText(cleared(body.phone), "The phone number", 20);
  if (phone && !PHONE.test(phone)) invalid("Enter a phone number, like 0803 210 4471.");
  const accountsEmail = requiredText(body.accountsEmail, "the accounts email", 254);
  if (!EMAIL.test(accountsEmail)) invalid("Enter an email address, like accounts@company.com.");
  const rcNumber = optionalText(cleared(body.rcNumber), "The RC number", 20);
  if (rcNumber && !/^(RC\s?)?\d{4,8}$/i.test(rcNumber))
    invalid("Enter the RC number, like RC 1234567.");
  const tin = optionalText(cleared(body.tin), "The TIN", 20);
  if (tin && !/^\d{8}-?\d{4}$|^\d{10,14}$/.test(tin)) invalid("Enter the TIN, like 12345678-0001.");

  let bank = null;
  if (body.bank !== null && body.bank !== undefined) {
    if (!isRecord(body.bank)) invalid("Send the bank details as an object.");
    const accountNumber = requiredText(body.bank.accountNumber, "the account number", 10);
    if (!/^\d{10}$/.test(accountNumber)) invalid("A NUBAN account number is 10 digits.");
    bank = {
      name: requiredText(body.bank.name, "the bank", 60),
      accountName: requiredText(body.bank.accountName, "the account name", 120),
      accountNumber,
    };
  }

  let logo = null;
  if (body.logo !== null && body.logo !== undefined) {
    if (
      typeof body.logo !== "string" ||
      !/^data:image\/(png|svg\+xml|jpeg);base64,/.test(body.logo)
    ) {
      invalid("The logo has to be a PNG, SVG or JPEG.");
    }
    if (body.logo.length > MAX_LOGO_LENGTH) invalid("Keep the logo under 300 KB.");
    logo = body.logo;
  }

  return {
    tradingName: requiredText(body.tradingName, "the trading name", 80),
    legalName: optionalText(cleared(body.legalName), "The legal name", 120),
    rcNumber: rcNumber && rcNumber.toUpperCase().replace(/^RC\s?/, "RC "),
    tin,
    address: optionalText(cleared(body.address), "The address", 300),
    phone,
    accountsEmail,
    bank,
    logo,
  };
}

function readFinance(db: Db, body: Record<string, unknown>): FinanceSettings {
  const month = body.yearStartMonth;
  if (typeof month !== "number" || !Number.isInteger(month) || month < 1 || month > 12) {
    invalid("Choose the month the financial year starts.");
  }
  if (!db.invoicing.paymentTerms.includes(body.defaultPaymentTermsDays as number)) {
    invalid("Choose payment terms from the list.");
  }
  if (!db.invoicing.retentionRates.includes(body.defaultRetentionRate as number)) {
    invalid("Choose a retention rate from the list.");
  }
  return {
    yearStartMonth: month,
    defaultPaymentTermsDays: body.defaultPaymentTermsDays as number,
    defaultRetentionRate: body.defaultRetentionRate as number,
    chargeVat: bool(body.chargeVat, "charge VAT"),
  };
}

function readNotifications(db: Db, body: Record<string, unknown>): NotificationRule[] {
  if (!Array.isArray(body.rules)) invalid("Send the notification rules.");
  return db.settings.notifications.map((rule) => {
    const sent = (body.rules as unknown[]).find(
      (entry) => isRecord(entry) && entry.key === rule.key,
    );
    if (!isRecord(sent) || !isRecord(sent.channels)) return rule;
    return {
      ...rule,
      channels: {
        inApp: bool(sent.channels.inApp, "notify in the app"),
        email: bool(sent.channels.email, "notify by email"),
        sms: bool(sent.channels.sms, "notify by SMS"),
      },
    };
  });
}

/** Puts a change in the audit log, as the signed-in user. */
export function audit(
  db: Db,
  now: Date,
  action: string,
  detail: string | null,
  kind: AuditKind = "settings",
) {
  db.sequences.audit += 1;
  db.audit.unshift({
    id: `aud_${String(db.sequences.audit).padStart(4, "0")}`,
    at: now.toISOString(),
    actor: me(db).name,
    action,
    detail,
    kind,
  });
}

export function registerSettingsRoutes(router: Router) {
  router.get("/settings", ({ db, now }) => toSettings(db, now));

  router.put("/settings/:section", ({ db, params, body, now }) => {
    const section = params.section as Section;
    if (!(section in SECTION_NAMES))
      throw new HttpError(404, "not_found", "There's no such settings section.");
    if (!isRecord(body)) invalid("Send the section as a JSON object.");
    const { settings } = db;
    switch (section) {
      case "company":
        settings.company = readCompany(body);
        break;
      case "finance":
        settings.finance = readFinance(db, body);
        break;
      case "notifications":
        settings.notifications = readNotifications(db, body);
        settings.morningDigest = bool(body.morningDigest, "send the morning digest");
        break;
    }
    audit(
      db,
      now,
      `updated ${SECTION_NAMES[section]}`,
      "Applies to everyone from their next action",
    );
    return toSettings(db, now);
  });

  // The signed-in user's sessions: this browser, and anywhere else they're signed in.
  router.get("/me/sessions", ({ db }) => db.sessions);

  router.delete("/me/sessions/:id", ({ db, params, now }) => {
    const session = db.sessions.find((entry) => entry.id === params.id);
    if (!session) throw new HttpError(404, "not_found", "There's no such session.");
    if (session.current)
      throw new HttpError(409, "current_session", "Use Sign out for this browser.");
    db.sessions = db.sessions.filter((entry) => entry.id !== session.id);
    audit(db, now, `signed out ${session.device}`, session.location, "sign_in");
  });
}
