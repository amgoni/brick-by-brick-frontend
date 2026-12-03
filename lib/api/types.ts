/**
 * The API contract: every shape the backend sends this app.
 *
 * It's written here first, while the backend doesn't exist yet. The mock API
 * in mocks/ serves exactly these shapes, and the Express backend will be built
 * to the same contract, so swapping one for the other changes nothing on
 * screen. Change a shape here and TypeScript points at every screen and every
 * mock route it touches.
 *
 * Conventions, all of which follow from the data travelling as JSON:
 *
 * - Dates are ISO 8601 strings, never Date objects (JSON has no date type).
 *   `ISODateTime` is an instant, `ISODate` a calendar day in Lagos.
 * - Money is naira as a plain number for now. Whether it becomes integer kobo
 *   or a decimal string is one of the backend decisions still to make.
 * - Ids are opaque strings. The codes people read and say out loud
 *   (INV-2026-0149, EQ-004) are separate fields.
 * - A reference to another record carries what a screen shows of it
 *   (`{ id, name }`), so a list doesn't need a second request per row.
 * - Facts, not phrasing: the API sends a due date, and the screen decides to
 *   say "12 days overdue".
 */

/** An instant: "2026-10-26T15:52:00.000Z". */
export type ISODateTime = string;
/** A calendar day in Lagos: "2026-10-28". */
export type ISODate = string;
/** A calendar month: "2026-10". */
export type ISOMonth = string;
/** An amount in naira (see the note above). */
export type Naira = number;

export interface Ref {
  id: string;
  name: string;
}

// ---------------------------------------------------------------------------
// The signed-in user
// ---------------------------------------------------------------------------

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  /** Job title, as shown under the name: "Operations Director". */
  role: string;
}

/*
 * Signing in. Stand-ins until the backend decides how sessions work (cookies
 * or tokens): the mock accepts the seeded user with any password of eight or
 * more characters, then any six-digit code.
 */

/** The body of POST /auth/sign-in: the first step. */
export interface SignInInput {
  email: string;
  password: string;
  keepSignedIn: boolean;
}

/** What the second step asks for: a code from an authenticator app, or one sent by SMS. */
export interface SignInChallenge {
  method: "authenticator" | "sms";
  /** The last digits of the phone an SMS went to; null for an authenticator. */
  phoneEnding: string | null;
}

/** The body of POST /auth/verify: the second step. Answers with the user, signed in. */
export interface VerifyInput {
  code: string;
  trustDevice: boolean;
}

/** Someone in the company, as pickers list them: GET /people. */
export interface Person extends Ref {
  /** Job title: "Site engineer". */
  role: string;
}

/** The numbers in the navigation: what's waiting for this user, by area. */
export interface WorkspaceCounts {
  /** Material requests and purchase orders waiting for approval. */
  inventory: number;
  unreadNotifications: number;
}

