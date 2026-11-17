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
  /** Timesheets waiting for approval. */
  staff: number;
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

/** How an active project is doing against its programme. */
export type ScheduleHealth = "on_track" | "at_risk" | "delayed";

export type ProjectType = "residential" | "mixed_use" | "retail" | "commercial" | "fit_out";

/** A project as lists show it: GET /projects. */
export interface Project {
  id: string;
  /** Short code that prefixes the project's documents: LPR, ICT. */
  code: string;
  name: string;
  type: ProjectType;
  /** Neighbourhood: "Lekki Phase 1". */
  area: string;
  city: string;
  /** Null when it's the company's own development. */
  client: Ref | null;
  status: ProjectStatus;
  /** Set while the project is active; null otherwise. */
  health: ScheduleHealth | null;
  /** The phase of the works under way: "Superstructure". Null before work starts and after handover. */
  stage: string | null;
  /** Share of the works complete, 0–1. */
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
  /** Today's attendance. Null when nobody's rostered (planning, on hold, done). */
  crew: { onSite: number; rostered: number } | null;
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
  /** Today's attendance by employer. Null when `crew` is. */
  crewSplit: { direct: number; subcontract: number } | null;
}

export type PhaseStatus = "not_started" | "on_track" | "slipping" | "done";

/** A phase of the works on the programme: GET /projects/:id/phases, in programme order. */
export interface ProjectPhase {
  id: string;
  name: string;
  plannedStart: ISODate;
  plannedFinish: ISODate;
  /** Share complete, 0–1. */
  progress: number;
  /** The site team's call, not a formula: a phase can be on track at 10%. */
  status: PhaseStatus;
}

export type MilestoneStatus = "planned" | "on_track" | "at_risk" | "missed" | "done";

export interface Milestone {
  id: string;
  project: Ref;
  title: string;
  dueDate: ISODate;
  status: MilestoneStatus;
}

/** A daily site report, filed from the field app. */
export interface SiteReport {
  id: string;
  project: Ref;
  author: Ref;
  submittedAt: ISODateTime;
  /** What the day was about: "Level 6 slab formwork". */
  title: string;
  crewOnSite: number;
  /** As the site team wrote it: "Rain from 2 PM". */
  weather: string;
  /** Working hours lost to weather, deliveries or anything else. */
  hoursLost: number;
  photoCount: number;
  summary: string;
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
  onSiteToday: boolean;
}