export interface Notification {
  id: string;
  title: string;
  createdAt: ISODateTime;
  read: boolean;
  /** Where in the app it points. */
  href: string;
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

/** Where a project is in its life. */
export type ProjectStatus = "planning" | "active" | "on_hold" | "completed";

/** How an active site is doing, in its project lead's judgement at the last progress update. */
export type ScheduleHealth = "on_track" | "at_risk" | "delayed";

export type ProjectType = "residential" | "mixed_use" | "retail" | "commercial" | "fit_out";

/** A project as lists show it: GET /projects. */
export interface Project {
  id: string;
  /** Short code that prefixes the project's records: LPR, ICT. */
  code: string;
  name: string;
  type: ProjectType;
  /** Neighbourhood: "Lekki Phase 1". */
  area: string;
  city: string;
  /** Null when it's the company's own development. */
  client: Ref | null;
  status: ProjectStatus;
  /** From the last progress update while the project is active; null otherwise. */
  health: ScheduleHealth | null;
  /** The stage the last progress update put it at: "Superstructure". Null before the first. */
  stage: string | null;
  /** Share of the works complete, 0–1, worked out from the stage (see ProgressStage). */
  progress: number;
  budget: Naira;
  /** Cost to date. */
  spent: Naira;
  /** Invoiced to the client to date. */
  billed: Naira;
  startDate: ISODate;
  /** Planned completion. */
  targetDate: ISODate;
  /** When it went on hold; null unless it's on hold. */
  pausedDate: ISODate | null;
  /** Actual handover; null until it's completed. */
  completedDate: ISODate | null;
  manager: Ref;
  /** When someone last reported from site; null if nobody has. */
  lastReportAt: ISODateTime | null;
}

/**
 * One project, with what only its own page shows: GET /projects/:id. Lists
 * leave these fields out so they stay small.
 */
export interface ProjectDetail extends Project {
  /** Street address of the site. */
  address: string;
  /** What's being built: "24 apartments, 6 floors + penthouse". */
  scope: string;
  /** "Design & build, fixed price". */
  contractType: string;
  /** Null until one is issued, or where none is needed. */
  permitNumber: string | null;
  siteEngineer: Ref | null;
  /** The store on site that materials are issued from. */
  store: Ref | null;
  /** Ordered or contracted so far, whether paid yet or not. Always at least `spent`. */
  committed: Naira;
}

/**
 * A stage of the works, in the order a building goes up: GET /progress-stages.
 * The same for every project for now; companies may set their own later.
 *
 * A project's progress is the weight of the stages before the one it's at:
 * a site at Roofing has finished Mobilisation, Substructure and
 * Superstructure, so it's 5% + 15% + 30% = 50% done. The last stage,
 * Handover, weighs nothing, so reaching it makes 100%.
 */
export interface ProgressStage {
  id: string;
  name: string;
  /** Its share of the whole job, 0–1. The weights add up to 1. */
  weight: number;
}

/** A project lead moving a site on: GET /projects/:id/progress, newest first. */
export interface ProgressUpdate {
  id: string;
  project: Ref;
  stage: Ref;
  health: ScheduleHealth;
  /** The project's progress this update put it at, 0–1. */
  progress: number;
  /** Anything worth saying about it. */
  note: string | null;
  attachments: DocumentFile[];
  author: Ref;
  createdAt: ISODateTime;
}

/** POST /projects/:id/progress. The server works out the progress from the stage. */
export interface ProgressInput {
  stageId: string;
  health: ScheduleHealth;
  note?: string;
  uploadIds?: string[];
}

/**
 * A report from site, as quick as a WhatsApp message: words, photos,
 * documents, or all three. GET /site-reports, newest first.
 */
export interface SiteReport {
  id: string;
  project: Ref;
  author: Ref;
  submittedAt: ISODateTime;
  /** As written. Empty when the report is only its attachments. */
  body: string;
  attachments: DocumentFile[];
}

/** POST /site-reports. It needs words, a file, or both. */
export interface SiteReportInput {
  projectId: string;
  body?: string;
  uploadIds?: string[];
}

export type IssueSeverity = "high" | "medium" | "low";

/** Something wrong on site that someone has to deal with: GET /projects/:id/issues (open ones). */
export interface ProjectIssue {
  id: string;
  severity: IssueSeverity;
  title: string;
  description: string | null;
  assignee: Ref | null;
  raisedAt: ISODateTime;
}

/** One cost code of a project's budget: GET /projects/:id/budget. */
export interface BudgetLine {
  /** "03" */
  code: string;
  name: string;
  budget: Naira;
  /** Ordered or contracted, paid or not. */
  committed: Naira;
  spent: Naira;
}

/**
 * What can be done to something waiting for sign-off. Each is its own action
 * (POST …/approve, POST …/reject), and a record already decided answers 409.
 */
export type Decision = "approve" | "reject";

export type VariationOrderStatus = "pending" | "approved" | "rejected";

/** A change to a project's scope or price that needs sign-off: GET /variation-orders. */
export interface VariationOrder {
  id: string;
  /** "VO-007" */
  code: string;
  project: Ref;
  title: string;
  /** What it adds to the contract sum (negative if it saves money). */
  amount: Naira;
  /** Days it adds to the programme; 0 if none. */
  timeImpactDays: number;
  status: VariationOrderStatus;
  raisedBy: Ref;
  raisedAt: ISODateTime;
  /** Who approved or rejected it, and when; null while it's pending. */
  decidedBy: Ref | null;
  decidedAt: ISODateTime | null;
}

export interface TeamMember {
  person: Ref;
  /** Their role on this project, which can differ from their job title. */
  role: string;
  /** For a foreman: how many labourers they lead. */
  leads: number | null;
}

export interface Subcontractor {
  id: string;
  name: string;
  /** "Plumbing & electrical" */
  trade: string;
  contractValue: Naira;
}

/** GET /projects/:id/team */
export interface ProjectTeam {
  members: TeamMember[];
  subcontractors: Subcontractor[];
}

/**
 * The body of POST /projects. A new project starts in planning, with nothing
 * spent or billed; the server gives it its id from the code. Optional fields
 * left blank are left out.
 */
export interface ProjectInput {
  name: string;
  /** Three letters, unique: LPR. Prefixes the project's documents. */
  code: string;
  type: ProjectType;
  /** Left out for the company's own development. */
  clientId?: string;
  area: string;
  city: string;
  address: string;
  scope: string;
  contractType: string;
  budget: Naira;
  startDate: ISODate;
  targetDate: ISODate;
  managerId: string;
}

/**
 * The body of PUT /projects/:id/site: the site's details, replaced whole.
 * An optional field left out is cleared.
 */
export interface SiteDetailsInput {
  address: string;
  scope: string;
  contractType: string;
  permitNumber?: string;
  siteEngineerId?: string;
}

/** The body of POST /projects/:id/issues. */
export interface IssueInput {
  severity: IssueSeverity;
  title: string;
  description?: string;
  assigneeId?: string;
}

/**
 * The body of POST /projects/:id/subcontractors. A subcontractor is a
 * supplier filed under "Subcontractor", so it's picked from there.
 */
export interface SubcontractorInput {
  supplierId: string;
  trade: string;
  contractValue: Naira;
}

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------

/** Something the company stocks, from the catalogue: GET /stock-items. */
export interface StockItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: UnitRef;
  /** What one unit is valued at: the last price paid. */
  unitCost: Naira;
}

/**
 * The body of POST /stock-items: something new for the catalogue. The server
 * gives it a SKU when it's left out (ITM-0014); one that's taken is a 409.
 */
export interface StockItemInput {
  name: string;
  category: string;
  unitId: string;
  unitCost: Naira;
  sku?: string;
}

/** An item as other records mention it. */
export type StockItemRef = Pick<StockItem, "id" | "name" | "unit">;

export type LocationKind = "yard" | "site_store";

/** Where stock is kept: GET /locations. */
export interface StockLocation {
  id: string;
  name: string;
  kind: LocationKind;
  /** The project a site store belongs to; null for the yard. */
  project: Ref | null;
}

/** How much of one item is at one store: GET /stock?locationId= */
export interface StockLevel {
  id: string;
  item: StockItem;
  location: Ref;
  quantity: number;
  /** Below this, it's time to reorder. */
  reorderLevel: number;
}

export type MaterialRequestStatus = "pending" | "approved" | "rejected";

/** A site asking for materials: GET /material-requests. */
export interface MaterialRequest {
  id: string;
  /** "MR-0412" */
  code: string;
  item: StockItemRef;
  quantity: number;
  /** Why, in the site team's words. */
  note: string | null;
  project: Ref;
  requestedBy: Ref;
  requestedAt: ISODateTime;
  neededBy: ISODate;
  status: MaterialRequestStatus;
  /** Who approved or rejected it, and when; null while it's pending. */
  decidedBy: Ref | null;
  decidedAt: ISODateTime | null;
  /** The transfer that sent it to site; null until an approved request is sent. */
  transfer: { code: string; from: Ref; at: ISODateTime } | null;
}

/** POST /material-requests: stock asked for for a site. The server numbers it (MR-0413). */
export interface MaterialRequestInput {
  projectId: string;
  itemId: string;
  quantity: number;
  neededBy: ISODate;
  note?: string;
}

/**
 * The body of POST /stock-transfers: stock moving from one store to another,
 * such as the yard to a site. The answer is the movement it made.
 */
export interface StockTransferInput {
  itemId: string;
  fromId: string;
  toId: string;
  quantity: number;
  /** The approved material request it sends, if it's sending one. */
  materialRequestId?: string;
}