export interface Subcontractor {
  id: string;
  name: string;
  /** "Plumbing & electrical" */
  trade: string;
  contractValue: Naira;
  /** From today's gate log. */
  crewToday: number;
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

/** The body of POST /site-reports: the day on one site. */
export interface SiteReportInput {
  projectId: string;
  title: string;
  crewOnSite: number;
  weather: string;
  hoursLost: number;
  summary: string;
  /** From the field app: phases moved on today (each phase's share complete, 0–1). */
  progress?: { phaseId: string; progress: number }[];
  /** A safety incident, in words. It's logged as a high-severity issue on the project too. */
  incident?: string;
  /** Photos uploaded to the project's documents with the report. */
  photoCount?: number;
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
  /** "bags", "t", "pcs" */
  unit: string;
  /** What one unit is valued at: the last price paid. */
  unitCost: Naira;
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
  /** When bills approved today will be paid: suppliers are paid in a weekly run, on Fridays. */
  nextPaymentRun: ISODate;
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
  /** What it's for: "Valuation 3", "Unit B-07, instalment 3 of 4". */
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
  /** "item", "t", "month" */
  unit: string;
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
  lines: { description: string; quantity: number; unit: string; rate: Naira }[];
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

/** Who a client is to the company: a contract client it builds for, or a property buyer. */
export type ClientKind = "contract" | "buyer";

/** GET /clients */
export interface Client {
  id: string;
  name: string;
  kind: ClientKind;
  /** The person to deal with: "Bayo Akande, Head of Development". */
  contact: string | null;
  /** Where invoices go. */
  email: string;
  phone: string | null;
}

/** What a client is tied to: the projects built for them, or the units they hold. */
export interface ClientLink {
  kind: "project" | "unit";
  id: string;
  /** "Ikoyi Crest Towers", or "Lekki Palms Residences · B-07". */
  name: string;
  /** For a unit: its development, so a link can open its stacking plan. */
  developmentId: string | null;
}

/** A row in the client directory: GET /clients. */
export interface ClientSummary extends Client {
  links: ClientLink[];
  /** Unpaid on invoices sent. */
  outstanding: Naira;
  /** The part of it past its due date. */
  overdue: Naira;
  lastContact: ISODateTime | null;
}

export type ClientActivityKind = "call" | "email" | "meeting" | "note" | "invoice" | "payment";

/** A line on a client's timeline: logged by someone, or an invoice sent or paid. */
export interface ClientActivity {
  id: string;
  kind: ClientActivityKind;
  at: ISODateTime;
  summary: string;
  by: Ref | null;
}

/** GET /clients/:id */
export interface ClientDetail extends ClientSummary {
  /** The contract sum of their projects, or what their units were bought for. */
  value: Naira;
  /** Received so far: invoice payments, or instalments on their units. */
  paid: Naira;
  /** Newest first. */
  activity: ClientActivity[];
}

/** POST /clients. A client's email is required: it's where invoices go. */
export interface ClientInput {
  name: string;
  kind: ClientKind;
  contact?: string;
  email: string;
  phone?: string;
}

/** POST /clients/:id/activity */
export interface ActivityInput {
  kind: "call" | "email" | "meeting" | "note";
  summary: string;
}

/** POST /clients/import → what was added, and the rows that weren't (with why). */
export interface ImportResult {
  created: ClientSummary[];
  skipped: { row: number; name: string; reason: string }[];
}

/** Where a property enquiry is, from first contact to a reserved unit. */
export type LeadStage = "enquiry" | "viewing" | "offer" | "reserved";

export type LeadSource = "website" | "referral" | "social" | "walk_in" | "agent" | "exhibition";

/** A property enquiry in the sales pipeline: GET /leads. */
export interface Lead {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  development: Ref;
  /** "3-bed apartment", "2 bungalows". */
  interest: string;
  budget: Naira;
  source: LeadSource;
  stage: LeadStage;
  /** When a viewing is booked for. */
  viewingAt: ISODateTime | null;
  offerSentOn: ISODate | null;
  /** The unit it's reserved, once it is; and the client the lead became. */
  unit: Ref | null;
  client: Ref | null;
  updatedAt: ISODateTime;
}

/** POST /leads */
export interface LeadInput {
  name: string;
  phone?: string;
  email?: string;
  developmentId: string;
  interest: string;
  budget: Naira;
  source: LeadSource;
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------

/** Someone decides this: a new supplier is under review until its documents are checked. */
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
  /** Billed by them so far this calendar year. */
  spendThisYear: Naira;
  /** Share of deliveries that arrived when promised, 0–1. Null until there's been one. */
  onTimeRate: number | null;
  /** Orders waiting for approval, placed, or part delivered. */
  openOrders: number;
}

export type SupplierDocumentKind = "incorporation" | "tax_clearance" | "agreement";

/** A compliance document on file. Which ones are missing, the screen works out. */
export interface SupplierDocument {
  kind: SupplierDocumentKind;
  /** Null for one that doesn't expire, like the certificate of incorporation. */
  expiresOn: ISODate | null;
}

/** One supplier in full: GET /suppliers/:id. */
export interface SupplierDetail extends Supplier {
  email: string | null;
  /** What buyers should know: "Main cement supplier. Delivers twice a week." */
  note: string | null;
  /** Where payments go. Only the last four digits of the account leave the server. */
  bankAccount: { bankName: string; last4: string } | null;
  documents: SupplierDocument[];
}

/**
 * The body of POST /suppliers. A new supplier starts under review, with no
 * documents and no history. Optional fields left blank are left out.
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

/**
 * Worked out by the server: "open" while quotes can still come in, "ready"
 * once it has closed (or every supplier asked has quoted), "awarded" once a
 * quote is picked.
 */
export type QuoteRequestStatus = "open" | "ready" | "awarded";

export interface Quote {
  id: string;
  supplier: Ref;
  supplierStatus: SupplierStatus;
  /** The supplier's record with us, 0–1; null for one with no deliveries yet. */
  onTimeRate: number | null;
  unitPrice: Naira;
  /** Quantity × unit price, before VAT. */
  total: Naira;
  leadTimeDays: number;
  /** As the supplier offered them: "Net 30", "50% upfront". */
  paymentTerms: string;
  /** 0–1: price counts 60%, delivery time 20%, on-time record 20%. */
  score: number;
  /** The highest score. Not always the cheapest. */
  bestValue: boolean;
}

/** Asking suppliers to price something: GET /quote-requests. */
export interface QuoteRequest {
  id: string;
  /** "RFQ-0093" */
  code: string;
  /** The catalogue item, when it's one; only those can become a purchase order here. */
  item: StockItemRef | null;
  /** "Long-span aluminium roofing 0.55mm" */
  description: string;
  quantity: number;
  unit: string;
  /** Null when it's for every site. */
  project: Ref | null;
  /** The store an order would be delivered to. */
  deliverTo: Ref | null;
  neededBy: ISODate;
  closesOn: ISODate;
  /** The suppliers asked to quote. */
  invited: Ref[];
  /** The quotes received, best value first. */
  quotes: Quote[];
  status: QuoteRequestStatus;
  /** The quote picked, and the purchase order drafted from it. */
  award: { quoteId: string; purchaseOrder: { id: string; code: string } | null } | null;
}

/**
 * What a supplier's bill was checked against, and how it came out. A
 * discriminated union like AttentionItem: `result` says which, and the screen
 * words it ("Billed 60 t, 30 t received").
 */
export type BillCheck =
  /** Order, delivery and bill agree. */
  | { result: "matched" }
  | { result: "quantity_differs"; billed: number; received: number; unit: string }
  | { result: "price_differs"; billed: Naira; ordered: Naira; unit: string }
  /** Plant on hire: the days on site at the agreed day rate. */
  | { result: "hire_days"; days: number; dayRate: Naira }
  /** A subcontractor's valuation, certified by the company's QS. */
  | { result: "certified"; valuation: string; certifiedBy: Ref };

/**
 * The body of POST /quote-requests: asking suppliers to price something. It's
 * for a catalogue item, delivered to a store, so the winning quote can become
 * a purchase order.
 */
export interface QuoteRequestInput {
  itemId: string;
  quantity: number;
  deliverToId: string;
  neededBy: ISODate;
  /** The last day quotes are taken. */
  closesOn: ISODate;
  supplierIds: string[];
}

/** The body of POST /quote-requests/:id/quotes: a quote that came in by phone, email or letter. */
export interface QuoteInput {
  supplierId: string;
  unitPrice: Naira;
  leadTimeDays: number;
  paymentTerms: string;
}

/**
 * Worked out from the check and what's been done: a bill that doesn't match
 * is on hold until it's queried or corrected; one that matches waits for
 * someone to approve it for payment, then for the payment run.
 */
export type SupplierBillStatus = "to_approve" | "on_hold" | "queried" | "scheduled" | "paid";

/** A supplier's invoice to the company: GET /supplier-bills. */
export interface SupplierBill {
  id: string;
  /** The supplier's own invoice number: "LA-2207". */
  number: string;
  supplier: Ref;
  /** The order, hire agreement or subcontract it bills for: "PO-2026-0231". */
  against: { kind: "purchase_order" | "hire" | "subcontract"; code: string };
  /** VAT included. */
  amount: Naira;
  receivedOn: ISODate;
  dueOn: ISODate;
  check: BillCheck;
  status: SupplierBillStatus;
  /** The payment run it goes out in, once approved. */
  scheduledFor: ISODate | null;
  /** The day it was paid; null until it is. */
  paidOn: ISODate | null;
  /** Who approved it for payment or queried it, and when. */
  decidedBy: Ref | null;
  decidedAt: ISODateTime | null;
}

/** POST /payment-runs: the bills it paid, and what they came to. */
export interface PaymentRun {
  paidOn: ISODate;
  bills: SupplierBill[];
  total: Naira;
}

// ---------------------------------------------------------------------------
// Equipment
// ---------------------------------------------------------------------------

/** In maintenance: off hire for a repair it will come back from. Out of service: not soon, or not at all. */
export type EquipmentStatus = "in_use" | "available" | "maintenance" | "out_of_service";

/** Where a machine is: on a project's site, or at a store (the yard). */
export interface EquipmentLocation {
  kind: "project" | "store";
  id: string;
  name: string;
}

/** What a machine's meter counts: engine hours, or kilometres for a truck. */
export type MeterUnit = "hours" | "km";

export interface EquipmentService {
  dueOn: ISODate;
  /** "250-hour service" */
  description: string;
  /** For a service that falls due on the meter as well: at 5,250 hours. */
  dueAtReading: number | null;
}

/** A machine in the register: GET /equipment. */
export interface Equipment {
  id: string;
  /** "EQ-004", given by the server. */
  code: string;
  name: string;
  status: EquipmentStatus;
  location: EquipmentLocation;
  /** The plant-hire supplier it's on hire from; null when it's owned. */
  hiredFrom: Ref | null;
  nextService: EquipmentService | null;
  /**
   * The server's call: the next service is overdue, due within 3 days, or
   * within a day or two's work on the meter. The dashboard raises the same.
   */
  serviceDue: boolean;
  /** While it's in maintenance or out of service: what's wrong, and when it's expected back. */
  repair: { reason: string; backOn: ISODate | null } | null;
}

export type MaintenanceKind = "service" | "repair" | "breakdown";

export interface MaintenanceEntry {
  id: string;
  date: ISODate;
  kind: MaintenanceKind;
  description: string;
  /** Who did the work (a fitter, the hire company's inspector), or reported the breakdown. */
  by: string | null;
  cost: Naira | null;
}

/** One day's work: hours on the machine, and diesel put in it. */
export interface EquipmentUsageDay {
  date: ISODate;
  hours: number;
  litres: number;
}

/** GET /equipment/:id */
export interface EquipmentDetail extends Equipment {
  note: string | null;
  /** A name, or a crew ("Site electrician"); null when no one's assigned. */
  operator: string | null;
  /** What it costs a day: the hire rate, or what a site is charged for an owned machine. */
  dayRate: Naira | null;
  meter: { reading: number; unit: MeterUnit } | null;
  /** The last 14 days, oldest first and today last. A day with nothing logged is zeros. */
  usage: EquipmentUsageDay[];
  /** Newest first. */
  maintenance: MaintenanceEntry[];
}

/**
 * Somewhere a machine can go: the yard, or a project that isn't finished.
 * GET /equipment/locations.
 */
export type EquipmentLocationOption = EquipmentLocation;

/** POST /equipment. The server gives it a code, and its status from where it is. */
export interface EquipmentInput {
  name: string;
  /** An `EquipmentLocationOption` id. */
  locationId: string;
  /** A plant-hire supplier's id. Leave out for a machine that's owned. */
  hiredFromId?: string;
  /** Required on hire; optional for an owned machine (what a site is charged). */
  dayRate?: Naira;
  meter?: { reading: number; unit: MeterUnit };
  operator?: string;
  nextService?: { dueOn: ISODate; description: string };
  note?: string;
}

/** PUT /equipment/:id/next-service */
export interface ServiceInput {
  dueOn: ISODate;
  description: string;
  dueAtReading?: number;
}

/** POST /equipment/:id/move. On a site it's in use; back at the yard it's available. */
export interface MoveEquipmentInput {
  locationId: string;
  /** Who runs it there. Left out, no one's assigned. */
  operator?: string;
}

/** POST /equipment/:id/usage. Adds to what's already logged for that day. */
export interface UsageInput {
  date: ISODate;
  hours: number;
  litres?: number;
}

/**
 * POST /equipment/:id/maintenance. What else changes depends on the kind:
 * a service sets (or clears) the next one, a repair can put the machine back
 * to work, and a breakdown takes it off hire.
 */
export type MaintenanceInput =
  | {
      kind: "service";
      date: ISODate;
      description: string;
      by?: string;
      cost?: Naira;
      /** When the next one's due. Left out, none is booked. */
      nextService?: { dueOn: ISODate; description: string };
    }
  | {
      kind: "repair";
      date: ISODate;
      description: string;
      by?: string;
      cost?: Naira;
      /** Fit to work again: back in use on site, or available at the yard. */
      backInService: boolean;
    }
  | {
      kind: "breakdown";
      date: ISODate;
      description: string;
      status: "maintenance" | "out_of_service";
      /** When it's expected back, if anyone knows. */
      backOn?: ISODate;
    };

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

/** Where someone is today, from their clock-in (or their leave). The server decides. */
export type PresenceToday = "on_site" | "office" | "on_leave" | "absent";

/** Someone in the directory: GET /staff. */
export interface StaffMember extends Person {
  phone: string | null;
  employment: EmploymentType;
  workplace: Workplace;
  today: PresenceToday;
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

export type ClockInMethod = "app" | "gate_qr" | "supervisor";

export type LeaveKind = "annual" | "sick" | "compassionate";

export type AttendanceStatus = "on_time" | "late" | "absent" | "on_leave";

/** One line of today's clock-in log: a person, or a crew clocked in together at the gate. */
export interface ClockIn {
  id: string;
  /** "Emeka Obi", or "Sunday Okon + 21 crew". */
  name: string;
  headcount: number;
  workplace: Workplace;
  /** Null for someone absent or on leave. */
  at: ISODateTime | null;
  method: ClockInMethod | null;
  status: AttendanceStatus;
  /** Minutes after the start of the day, when late. */
  minutesLate: number | null;
  /** For someone on leave: what kind, and the last day of it. */
  leave: { kind: LeaveKind; until: ISODate } | null;
}

/** GET /attendance/today */
export interface AttendanceToday {
  date: ISODate;
  /** When work starts on site, Lagos time ("07:30"). Head office keeps office hours. */
  siteStart: string;
  /** Each active site: who's clocked in against who's rostered. */
  sites: { project: Ref; onSite: number; rostered: number }[];
  /** Earliest first; absences and leave last. */
  log: ClockIn[];
}

export type TimesheetStatus = "pending" | "approved" | "queried";

/** A week's hours for a crew or a person, submitted from site: GET /timesheets. */
export interface Timesheet {
  id: string;
  /** "Masonry crew A (22)", or "Emeka Obi, crane operator". */
  title: string;
  site: Ref;
  /** The Monday the week starts on. */
  weekOf: ISODate;
  regularHours: number;
  overtimeHours: number;
  hourlyRate: Naira;
  /** The server's sum: the rate for regular hours, and 1.5 times it for overtime. */
  labourCost: Naira;
  submittedBy: Ref;
  submittedAt: ISODateTime;
  status: TimesheetStatus;
  decidedBy: Ref | null;
  decidedAt: ISODateTime | null;
  /** Why it was queried. */
  query: string | null;
}

/** GET /certifications: a person's certificate or licence. */
export interface Certification {
  id: string;
  person: Ref;
  /** "Working at height" */
  name: string;
  /** Null for one that doesn't expire. */
  expiresOn: ISODate | null;
  /** When the holder was last reminded to renew it. */
  remindedAt: ISODateTime | null;
}

/** POST /certifications. One the person already holds under that name is replaced: a renewal. */
export interface CertificationInput {
  personId: string;
  name: string;
  expiresOn?: ISODate;
}

/** POST /certifications/reminders: who was reminded. */
export interface RemindersSent {
  certifications: Certification[];
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

/** A development the company sells or lets units in: GET /developments. */
export interface Development {
  id: string;
  /** "LPR" */
  code: string;
  name: string;
  /** "Lekki Phase 1 · 2 blocks, 6 floors · completion Jun 2027" */
  description: string;
  units: Record<UnitStatus, number>;
  /** What the sold units went for. */
  soldValue: Naira;
}

/** How a buyer pays: all at once, or in equal instalments over the build. */
export interface UnitSale {
  price: Naira;
  instalments: number;
  /** Received so far. */
  paid: Naira;
  soldOn: ISODate;
}

/** A unit in a development: GET /developments/:id/units, in stacking-plan order. */
export interface PropertyUnit {
  id: string;
  developmentId: string;
  /** "B-07" */
  code: string;
  /** "3-bed apartment" */
  type: string;
  /** "165 m²", or "140 m² on a 450 m² plot". */
  size: string;
  /** "Block B, floor 4" */
  location: string;
  /** Its row on the stacking plan: "Floor 4", "Row C". Rows come top floor first. */
  level: string;
  /** The list price. A sold unit's agreed price is its sale's. */
  listPrice: Naira;
  status: UnitStatus;
  /** The buyer (sold or reserved) or the tenant (leased). */
  client: Ref | null;
  agent: Ref | null;
  sale: UnitSale | null;
  reservation: { until: ISODate; fee: Naira } | null;
  lease: { rent: Naira; paidTo: ISODate; renewsOn: ISODate } | null;
}

// ---------------------------------------------------------------------------
// The field app
// ---------------------------------------------------------------------------

/** Something on a site's plan for today: GET /field/today. */
export interface FieldTask {
  id: string;
  label: string;
  /** "07:30", "All day", "PM"; null when it's whenever. */
  when: string | null;
  done: boolean;
}

/** One site's morning, for whoever's signed in: GET /field/today?siteId= */
export interface FieldToday {
  site: Ref;
  /** The sites they can switch to. */
  sites: Ref[];
  /** Their own clock-in today, wherever it was. */
  clock: { site: Ref | null; inAt: ISODateTime | null; outAt: ISODateTime | null };
  stats: { onSite: number; rostered: number; hoursLost: number | null; openIssues: number };
  plan: FieldTask[];
  approvals: Record<"drawings" | "materials" | "timesheets" | "orders", number>;
  /** Orders due at the site's store, soonest first. */
  deliveries: {
    id: string;
    code: string;
    supplier: string;
    summary: string;
    expectedOn: ISODate | null;
  }[];
}

export type ApprovalItemKind =
  "drawing" | "material_request" | "timesheet" | "purchase_order" | "variation_order";

/** Something waiting for a decision, from any module: GET /approvals. */
export interface ApprovalItem {
  kind: ApprovalItemKind;
  id: string;
  /** "LPR-STR-201 · Rev C", "MR-0412", "PO-2026-0233" */
  ref: string;
  title: string;
  /** Who it's from: a person, a consultant, a supplier. */
  from: string;
  submittedAt: ISODateTime;
  /** One more line: "968 h + 64 h overtime", "Plastering, levels 1 to 2". */
  detail: string | null;
  /** What approving commits, when it's money. */
  amount: Naira | null;
  site: Ref | null;
}

export interface ApprovalQueue {
  /** The most the signed-in user can approve per request; null for no limit. */
  limit: Naira | null;
  items: ApprovalItem[];
}

/** POST /material-requests: stock asked for from site. The server numbers it (MR-0413). */
export interface MaterialRequestInput {
  projectId: string;
  itemId: string;
  quantity: number;
  neededBy: ISODate;
  note?: string;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** Who the company is, as invoices, orders and the client portal show it. */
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
  /** Deducted from supplier bills at payment. */
  withholdingTax: boolean;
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

export interface SecuritySettings {
  requireTwoStep: boolean;
  singleSignOn: boolean;
  /** The field app only records a clock-in inside the site's boundary. */
  geofencedClockIn: boolean;
  idleTimeoutMinutes: number;
}

export interface Integration {
  key: string;
  name: string;
  description: string;
  connected: boolean;
}

/** Who approves what: worked out from the roles' limits, shown in Settings. */
export interface ApprovalRule {
  record: string;
  when: string;
  first: string;
  then: string | null;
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
  approvals: { rules: ApprovalRule[]; escalateAfter48Hours: boolean };
  notifications: { rules: NotificationRule[]; morningDigest: boolean };
  security: SecuritySettings & { usersWithoutTwoStep: number };
  integrations: Integration[];
}

/** PUT /settings/company, /finance, /approvals, /notifications, /security: one section at a time. */
export interface SettingsInput {
  company: CompanyProfile;
  finance: FinanceSettings;
  approvals: { escalateAfter48Hours: boolean };
  notifications: { rules: Pick<NotificationRule, "key" | "channels">[]; morningDigest: boolean };
  security: SecuritySettings;
}

/** A signed-in browser or phone: GET /me/sessions. */
export interface Session {
  id: string;
  /** "Edge on Windows", "Field app on Android" */
  device: string;
  location: string;
  current: boolean;
  signedInAt: ISODateTime;
  lastActiveAt: ISODateTime;
}

// ---------------------------------------------------------------------------
// Users & roles
// ---------------------------------------------------------------------------

export type PermissionAction = "view" | "create" | "edit" | "approve" | "delete" | "export";

/** An area of the app a role grants actions in, and which actions it has at all. */
export interface PermissionModule {
  key: string;
  label: string;
  actions: PermissionAction[];
}

/** All sites; only the sites someone is assigned to; or only their own records. */
export type DataScope = "all" | "assigned" | "own";

/** GET /roles */
export interface Role {
  id: string;
  name: string;
  description: string;
  /** A system role (Super admin) can't be changed. */
  system: boolean;
  scope: DataScope;
  /** The most one request can be approved for, in naira; null when there's no limit to set. */
  approvalLimit: Naira | null;
  /** Module key → the actions granted in it. */
  permissions: Record<string, PermissionAction[]>;
  /** How many users have it. */
  users: number;
}

/** GET /roles/permissions: the modules and the actions each one has. */
export interface PermissionCatalogue {
  modules: PermissionModule[];
}

/** PUT /roles/:id. The server logs what changed in the audit log. */
export interface RoleInput {
  scope: DataScope;
  approvalLimit?: Naira;
  permissions: Record<string, PermissionAction[]>;
}

/** POST /roles: a new role, starting from another's permissions. */
export interface NewRoleInput {
  name: string;
  description: string;
  copyFromId: string;
}

export type UserStatus = "active" | "invited" | "locked";

/** Someone who can sign in: GET /users. */
export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: Ref;
  /** What their role's scope gives them: "All sites", "Lekki Palms Residences, Ajah Gardens Phase II". */
  access: string;
  twoStep: boolean;
  status: UserStatus;
  lastActiveAt: ISODateTime | null;
  /** A client's user, not the company's. */
  external: boolean;
}

/** POST /users (an invitation by email). */
export interface InviteInput {
  name: string;
  email: string;
  roleId: string;
}

export type AuditKind =
  "sign_in" | "role_change" | "assignment" | "security" | "invite" | "settings";

/** GET /audit: newest first. Kept for seven years. */
export interface AuditEntry {
  id: string;
  at: ISODateTime;
  /** Who did it, or "System". */
  actor: string;
  /** "gave Storekeeper Create on Purchase orders" */
  action: string;
  detail: string | null;
  kind: AuditKind;
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

/** A folder: a project's (and its subfolders), or the company's. GET /folders. */
export interface DocumentFolder {
  id: string;
  name: string;
  parentId: string | null;
  scope: "project" | "company";
  /** The project it belongs to, for a project's folders. */
  project: Ref | null;
  /** Documents in it and every folder under it. */
  count: number;
}

export type DocumentStatus =
  "approved" | "in_review" | "changes_requested" | "superseded" | "reference";

/** A document in a folder: GET /documents?folderId= (a project folder lists its subfolders' too). */
export interface DocumentFile {
  id: string;
  folderId: string;
  /** "LPR-ARC-101": a new upload with the same code is a new revision of it. */
  code: string;
  name: string;
  /** "PDF", "DWG", "XLSX" */
  type: string;
  /** "Rev D", "v4", "Final"; null for one that isn't revised. */
  revision: string | null;
  status: DocumentStatus;
  /** Bytes. */
  size: number;
  uploadedAt: ISODateTime;
  /** A person, a consultant, a subcontractor. */
  uploadedBy: string;
}

export interface DocumentVersion {
  revision: string | null;
  uploadedAt: ISODateTime;
  uploadedBy: string;
  size: number;
  current: boolean;
}

/** GET /documents/:id */
export interface DocumentDetail extends DocumentFile {
  folder: Ref;
  project: Ref | null;
  /** Who can open it: "Lekki Palms Residences team, Directors", or everyone. */
  access: string;
  /** Who it's waiting on, or who decided; null when it was never sent for review. */
  review: {
    reviewer: Ref;
    decidedAt: ISODateTime | null;
    /** What was asked for, when changes were. */
    note: string | null;
  } | null;
  /** Newest first. */
  versions: DocumentVersion[];
}

/** POST /folders */
export interface FolderInput {
  name: string;
  /** Under a project's folder, or at the company's top level when left out. */
  parentId?: string;
}

/**
 * POST /documents. The file travels as base64 in this stand-in; the real API
 * will hand out an upload URL instead (a backend decision). A code that's
 * already in the folder makes this a new revision of that document.
 */
export interface UploadInput {
  folderId: string;
  name: string;
  /** The file's own name, for its type: "LPR-ARC-101-D.pdf". */
  fileName: string;
  code?: string;
  content: string;
  /** Sends it for approval to this person; left out, it's filed for reference. */
  reviewerId?: string;
}

/** POST /units/:id/reserve. The hold lapses after 14 days unless it's sold. */
export interface ReserveInput {
  clientId: string;
  /** The reservation fee received, in naira. */
  fee: Naira;
  agentId?: string;
}

/** POST /units/:id/sell. A reserved unit can only be sold to whoever reserved it. */
export interface SellInput {
  clientId: string;
  price: Naira;
  instalments: number;
  agentId?: string;
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export type ApprovalKind = "material_request" | "timesheet" | "purchase_order" | "variation_order";

export type UnitStatus = "sold" | "reserved" | "leased" | "available";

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
      unit: string;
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
      kind: "service_due";
      id: string;
      equipment: { id: string; code: string; name: string };
      service: string;
      dueDate: ISODate;
    }
  | {
      kind: "certifications_expiring";
      id: string;
      certification: string;
      count: number;
      /** The last of them to expire. */
      latestExpiry: ISODate;
    };

export interface DashboardSummary {
  sites: { active: number; behindSchedule: number };
  /** Across active projects. */
  contracts: { inProgress: Naira; billed: Naira };
  receivables: { outstanding: Naira; overdue: Naira; overdueInvoices: number };
  crew: { onSite: number; rostered: number };
  /** Most urgent first. */
  attention: AttentionItem[];
  approvals: Record<ApprovalKind, number>;
  sales: { developments: number; units: Record<UnitStatus, number> };
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export interface CashFlowMonth {
  month: ISOMonth;
  invoiced: Naira;
  collected: Naira;
}

export type ReportKey =
  "budget-vs-actual" | "receivables-aging" | "stock-valuation" | "labour-cost" | "sales";

/** A report in the catalogue: GET /reports. */
export interface ReportInfo {
  key: ReportKey;
  name: string;
  /** "Spend against progress" */
  description: string;
  group: "Projects" | "Finance" | "Operations" | "Sales";
  /** Emailed to you on a schedule; null when it isn't. Mondays at 07:00 for now. */
  schedule: { weekday: "monday"; time: string } | null;
}

/** GET /reports/budget-vs-actual: each active project's spend against its progress. */
export interface BudgetVsActualReport {
  asOf: ISODateTime;
  rows: { project: Ref; budget: Naira; spent: Naira; progress: number }[];
}

export type AgingBucket = "current" | "1-30" | "31-60" | "61-90" | "90+";

/** GET /reports/receivables-aging: what clients owe, by how long it's been due. */
export interface ReceivablesAgingReport {
  asOf: ISODateTime;
  /** Each client that owes anything, most owed first. */
  rows: { client: Ref; amounts: Record<AgingBucket, Naira>; invoices: number }[];
}

/** GET /reports/stock-valuation: stock held at each store, at the last price paid. */
export interface StockValuationReport {
  asOf: ISODateTime;
  rows: { location: Ref; lines: number; value: Naira; lowLines: number }[];
}

/** GET /reports/labour-cost: the latest week's timesheets, by site. */
export interface LabourCostReport {
  asOf: ISODateTime;
  weekOf: ISODate | null;
  rows: { site: Ref; rostered: number; regular: Naira; overtime: Naira; timesheets: number }[];
}

/** GET /reports/sales: units by status and value sold, by development. */
export interface SalesReport {
  asOf: ISODateTime;
  rows: { development: Ref; units: Record<UnitStatus, number>; soldValue: Naira }[];
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export type SearchResultKind =
  "project" | "invoice" | "client" | "supplier" | "equipment" | "stock_item" | "person";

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