export type PurchaseOrderStatus =
  "awaiting_approval" | "ordered" | "part_delivered" | "received" | "rejected";

export interface PurchaseOrderLine {
  item: StockItemRef;
  quantity: number;
  unitPrice: Naira;
  /** Delivered so far. */
  received: number;
}

/** An order to a supplier: GET /purchase-orders. */
export interface PurchaseOrder {
  id: string;
  /** "PO-2026-0233", given by the server when the order is created. */
  code: string;
  supplier: Ref;
  deliverTo: Ref;
  lines: PurchaseOrderLine[];
  /** Worked out by the server from the lines, with VAT at the company's rate. */
  subtotal: Naira;
  vat: Naira;
  total: Naira;
  status: PurchaseOrderStatus;
  raisedBy: Ref;
  raisedAt: ISODateTime;
  expectedDelivery: ISODate | null;
  notes: string | null;
  /** Who approved or rejected it; null if it didn't need approval or is still waiting. */
  decidedBy: Ref | null;
  decidedAt: ISODateTime | null;
}

/**
 * What a new purchase order is made from: the body of POST /purchase-orders.
 * Optional fields are left out when blank, never sent as "".
 */
export interface PurchaseOrderInput {
  supplierId: string;
  deliverToId: string;
  lines: { itemId: string; quantity: number; unitPrice: Naira }[];
  expectedDelivery?: ISODate;
  notes?: string;
}

/**
 * The body of POST /purchase-orders/:id/receive: what arrived on one delivery.
 * The order's received quantities, its status and the store's stock all
 * follow from it.
 */
export interface DeliveryInput {
  receivedOn: ISODate;
  /** The supplier's delivery note number. */
  deliveryNote?: string;
  lines: { itemId: string; quantity: number }[];
}

/** The rules purchase orders are raised under: GET /purchasing/settings. */
export interface PurchasingSettings {
  /** 0.075, Nigeria's VAT. */
  vatRate: number;
  /** An order whose total is over this waits for `approver`. */
  approvalThreshold: Naira;
  approver: Ref;
  /** The categories a supplier can be filed under. */
  supplierCategories: string[];
  /** The payment terms a supplier can be on: "Net 30", "Monthly in arrears". */
  supplierPaymentTerms: string[];
}

export type StockMovementKind = "issue" | "receipt" | "transfer" | "adjustment";

/** Stock coming in, going out or changing places: GET /stock-movements. */
export interface StockMovement {
  id: string;
  /** The document behind it: "ISS-1188", "GRN-0907". */
  code: string;
  kind: StockMovementKind;
  item: StockItemRef;
  /**
   * What it did to stock: +30 received, -24 issued, -2 written off at a count.
   * A transfer's is the amount moved, which leaves one store and arrives at another.
   */
  quantity: number;
  /** Where it came from: a store, or a supplier. */
  from: string | null;
  /** Where it went: a store, or what it was used on ("Blockwork L5"). */
  to: string | null;
  /** What it was done against: "PO-2026-0231", "Stock count". */
  reference: string | null;
  by: Ref;
  at: ISODateTime;
}

// ---------------------------------------------------------------------------
// Lists that page
// ---------------------------------------------------------------------------

/**
 * One page of a list that's too long to send whole: GET /invoices?cursor=.
 *
 * Proposed shape, to settle with the backend. `nextCursor` is opaque: send it
 * back as `cursor` for the next page; null means this was the last. A cursor
 * marks a place in the list, unlike a page number, so rows added while you
 * scroll don't shift what the next page holds.
 */
export interface Page<T> {
  items: T[];
  /** How many there are in all, across every page, for "10 of 23". */
  total: number;
  nextCursor: string | null;
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

/**
 * Worked out by the server from the invoice's state, its payments and today's
 * date: an issued invoice with a balance becomes "overdue" the day after it's due.
 */
export type InvoiceStatus = "draft" | "sent" | "part_paid" | "overdue" | "paid";

/** An invoice as the list shows it: GET /invoices. */
export interface Invoice {
  id: string;
  /** "INV-2026-0149", given when the draft is created. */
  number: string;
  client: Ref;
  project: Ref | null;
  /** What it's for: "Valuation 3", "Variation 2: extra parking level". */
  reference: string;
  /** The date on the invoice. A draft carries the date it's meant to go out on. */
  issuedOn: ISODate;
  /** The issue date plus the payment terms. */
  dueOn: ISODate;
  /** What the client owes in all: the lines, plus VAT, less retention. */
  total: Naira;
  paid: Naira;
  balance: Naira;
  status: InvoiceStatus;
}

export interface InvoiceLine {
  id: string;
  description: string;
  quantity: number;
  /**
   * The unit's symbol as it was when the line was saved ("item", "t",
   * "month"), so an invoice keeps the words it went out with.
   */
  unit: string;
  unitId: string;
  rate: Naira;
  /** quantity × rate, to the kobo. */
  amount: Naira;
}

export type PaymentMethod = "bank_transfer" | "cheque" | "cash" | "pos";

export interface InvoicePayment {
  id: string;
  amount: Naira;
  receivedOn: ISODate;
  method: PaymentMethod;
  /** The bank's or the client's reference: "ACP-2210". */
  reference: string | null;
  recordedBy: Ref;
}

/**
 * Something that happened to an invoice: drafted, sent, viewed, chased, paid,
 * a call about it. Worded when it happened and kept as written, like a ledger.
 */
export interface InvoiceEvent {
  id: string;
  at: ISODateTime;
  /** "Sent to payables@crestview.example", "Payment received · ₦33,500,000" */
  title: string;
  /** Who did it; null for what the system saw, such as the client opening the email. */
  by: Ref | null;
  /** More, where there is more: "Bank transfer, ref ACP-2210". */
  detail: string | null;
}

/** One invoice in full: GET /invoices/:id. */
export interface InvoiceDetail extends Invoice {
  /** The address it's emailed to. */
  sendTo: string;
  /** The client's own reference, such as their PO number. */
  clientReference: string | null;
  /** Due this many days after it's issued. */
  paymentTermsDays: number;
  lines: InvoiceLine[];
  subtotal: Naira;
  chargeVat: boolean;
  /** The rate this invoice was raised at, kept with it if the company's rate changes. */
  vatRate: number;
  vat: Naira;
  /** The share of the subtotal the client holds back until handover: 0.05. */
  retentionRate: number;
  retention: Naira;
  notes: string | null;
  payments: InvoicePayment[];
  /** Newest first. */
  activity: InvoiceEvent[];
  createdBy: Ref;
}

/**
 * What a draft is saved from: the body of POST /invoices and PUT /invoices/:id.
 * Optional fields left blank are left out.
 */
export interface InvoiceInput {
  clientId: string;
  projectId?: string;
  reference: string;
  sendTo?: string;
  clientReference?: string;
  issuedOn: ISODate;
  paymentTermsDays: number;
  lines: { description: string; quantity: number; unitId: string; rate: Naira }[];
  chargeVat: boolean;
  retentionRate: number;
  notes?: string;
}

/** The body of POST /invoices/:id/payments. */
export interface PaymentInput {
  amount: Naira;
  receivedOn: ISODate;
  method: PaymentMethod;
  reference?: string;
}

/** The figures over the invoice list, across every invoice: GET /invoices/summary. */
export interface InvoiceSummary {
  outstanding: { amount: Naira; count: number };
  overdue: { amount: Naira; count: number; oldestDueDate: ISODate | null };
  /** This month so far. */
  collected: { month: ISOMonth; amount: Naira; invoiced: Naira };
  drafts: { amount: Naira; count: number };
  /** For the status filter. */
  counts: Record<InvoiceStatus, number>;
}

/** The company as it appears on its invoices. Unset fields are null until filled in under Settings. */
export interface CompanyDetails {
  tradingName: string;
  legalName: string | null;
  rcNumber: string | null;
  tin: string | null;
  address: string | null;
  bank: { name: string; accountName: string; accountNumber: string } | null;
  /** A data URL, until there's file storage. */
  logo: string | null;
}

/** GET /invoicing/settings */
export interface InvoicingSettings {
  vatRate: number;
  /** The payment terms on offer, in days: [7, 14, 30, 45]. */
  paymentTerms: number[];
  defaultPaymentTermsDays: number;
  /** The retention rates on offer: [0, 0.05, 0.1]. */
  retentionRates: number[];
  /** What a new invoice starts with, from Settings. */
  defaultRetentionRate: number;
  chargeVatByDefault: boolean;
  company: CompanyDetails;
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

/** GET /clients */
export interface Client {
  id: string;
  name: string;
  /** The person to deal with: "Bayo Akande, Head of Development". */
  contact: string | null;
  /** Where invoices go. */
  email: string;
  phone: string | null;
}

/** A row in the client directory: GET /clients. */
export interface ClientSummary extends Client {
  /** The projects built for them. */
  projects: Ref[];
  /** Unpaid on invoices sent. */
  outstanding: Naira;
  /** The part of it past its due date. */
  overdue: Naira;
}

/** GET /clients/:id. Notes on a client come from GET /notes. */
export interface ClientDetail extends ClientSummary {
  /** The contract sum of their projects. */
  value: Naira;
  /** Received so far on their invoices. */
  paid: Naira;
}

/** POST /clients. A client's email is required: it's where invoices go. */
export interface ClientInput {
  name: string;
  contact?: string;
  email: string;
  phone?: string;
}

/** POST /clients/import → what was added, and the rows that weren't (with why). */
export interface ImportResult {
  created: ClientSummary[];
  skipped: { row: number; name: string; reason: string }[];
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------

/** Someone decides this: a new supplier is under review until someone approves it. */
export type SupplierStatus = "approved" | "under_review" | "blocked";

/** A supplier as lists show it: GET /suppliers. */
export interface Supplier {
  id: string;
  name: string;
  /** "Cement & aggregates", "Steel", "Plant hire" */
  category: string;
  /** Blocked suppliers can't be sent new orders. */
  status: SupplierStatus;
  /** The person to deal with: "Ibukun Salami, Key accounts". */
  contact: string | null;
  phone: string | null;
  /** "Net 30", "Monthly in arrears" */
  paymentTerms: string;
  /** Ordered from them so far this calendar year: purchase orders placed, VAT included. */
  spendThisYear: Naira;
  /** Share of deliveries that arrived when promised, 0–1. Null until there's been one. */
  onTimeRate: number | null;
  /** Orders waiting for approval, placed, or part delivered. */
  openOrders: number;
}

/** One supplier in full: GET /suppliers/:id. */
export interface SupplierDetail extends Supplier {
  email: string | null;
  /** What buyers should know: "Main cement supplier. Delivers twice a week." */
  note: string | null;
  /** Where payments go. Only the last four digits of the account leave the server. */
  bankAccount: { bankName: string; last4: string } | null;
}

/**
 * The body of POST /suppliers. A new supplier starts under review, with no
 * history. Optional fields left blank are left out.
 */
export interface SupplierInput {
  name: string;
  category: string;
  paymentTerms: string;
  contact?: string;
  phone?: string;
  email?: string;
  note?: string;
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

/** On the payroll, on a fixed-term contract, or paid by the day. */
export type EmploymentType = "staff" | "contract" | "casual";

/** Where someone works from: a project's site, a store (the yard), or head office. */
export interface Workplace {
  kind: "project" | "store" | "office";
  id: string;
  name: string;
}

/** Someone in the directory: GET /staff. */
export interface StaffMember extends Person {
  phone: string | null;
  employment: EmploymentType;
  workplace: Workplace;
}

/** POST /staff */
export interface StaffInput {
  name: string;
  role: string;
  employment: EmploymentType;
  /** A `Workplace` id, from GET /workplaces. */
  workplaceId: string;
  phone?: string;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** Who the company is, as invoices and orders show it. */
export interface CompanyProfile {
  tradingName: string;
  legalName: string | null;
  rcNumber: string | null;
  tin: string | null;
  address: string | null;
  phone: string | null;
  /** Where invoices are sent from, and replies go. */
  accountsEmail: string;
  bank: { name: string; accountName: string; accountNumber: string } | null;
  /** A PNG or SVG as a data URL, until there's file storage. */
  logo: string | null;
}

export interface FinanceSettings {
  /** The month the financial year starts in, 1 to 12. */
  yearStartMonth: number;
  defaultPaymentTermsDays: number;
  defaultRetentionRate: number;
  chargeVat: boolean;
}

export type NotificationChannel = "inApp" | "email" | "sms";

export interface NotificationRule {
  key: string;
  /** "Stock below reorder level" */
  event: string;
  /** "Storekeeper and project manager" */
  audience: string;
  channels: Record<NotificationChannel, boolean>;
}

/** GET /settings: company-wide setup. Changes apply to everyone and go in the audit log. */
export interface Settings {
  company: CompanyProfile;
  finance: FinanceSettings;
  /** Read-only here: "Next: INV-2026-0150". Formats can't be changed yet. */
  numbering: {
    invoice: string;
    purchaseOrder: string;
    nextInvoice: string;
    nextPurchaseOrder: string;
  };
  notifications: { rules: NotificationRule[]; morningDigest: boolean };
}

/** PUT /settings/company, /finance, /notifications: one section at a time. */
export interface SettingsInput {
  company: CompanyProfile;
  finance: FinanceSettings;
  notifications: { rules: Pick<NotificationRule, "key" | "channels">[]; morningDigest: boolean };
}

/** A signed-in browser or phone: GET /me/sessions. */
export interface Session {
  id: string;
  /** "Edge on Windows", "Chrome on Android" */
  device: string;
  location: string;
  current: boolean;
  signedInAt: ISODateTime;
  lastActiveAt: ISODateTime;
}

// ---------------------------------------------------------------------------
// Units of measure
// ---------------------------------------------------------------------------

/**
 * A unit the company counts, weighs or measures things in: GET /units-of-measure.
 * Stock items and invoice lines pick from these, so "bags" is written one way
 * everywhere and quantities in it round the same way.
 */
export interface UnitOfMeasure {
  id: string;
  /** What pickers show: "Bags (50 kg)". */
  name: string;
  /** What follows a quantity: "120 bags", "6.5 t". */
  symbol: string;
  /** Bags and pieces only come whole; tonnes and square metres can be split. */
  wholeNumbers: boolean;
  /** Stock items and invoice lines that use it. One in use can't be deleted. */
  inUse: number;
}

/** A unit as other records mention it. */
export type UnitRef = Pick<UnitOfMeasure, "id" | "symbol" | "wholeNumbers">;

/** POST /units-of-measure and PUT /units-of-measure/:id. The symbol must be unique. */
export interface UnitInput {
  name: string;
  symbol: string;
  wholeNumbers: boolean;
}

// ---------------------------------------------------------------------------
// Users & roles
// ---------------------------------------------------------------------------

/**
 * GET /roles. The roles are fixed for now: the server decides what each can
 * do, and the screen lists it in words. Roles a company edits itself can come
 * later.
 */
export interface Role {
  id: string;
  name: string;
  description: string;
  /** What it can do, in words: "Approve material requests and purchase orders". */
  can: string[];
  /** How many users have it. */
  users: number;
}

export type UserStatus = "active" | "invited" | "locked";

/** Someone who can sign in: GET /users. */
export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: Ref;
  twoStep: boolean;
  status: UserStatus;
  lastActiveAt: ISODateTime | null;
}

/** POST /users (an invitation by email). */
export interface InviteInput {
  name: string;
  email: string;
  roleId: string;
}

export type AuditKind = "sign_in" | "role_change" | "invite" | "settings" | "record";

/** GET /audit: newest first. Kept for seven years. */
export interface AuditEntry {
  id: string;
  at: ISODateTime;
  /** Who did it, or "System". */
  actor: string;
  /** "changed Tolu Adebayo's role to Site supervisor" */
  action: string;
  detail: string | null;
  kind: AuditKind;
}

// ---------------------------------------------------------------------------
// Files: documents, notes and attachments
// ---------------------------------------------------------------------------

/** The records that can hold notes and documents. */
export type RecordType = "project" | "supplier" | "client" | "staff";

/** What a document is filed under: one record, or the company as a whole. */
export type DocumentOwner = { type: "company" } | { type: RecordType; id: string; name: string };

/**
 * A file the company keeps: GET /documents. Uploaded to Documents directly, or
 * attached to a note, a site report or a progress update, in which case it's
 * filed under the same record.
 */
export interface DocumentFile {
  id: string;
  /** As it was uploaded: "Level 6 slab pour.jpg". */
  name: string;
  /** "image/jpeg", "application/pdf" */
  contentType: string;
  /** Bytes. */
  size: number;
  owner: DocumentOwner;
  source: { kind: "upload" } | { kind: "note" | "site_report" | "progress_update"; id: string };
  uploadedBy: Ref;
  uploadedAt: ISODateTime;
  /**
   * Where the file itself is: open it to download, or show it, if it's an
   * image. A path on this API for now; later perhaps a signed storage URL.
   */
  url: string;
}

/** GET /documents/owners: everything that has documents, with how many. */
export interface DocumentOwnerCount {
  owner: DocumentOwner;
  count: number;
}

/**
 * The body of POST /uploads: one file, sent before the record it goes with.
 * It travels as base64 in this stand-in; the real API will hand out an
 * upload URL instead (a backend decision).
 */
export interface UploadInput {
  /** "Level 6 slab pour.jpg" */
  fileName: string;
  contentType: string;
  /** Base64, without the "data:…;base64," prefix. */
  content: string;
}

/**
 * A file uploaded and waiting to be attached: what POST /uploads answers. The
 * note, report or document it's sent with (as `uploadIds`) files it. One
 * that's never attached is thrown away after a day.
 */
export interface Upload {
  id: string;
  name: string;
  contentType: string;
  size: number;
}

/** POST /documents: files uploaded straight to Documents. Answers with the documents. */
export interface DocumentsInput {
  owner: { type: "company" } | { type: RecordType; id: string };
  uploadIds: string[];
}

/** A note on a record, with any files attached: GET /notes?recordType=&recordId=, newest first. */
export interface Note {
  id: string;
  record: { type: RecordType; id: string };
  /** As written. Empty when the note is only its attachments. */
  body: string;
  attachments: DocumentFile[];
  author: Ref;
  createdAt: ISODateTime;
}

/** POST /notes. It needs words, a file, or both. */
export interface NoteInput {
  recordType: RecordType;
  recordId: string;
  body?: string;
  uploadIds?: string[];
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export type ApprovalKind = "material_request" | "purchase_order" | "variation_order";

/**
 * Something that needs someone's attention. A discriminated union: `kind`
 * says which, and TypeScript narrows the rest of the fields from it.
 */
export type AttentionItem =
  | {
      kind: "low_stock";
      id: string;
      item: StockItemRef;
      location: Ref;
      quantity: number;
      reorderLevel: number;
      /** How many other items are also below their reorder level. */
      othersLow: number;
    }
  | {
      kind: "overdue_invoice";
      id: string;
      invoice: { id: string; number: string };
      client: Ref;
      balance: Naira;
      dueDate: ISODate;
    }
  | {
      /** An active site nobody has reported from in the last three days. */
      kind: "quiet_site";
      id: string;
      project: Ref;
      /** The last site report; null if there's never been one. */
      lastReportAt: ISODateTime | null;
      /** How many other active sites have gone quiet too. */
      othersQuiet: number;
    };

export interface DashboardSummary {
  sites: { active: number; behindSchedule: number };
  /** Across active projects. */
  contracts: { inProgress: Naira; billed: Naira };
  receivables: { outstanding: Naira; overdue: Naira; overdueInvoices: number };
  /** Most urgent first. */
  attention: AttentionItem[];
  approvals: Record<ApprovalKind, number>;
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export type SearchResultKind =
  "project" | "invoice" | "client" | "supplier" | "stock_item" | "person" | "document";

export interface SearchResult {
  kind: SearchResultKind;
  id: string;
  title: string;
  /** A second line that tells two similar results apart. */
  subtitle: string;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** The body of every non-2xx response. */
export interface ApiErrorBody {
  error: {
    /** Stable and machine-readable: "not_found", "validation_failed". */
    code: string;
    /** Human-readable, safe to show. */
    message: string;
  };
}
