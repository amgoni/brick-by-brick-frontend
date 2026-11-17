import type {
  BudgetLine,
  AuditEntry,
  CashFlowMonth,
  Certification,
  Client,
  ClockInMethod,
  CompanyProfile,
  CurrentUser,
  Development,
  DocumentStatus,
  EmploymentType,
  EquipmentLocation,
  EquipmentService,
  EquipmentStatus,
  EquipmentUsageDay,
  FieldTask,
  FinanceSettings,
  Integration,
  InvoiceEvent,
  InvoiceLine,
  InvoicePayment,
  InvoicingSettings,
  ISODate,
  Lead,
  ISODateTime,
  LeaveKind,
  MaintenanceEntry,
  MaterialRequest,
  MeterUnit,
  NotificationRule,
  Milestone,
  Naira,
  Notification,
  PaymentMethod,
  ProjectDetail,
  ProjectIssue,
  ProjectPhase,
  ProjectTeam,
  PropertyUnit,
  PurchaseOrder,
  PurchaseOrderLine,
  PermissionAction,
  PurchasingSettings,
  Ref,
  ReportKey,
  Role,
  SecuritySettings,
  Session,
  SiteReport,
  StockItem,
  StockItemRef,
  StockLocation,
  StockMovement,
  SupplierDocument,
  SupplierStatus,
  Timesheet,
  UserStatus,
  VariationOrder,
  Workplace,
} from "@/lib/api/types";
import { formatDate, formatMonth } from "@/lib/format";
import { invoiceTotals, paymentEvent } from "./invoicing";
import { generateBudget, generatePhases } from "./programme";
import { lagosAt, lagosDay, lagosMonth, mondayOf, shiftDay } from "./time";

/*
 * The mock dataset, taken from the Claude Design boards so every screen built
 * from them agrees: the six unpaid invoices here total the dashboard's ₦412.6m
 * of receivables, the five active sites its 186 crew on site, Lekki Palms'
 * cost codes its ₦1.07bn spent, and so on.
 *
 * Records the API already has a type for are stored in that shape. The rest
 * are rough stand-ins for tables the backend will design properly, kept only
 * as detailed as the screens built so far need. When the real database
 * exists, this file becomes its seed script.
 */

/**
 * A project as stored. The two fields of ProjectDetail that aren't here are
 * worked out from other records when it's read: `committed` from the budget,
 * `crewSplit` from the subcontractors' crews.
 */
export type ProjectRecord = Omit<ProjectDetail, "committed" | "crewSplit">;

/**
 * An invoice as stored: what someone entered, and nothing that can be worked
 * out from it. Its totals, balance, due date and status are calculated when
 * it's read (mocks/invoicing.ts), so they can never disagree with its lines
 * and payments.
 */
export interface InvoiceRecord {
  id: string;
  number: string;
  client: Ref;
  project: Ref | null;
  reference: string;
  /** "draft" until it's sent; whether it's overdue or paid follows from its dates and payments. */
  state: "draft" | "issued";
  issuedOn: ISODate;
  sendTo: string;
  clientReference: string | null;
  paymentTermsDays: number;
  lines: Omit<InvoiceLine, "amount">[];
  chargeVat: boolean;
  vatRate: number;
  retentionRate: number;
  notes: string | null;
  payments: InvoicePayment[];
  /** Newest last, as they happened. */
  activity: InvoiceEvent[];
  createdBy: Ref;
}

/** How much of one catalogue item is at one store. */
export interface StockLevelRecord {
  id: string;
  itemId: string;
  location: Ref;
  quantity: number;
  reorderLevel: number;
}

/** A machine as the server keeps it. Its usage is kept by day, and read back as the last 14. */
export interface EquipmentRecord {
  id: string;
  code: string;
  name: string;
  status: EquipmentStatus;
  location: EquipmentLocation;
  hiredFrom: Ref | null;
  dayRate: Naira | null;
  operator: string | null;
  meter: { reading: number; unit: MeterUnit } | null;
  nextService: EquipmentService | null;
  repair: { reason: string; backOn: ISODate | null } | null;
  note: string | null;
  /** Only the days something was logged, any order. */
  usage: EquipmentUsageDay[];
  /** Newest first. */
  maintenance: MaintenanceEntry[];
}

/** A week's timesheet as stored. Its labour cost is worked out when it's read. */
export type TimesheetRecord = Omit<Timesheet, "labourCost">;

export type CertificationRecord = Certification;

/** A clock-in at a gate, in the field app, or entered by a supervisor. */
export interface ClockInRecord {
  id: string;
  /** A person's name, or a crew's: "Sunday Okon + 21 crew". */
  name: string;
  /** The person, when it's one person (or the crew's leader). */
  personId: string | null;
  headcount: number;
  workplace: Workplace;
  at: ISODateTime;
  method: ClockInMethod;
  /** When they clocked out, from the field app; most crews don't. */
  outAt?: ISODateTime | null;
}

export interface LeaveRecord {
  id: string;
  personId: string;
  kind: LeaveKind;
  from: ISODate;
  to: ISODate;
}

/** A development as stored. Its unit counts and sold value are worked out from its units. */
export type DevelopmentRecord = Omit<Development, "units" | "soldValue">;

export type UnitRecord = PropertyUnit;

/** Something logged against a client: a call, an email, a meeting, a note. */
export interface ClientActivityRecord {
  id: string;
  clientId: string;
  kind: "call" | "email" | "meeting" | "note";
  at: ISODateTime;
  summary: string;
  by: Ref | null;
}

export type LeadRecord = Lead;

/** A role as stored; how many users have it is counted when it's read. */
export type RoleRecord = Omit<Role, "users">;

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  roleId: string;
  /** The staff member this account is, for the company's own users. */
  personId: string | null;
  /** The client this account belongs to, for a client's users. */
  clientId: string | null;
  twoStep: boolean;
  status: UserStatus;
  lastActiveAt: ISODateTime | null;
}

export type AuditRecord = AuditEntry;

/** Settings as stored. Numbering previews, approval rules and counts are worked out when read. */
export interface SettingsRecord {
  company: CompanyProfile;
  finance: FinanceSettings;
  escalateAfter48Hours: boolean;
  notifications: NotificationRule[];
  morningDigest: boolean;
  security: SecuritySettings;
  integrations: Integration[];
}

export interface FolderRecord {
  id: string;
  name: string;
  parentId: string | null;
  scope: "project" | "company";
  projectId: string | null;
}

/** A document and every version of it, newest first. The first is the current one. */
export interface DocumentRecord {
  id: string;
  folderId: string;
  code: string;
  name: string;
  type: string;
  status: DocumentStatus;
  review: { reviewer: Ref; decidedAt: ISODateTime | null; note: string | null } | null;
  versions: {
    revision: string | null;
    uploadedAt: ISODateTime;
    uploadedBy: string;
    size: number;
    /** Base64. Null for the seeded files, which have no content; a download gets a stand-in. */
    content: string | null;
  }[];
}

export interface PersonRecord extends Ref {
  role: string;
  phone: string | null;
  employment: EmploymentType;
  workplace: Workplace;
}

/**
 * A supplier as stored. `openOrders` isn't here: it's counted from the
 * purchase orders when it's read. The full account number stays on the
 * server; only its last four digits are ever sent.
 */
export interface SupplierRecord {
  id: string;
  name: string;
  category: string;
  status: SupplierStatus;
  contact: string | null;
  phone: string | null;
  email: string | null;
  paymentTerms: string;
  note: string | null;
  bankAccount: { bankName: string; accountNumber: string } | null;
  documents: SupplierDocument[];
  /*
   * Stand-ins for figures the backend will total itself: spend from the
   * year's bills, the on-time rate from delivery dates against promised ones.
   */
  spendThisYear: Naira;
  onTimeRate: number | null;
}

export interface QuoteRecord {
  id: string;
  supplierId: string;
  unitPrice: Naira;
  leadTimeDays: number;
  paymentTerms: string;
}

/** A request for quotes. Its status, totals and scores are worked out when it's read. */
export interface QuoteRequestRecord {
  id: string;
  code: string;
  itemId: string | null;
  description: string;
  quantity: number;
  unit: string;
  project: Ref | null;
  deliverTo: Ref | null;
  neededBy: ISODate;
  closesOn: ISODate;
  /** The suppliers asked, by id. */
  invited: string[];
  quotes: QuoteRecord[];
  award: { quoteId: string; purchaseOrder: { id: string; code: string } | null } | null;
}

/**
 * A supplier's bill as stored: what it says and what it's against. The
 * amount, the check against the order and the delivery, and the status are
 * worked out when it's read (mocks/payables.ts).
 */
export interface SupplierBillRecord {
  id: string;
  number: string;
  supplier: Ref;
  receivedOn: ISODate;
  dueOn: ISODate;
  against:
    | { kind: "purchase_order"; orderId: string; billedQuantity: number; billedUnitPrice: Naira }
    | { kind: "hire"; code: string; days: number; dayRate: Naira }
    | { kind: "subcontract"; code: string; valuation: string; certifiedBy: Ref; amount: Naira };
  /** "open" until someone acts on it. Whether it's on hold follows from the check. */
  state: "open" | "queried" | "scheduled" | "paid";
  scheduledFor: ISODate | null;
  paidOn: ISODate | null;
  decidedBy: Ref | null;
  decidedAt: ISODateTime | null;
}

export interface Db {
  /** The Lagos day this seed was built for (see db.ts). */
  day: ISODate;
  currentUser: CurrentUser;
  people: PersonRecord[];
  projects: ProjectRecord[];
  /*
   * What belongs to one project, keyed by its id. In the database each of
   * these is a table with a project_id column.
   */
  phases: Record<string, ProjectPhase[]>;
  budgets: Record<string, BudgetLine[]>;
  issues: Record<string, ProjectIssue[]>;
  teams: Record<string, ProjectTeam>;
  milestones: Milestone[];
  siteReports: SiteReport[];
  variationOrders: VariationOrder[];
  clients: Client[];
  invoices: InvoiceRecord[];
  /** What Settings doesn't decide; GET /invoicing/settings adds the rest from `settings`. */
  invoicing: Pick<InvoicingSettings, "vatRate" | "paymentTerms" | "retentionRates">;
  settings: SettingsRecord;
  sessions: Session[];
  /** Each site's plan for today, by project id. */
  fieldPlans: Record<string, FieldTask[]>;
  stockItems: StockItem[];
  locations: StockLocation[];
  stock: StockLevelRecord[];
  stockMovements: StockMovement[];
  suppliers: SupplierRecord[];
  /** The next payment run is worked out on each request, from the day. */
  purchasing: Omit<PurchasingSettings, "nextPaymentRun">;
  materialRequests: MaterialRequest[];
  purchaseOrders: PurchaseOrder[];
  quoteRequests: QuoteRequestRecord[];
  supplierBills: SupplierBillRecord[];
  /** The last number given out, per kind of document: PO-2026-0233, INV-2026-0149, TRF-0341, GRN-0907. */
  sequences: {
    purchaseOrder: number;
    invoice: number;
    transfer: number;
    receipt: number;
    quoteRequest: number;
    equipment: number;
    maintenance: number;
    certification: number;
    activity: number;
    lead: number;
    folder: number;
    document: number;
    role: number;
    user: number;
    audit: number;
  };
  equipment: EquipmentRecord[];
  timesheets: TimesheetRecord[];
  certifications: CertificationRecord[];
  /** Today's clock-ins. The real system keeps every day's; the mock has today's. */
  clockIns: ClockInRecord[];
  leave: LeaveRecord[];
  developments: DevelopmentRecord[];
  /** Every unit, each development's in stacking-plan order. */
  units: UnitRecord[];
  clientActivity: ClientActivityRecord[];
  leads: LeadRecord[];
  /** The reports emailed to the signed-in user on Monday mornings. */
  reportSchedules: ReportKey[];
  folders: FolderRecord[];
  documents: DocumentRecord[];
  roles: RoleRecord[];
  users: UserRecord[];
  audit: AuditRecord[];
  cashFlow: CashFlowMonth[];
  notifications: Notification[];
}

const ref = ({ id, name }: Ref): Ref => ({ id, name });
const MILLION = 1_000_000;

export function createSeed(now: Date): Db {
  const day = (offset: number) => lagosDay(now, offset);
  const at = (offset: number, time: string) => lagosAt(now, offset, time);

  /*
   * Where people work. Projects are named here as well as below, so people can
   * be declared first: everything else refers to them.
   */
  const workplace = {
    office: { kind: "office", id: "off_hq", name: "Head office" },
    yard: { kind: "store", id: "loc_yard", name: "Central yard, Ikeja" },
    lekki: { kind: "project", id: "prj_lekki", name: "Lekki Palms Residences" },
    ikoyi: { kind: "project", id: "prj_ikoyi", name: "Ikoyi Crest Towers" },
    maitama: { kind: "project", id: "prj_maitama", name: "Maitama Court" },
    ibadan: { kind: "project", id: "prj_ibadan", name: "Ibadan Ring Road Plaza" },
    yaba: { kind: "project", id: "prj_yaba", name: "Yaba Tech Hub fit-out" },
  } satisfies Record<string, Workplace>;

  const employee = (
    id: string,
    name: string,
    role: string,
    where: Workplace,
    phone: string,
    employment: EmploymentType = "staff",
  ): PersonRecord => ({ id, name, role, phone, employment, workplace: where });

  // From the Staff board, with the roles the other boards give them.
  const person = {
    adaeze: employee(
      "usr_adaeze",
      "Adaeze Okafor",
      "Operations Director",
      workplace.office,
      "0803 100 2201",
    ),
    chinedu: employee(
      "per_chinedu",
      "Chinedu Eze",
      "Project manager",
      workplace.lekki,
      "0803 412 7781",
    ),
    folake: employee(
      "per_folake",
      "Folake Adeyemi",
      "Project manager",
      workplace.ikoyi,
      "0805 220 1934",
    ),
    ibrahim: employee(
      "per_ibrahim",
      "Ibrahim Musa",
      "Site manager",
      workplace.maitama,
      "0803 771 0452",
    ),
    kunle: employee(
      "per_kunle",
      "Kunle Ajayi",
      "Project manager",
      workplace.ibadan,
      "0806 318 2207",
    ),
    zainab: employee("per_zainab", "Zainab Bello", "Fit-out lead", workplace.yaba, "0809 455 6610"),
    tolu: employee("per_tolu", "Tolu Adebayo", "Site engineer", workplace.lekki, "0802 990 1145"),
    ifeanyi: employee(
      "per_ifeanyi",
      "Ifeanyi Okeke",
      "Site engineer",
      workplace.yaba,
      "0807 662 1180",
    ),
    hauwa: employee("per_hauwa", "Hauwa Sani", "Site engineer", workplace.maitama, "0806 552 7013"),
    ngozi: employee(
      "per_ngozi",
      "Ngozi Ume",
      "Quantity surveyor",
      workplace.office,
      "0803 564 2290",
    ),
    musa: employee("per_musa", "Musa Danladi", "HSE officer", workplace.lekki, "0807 213 8856"),
    bisi: employee(
      "per_bisi",
      "Bisi Alade",
      "Procurement officer",
      workplace.office,
      "0805 671 3302",
    ),
    yusuf: employee("per_yusuf", "Yusuf Bala", "Storekeeper", workplace.yard, "0808 120 4471"),
    sunday: employee(
      "per_sunday",
      "Sunday Okon",
      "Foreman",
      workplace.lekki,
      "0806 104 7719",
      "contract",
    ),
    emeka: employee(
      "per_emeka",
      "Emeka Obi",
      "Crane operator",
      workplace.ikoyi,
      "0808 330 1276",
      "contract",
    ),
    yakubu: employee(
      "per_yakubu",
      "Yakubu Garba",
      "Plant operator",
      workplace.ibadan,
      "0803 889 0461",
    ),
    samuel: employee(
      "per_samuel",
      "Samuel Etim",
      "Crane operator",
      workplace.lekki,
      "0802 771 3390",
      "contract",
    ),
    blessing: employee(
      "per_blessing",
      "Blessing Effiong",
      "HR officer",
      workplace.office,
      "0802 417 6688",
    ),
    rukayat: employee(
      "per_rukayat",
      "Rukayat Bello",
      "Sales executive",
      workplace.office,
      "0805 902 4417",
    ),
    nnaji: employee(
      "per_nnaji",
      "Ifeanyi Nnaji",
      "Telehandler operator",
      workplace.yaba,
      "0807 905 3321",
      "casual",
    ),
  } satisfies Record<string, PersonRecord>;

  // From the Clients board.
  const client = {
    crestview: {
      id: "cli_crestview",
      name: "Crestview Holdings Ltd",
      kind: "contract",
      contact: "Bayo Akande, Head of Development",
      email: "payables@crestview.example",
      phone: "0803 554 2190",
    },
    oyo: {
      id: "cli_oyo",
      name: "Oyo Retail Ventures Ltd",
      kind: "contract",
      contact: "Kemi Adegoke, Projects Director",
      email: "accounts@oyoretail.example",
      phone: "0805 330 7712",
    },
    yabaLabs: {
      id: "cli_yabalabs",
      name: "Yaba Labs Ltd",
      kind: "contract",
      contact: "Seun Ogundipe, COO",
      email: "ap@yabalabs.example",
      phone: "0809 778 1025",
    },
    harbourline: {
      id: "cli_harbourline",
      name: "Harbourline Partners",
      kind: "contract",
      contact: "Ifeanyi Obi, Facilities manager",
      email: "accounts@harbourline.example",
      phone: "0802 640 3317",
    },
    arewa: {
      id: "cli_arewa",
      name: "Arewa Capital Partners",
      kind: "buyer",
      contact: "Hadiza Bello, Investment manager",
      email: "finance@arewacap.example",
      phone: "0803 912 6650",
    },
    ngoziOkonkwo: {
      id: "cli_nokonkwo",
      name: "Ngozi Okonkwo",
      kind: "buyer",
      contact: null,
      email: "n.okonkwo@mail.example",
      phone: "0806 221 9083",
    },
    ifeoma: {
      id: "cli_ichukwu",
      name: "Ifeoma Chukwu",
      kind: "buyer",
      contact: null,
      email: "ifeoma.c@mail.example",
      phone: "0802 118 4426",
    },
    emekaNwosu: {
      id: "cli_enwosu",
      name: "Emeka Nwosu",
      kind: "buyer",
      contact: null,
      email: "emeka.nwosu@mail.example",
      phone: "0807 455 2961",
    },
  } satisfies Record<string, Client>;

  /** Stores: one on each site with materials, and the central yard. */
  const store = {
    lekki: { id: "loc_lpr", name: "Lekki Palms store" },
    ikoyi: { id: "loc_ict", name: "Ikoyi Crest store" },
    maitama: { id: "loc_mtc", name: "Maitama Court store" },
    ibadan: { id: "loc_irp", name: "Ibadan Ring Road store" },
    yaba: { id: "loc_yth", name: "Yaba Tech Hub store" },
    yard: { id: "loc_yard", name: "Central yard, Ikeja" },
  } satisfies Record<string, Ref>;

  const projects: ProjectRecord[] = [
    {
      id: "prj_lekki",
      code: "LPR",
      name: "Lekki Palms Residences",
      type: "residential",
      area: "Lekki Phase 1",
      city: "Lagos",
      client: null,
      status: "active",
      health: "on_track",
      stage: "Superstructure",
      progress: 0.62,
      budget: 1_840_000_000,
      spent: 1_070_000_000,
      billed: 1_100_000_000,
      startDate: day(-288),
      targetDate: day(246),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.chinedu),
      crew: { onSite: 48, rostered: 55 },
      address: "Plot 14, Admiralty Way, Lekki Phase 1",
      scope: "24 apartments, 6 floors + penthouse",
      contractType: "Design & build, fixed price",
      permitNumber: "BP-2025-0471",
      siteEngineer: ref(person.tolu),
      store: store.lekki,
    },
    {
      id: "prj_ikoyi",
      code: "ICT",
      name: "Ikoyi Crest Towers",
      type: "mixed_use",
      area: "Ikoyi",
      city: "Lagos",
      client: ref(client.crestview),
      status: "active",
      health: "at_risk",
      stage: "Superstructure",
      progress: 0.38,
      budget: 4_200_000_000,
      spent: 1_720_000_000,
      billed: 1_680_000_000,
      startDate: day(-380),
      targetDate: day(520),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.folake),
      crew: { onSite: 71, rostered: 82 },
      address: "Plot 3, Bourdillon Road, Ikoyi",
      scope: "22-storey tower: retail podium, 9 office floors, 40 apartments",
      contractType: "Build only, remeasured",
      permitNumber: "BP-2025-0219",
      siteEngineer: ref(person.ifeanyi),
      store: store.ikoyi,
    },
    {
      id: "prj_maitama",
      code: "MTC",
      name: "Maitama Court",
      type: "residential",
      area: "Maitama",
      city: "Abuja",
      client: null,
      status: "active",
      health: "on_track",
      stage: "Finishes",
      progress: 0.81,
      budget: 960_000_000,
      spent: 806_000_000,
      billed: 816_000_000,
      startDate: day(-610),
      targetDate: day(65),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.ibrahim),
      crew: { onSite: 26, rostered: 30 },
      address: "Plot 1102, Aguiyi Ironsi Street, Maitama",
      scope: "12 terraced houses with staff quarters",
      contractType: "In-house design & build",
      permitNumber: "BP-2024-1180",
      siteEngineer: ref(person.hauwa),
      store: store.maitama,
    },
    {
      id: "prj_ibadan",
      code: "IRP",
      name: "Ibadan Ring Road Plaza",
      type: "retail",
      area: "Ring Road",
      city: "Ibadan",
      client: ref(client.oyo),
      status: "active",
      health: "delayed",
      stage: "Substructure",
      progress: 0.24,
      budget: 1_350_000_000,
      spent: 419_000_000,
      billed: 405_000_000,
      startDate: day(-200),
      targetDate: day(395),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.kunle),
      crew: { onSite: 23, rostered: 27 },
      address: "Plot 7, Ring Road, Ibadan",
      scope: "Two-level retail plaza: 48 shops and a supermarket",
      contractType: "Lump sum, client's design",
      permitNumber: "BP-2026-0336",
      siteEngineer: null,
      store: store.ibadan,
    },
    {
      id: "prj_yaba",
      code: "YTH",
      name: "Yaba Tech Hub fit-out",
      type: "fit_out",
      area: "Yaba",
      city: "Lagos",
      client: ref(client.yabaLabs),
      status: "active",
      health: "on_track",
      stage: "MEP first fix",
      progress: 0.17,
      budget: 310_000_000,
      spent: 47_000_000,
      billed: 119_000_000,
      startDate: day(-45),
      targetDate: day(120),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.zainab),
      crew: { onSite: 18, rostered: 20 },
      address: "Floors 3–4, 18 Herbert Macaulay Way, Yaba",
      scope: "1,800 m² office fit-out over two floors",
      contractType: "Fit-out, fixed price",
      permitNumber: null,
      siteEngineer: null,
      store: store.yaba,
    },
    {
      id: "prj_ajah",
      code: "AGP",
      name: "Ajah Gardens Phase II",
      type: "residential",
      area: "Ajah",
      city: "Lagos",
      client: null,
      status: "planning",
      health: null,
      stage: null,
      progress: 0,
      budget: 2_110_000_000,
      spent: 38_000_000,
      billed: 0,
      startDate: day(13),
      targetDate: day(740),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.chinedu),
      crew: null,
      address: "Off Abraham Adesanya Road, Ajah",
      scope: "36 apartments in three blocks",
      contractType: "In-house design & build",
      permitNumber: null,
      siteEngineer: null,
      store: null,
    },
    {
      id: "prj_gbagada",
      code: "GBM",
      name: "Gbagada Mews",
      type: "residential",
      area: "Gbagada",
      city: "Lagos",
      client: null,
      status: "on_hold",
      health: null,
      stage: "Substructure",
      progress: 0.12,
      budget: 780_000_000,
      spent: 96_000_000,
      billed: 0,
      startDate: day(-300),
      targetDate: day(-60),
      pausedDate: day(-80),
      completedDate: null,
      manager: ref(person.kunle),
      crew: null,
      address: "12 Diya Street, Gbagada Phase 1",
      scope: "12 maisonettes",
      contractType: "In-house design & build",
      permitNumber: "BP-2025-0098",
      siteEngineer: null,
      store: null,
    },
    {
      id: "prj_vi",
      code: "VIR",
      name: "Victoria Island Office Refurb",
      type: "commercial",
      area: "Victoria Island",
      city: "Lagos",
      client: ref(client.harbourline),
      status: "completed",
      health: null,
      stage: null,
      progress: 1,
      budget: 240_000_000,
      spent: 231_000_000,
      billed: 240_000_000,
      startDate: day(-330),
      targetDate: day(-95),
      pausedDate: null,
      completedDate: day(-95),
      manager: ref(person.folake),
      crew: null,
      address: "Floors 4–5, 27 Adeola Odeku Street, Victoria Island",
      scope: "Refurbishment of two office floors, 1,200 m²",
      contractType: "Fit-out, fixed price",
      permitNumber: null,
      siteEngineer: null,
      store: null,
    },
  ];

  const project = Object.fromEntries(projects.map((p) => [p.code, ref(p)])) as Record<string, Ref>;
  const p = (code: string): Ref => project[code]!;

  // Lekki Palms' programme and cost codes are the design board's, exactly.
  // Planned dates count from the start of its 534-day programme.
  const lekkiStart = -288;
  const lekkiPhase = (
    index: number,
    name: string,
    from: number,
    to: number,
    progress: number,
    status: ProjectPhase["status"],
  ): ProjectPhase => ({
    id: `prj_lekki_ph${index}`,
    name,
    plannedStart: day(lekkiStart + from),
    plannedFinish: day(lekkiStart + to),
    progress,
    status,
  });
  const lekkiPhases: ProjectPhase[] = [
    lekkiPhase(1, "Mobilisation", 10, 45, 1, "done"),
    lekkiPhase(2, "Substructure", 30, 148, 1, "done"),
    lekkiPhase(3, "Superstructure", 89, 386, 0.74, "on_track"),
    lekkiPhase(4, "Blockwork", 148, 415, 0.55, "slipping"),
    lekkiPhase(5, "Roofing", 267, 386, 0.1, "on_track"),
    lekkiPhase(6, "MEP services", 208, 475, 0.22, "on_track"),
    lekkiPhase(7, "Finishes", 356, 519, 0, "not_started"),
    lekkiPhase(8, "External works", 415, 534, 0, "not_started"),
  ];
  // ₦ millions: budget, committed, spent.
  const lekkiCosts: [string, string, number, number, number][] = [
    ["01", "Preliminaries", 138, 112, 96],
    ["02", "Substructure", 262, 258, 254],
    ["03", "Superstructure", 486, 470, 452],
    ["04", "Blockwork & masonry", 148, 120, 84],
    ["05", "Roofing", 96, 64, 18],
    ["06", "MEP services", 278, 190, 154],
    ["07", "Finishes", 254, 40, 12],
    ["08", "External works", 88, 0, 0],
    ["09", "Contingency", 90, 0, 0],
  ];

  const phases: Record<string, ProjectPhase[]> = {};
  const budgets: Record<string, BudgetLine[]> = {};
  for (const record of projects) {
    if (record.id === "prj_lekki") {
      phases[record.id] = lekkiPhases;
      budgets[record.id] = lekkiCosts.map(([code, name, budget, committed, spent]) => ({
        code,
        name,
        budget: budget * MILLION,
        committed: committed * MILLION,
        spent: spent * MILLION,
      }));
    } else {
      const generated = generatePhases(record);
      phases[record.id] = generated;
      budgets[record.id] = generateBudget(record, generated);
    }
  }

  const issue = (
    id: string,
    severity: ProjectIssue["severity"],
    title: string,
    description: string | null,
    assignee: Ref | null,
    raisedAt: ISODateTime,
  ): ProjectIssue => ({ id, severity, title, description, assignee, raisedAt });
  const issues: Record<string, ProjectIssue[]> = {
    prj_lekki: [
      issue(
        "iss_101",
        "high",
        "Cement stock below reorder level",
        "38 bags left · request MR-0412 awaiting approval",
        null,
        at(0, "07:45"),
      ),
      issue(
        "iss_098",
        "medium",
        "Rain delays on blockwork, level 5",
        "6 hours lost this week · tarps ordered",
        null,
        at(-2, "15:10"),
      ),
      issue(
        "iss_094",
        "low",
        "Hoarding panel damaged at east gate",
        null,
        ref(person.musa),
        at(-5, "10:30"),
      ),
    ],
    prj_ikoyi: [
      issue(
        "iss_100",
        "high",
        "16mm rebar below reorder level",
        "2.1 t left, 8 t needed for the level 10 slab · MR-0411 raised",
        null,
        at(-1, "09:45"),
      ),
      issue(
        "iss_099",
        "medium",
        "Level 10 slab pour at risk",
        "Waiting on rebar; the pour may slip past this week",
        ref(person.folake),
        at(-1, "17:20"),
      ),
    ],
    prj_ibadan: [
      issue(
        "iss_096",
        "high",
        "Pile caps behind programme",
        "Grid C poured; grids D–F outstanding, 3 days behind",
        ref(person.kunle),
        at(-3, "16:00"),
      ),
      issue(
        "iss_097",
        "medium",
        "Dumper EQ-009 in the workshop",
        "Back on Thursday; hiring one in the meantime",
        null,
        at(-2, "11:15"),
      ),
    ],
    prj_maitama: [
      issue(
        "iss_095",
        "low",
        "Snagging on terrace T4",
        "12 items open after the client walk-round",
        ref(person.hauwa),
        at(-1, "14:30"),
      ),
    ],
  };

  const member = (
    who: PersonRecord,
    role: string,
    onSiteToday: boolean,
    leads: number | null = null,
  ) => ({ person: ref(who), role, leads, onSiteToday });
  const teams: Record<string, ProjectTeam> = {
    prj_lekki: {
      members: [
        member(person.chinedu, "Project manager", true),
        member(person.tolu, "Site engineer", true),
        member(person.ngozi, "Quantity surveyor", false),
        member(person.musa, "HSE officer", true),
        member(person.bisi, "Storekeeper", true),
        member(person.sunday, "Foreman, masonry", true, 22),
      ],
      subcontractors: [
        {
          id: "sub_lpr_aqua",
          name: "Aqua MEP Services Ltd",
          trade: "Plumbing & electrical",
          contractValue: 212 * MILLION,
          crewToday: 14,
        },
        {
          id: "sub_lpr_prime",
          name: "Prime Roofing Co.",
          trade: "Roof structure & covering",
          contractValue: 64 * MILLION,
          crewToday: 6,
        },
      ],
    },
    prj_ikoyi: {
      members: [
        member(person.folake, "Project manager", true),
        member(person.ifeanyi, "Site engineer", true),
        member(person.ngozi, "Quantity surveyor", false),
        member(person.emeka, "Crane operator", true),
      ],
      subcontractors: [
        {
          id: "sub_ict_apex",
          name: "Apex Formwork Ltd",
          trade: "Formwork & falsework",
          contractValue: 310 * MILLION,
          crewToday: 18,
        },
        {
          id: "sub_ict_aqua",
          name: "Aqua MEP Services Ltd",
          trade: "Plumbing & electrical",
          contractValue: 486 * MILLION,
          crewToday: 9,
        },
      ],
    },
    prj_maitama: {
      members: [
        member(person.ibrahim, "Site manager", true),
        member(person.hauwa, "Site engineer", true),
      ],
      subcontractors: [
        {
          id: "sub_mtc_capital",
          name: "Capital Finishes Ltd",
          trade: "Painting & tiling",
          contractValue: 58 * MILLION,
          crewToday: 8,
        },
      ],
    },
    prj_ibadan: {
      members: [
        member(person.kunle, "Project manager", true),
        member(person.yakubu, "Plant operator", true),
      ],
      subcontractors: [
        {
          id: "sub_irp_deep",
          name: "Deep Foundations Ltd",
          trade: "Piling & pile caps",
          contractValue: 145 * MILLION,
          crewToday: 11,
        },
      ],
    },
    prj_yaba: {
      members: [member(person.zainab, "Fit-out lead", true)],
      subcontractors: [
        {
          id: "sub_yth_aqua",
          name: "Aqua MEP Services Ltd",
          trade: "Mechanical & electrical",
          contractValue: 96 * MILLION,
          crewToday: 10,
        },
      ],
    },
    prj_ajah: {
      members: [
        member(person.chinedu, "Project manager", false),
        member(person.ngozi, "Quantity surveyor", false),
      ],
      subcontractors: [],
    },
    prj_gbagada: {
      members: [member(person.kunle, "Project manager", false)],
      subcontractors: [],
    },
    prj_vi: {
      members: [member(person.folake, "Project manager", false)],
      subcontractors: [],
    },
  };

  const milestone = (
    id: string,
    code: string,
    title: string,
    dueDate: ISODate,
    status: Milestone["status"],
  ): Milestone => ({ id, project: p(code), title, dueDate, status });
  const milestones: Milestone[] = [
    milestone("mst_1", "ICT", "Level 10 slab pour", day(2), "at_risk"),
    milestone("mst_2", "LPR", "Roof structure inspection", day(4), "on_track"),
    milestone("mst_3", "MTC", "Handover — Terraces 1–4", day(8), "on_track"),
    milestone("mst_4", "YTH", "MEP first fix complete", day(11), "on_track"),
    milestone("mst_5", "AGP", "Groundbreaking", day(13), "planned"),
    milestone("mst_6", "LPR", "Level 6 slab pour", day(30), "planned"),
    milestone("mst_7", "IRP", "Pile caps complete", day(-3), "missed"),
    milestone("mst_8", "LPR", "Substructure complete", day(-140), "done"),
    milestone("mst_9", "LPR", "Topping out", day(111), "planned"),
    milestone("mst_10", "LPR", "Practical completion", day(246), "planned"),
    milestone("mst_11", "ICT", "Practical completion", day(520), "planned"),
    milestone("mst_12", "MTC", "Practical completion", day(65), "on_track"),
    milestone("mst_13", "IRP", "Practical completion", day(395), "at_risk"),
    milestone("mst_14", "YTH", "Practical completion", day(120), "planned"),
    milestone("mst_15", "AGP", "Practical completion", day(740), "planned"),
    milestone("mst_16", "VIR", "Practical completion", day(-95), "done"),
  ];

  const report = (
    id: string,
    code: string,
    author: Ref,
    submittedAt: ISODateTime,
    details: Pick<
      SiteReport,
      "title" | "crewOnSite" | "weather" | "hoursLost" | "photoCount" | "summary"
    >,
  ): SiteReport => ({ id, project: p(code), author: ref(author), submittedAt, ...details });
  const siteReports: SiteReport[] = [
    report("rep_1", "ICT", person.folake, at(-1, "17:10"), {
      title: "Level 9 columns",
      crewOnSite: 71,
      weather: "Sunny",
      hoursLost: 0,
      photoCount: 5,
      summary: "Level 9 columns cast. Waiting on 16mm rebar delivery before the L10 slab.",
    }),
    report("rep_2", "LPR", person.chinedu, at(-1, "16:52"), {
      title: "Blockwork level 5, scaffold lift 3",
      crewOnSite: 48,
      weather: "Rain from 2 PM",
      hoursLost: 2,
      photoCount: 6,
      summary:
        "Blockwork on level 5 at 70%. Lost two hours to rain in the afternoon; tarps on order. Cement down to 38 bags, request raised.",
    }),
    report("rep_3", "MTC", person.ibrahim, at(-1, "15:40"), {
      title: "Snagging T3, painting T4",
      crewOnSite: 26,
      weather: "Cloudy",
      hoursLost: 0,
      photoCount: 8,
      summary: "Snagging on T3 closed out. Painting started on T4.",
    }),
    report("rep_4", "IRP", person.kunle, at(-1, "14:05"), {
      title: "Pile caps, grid C",
      crewOnSite: 23,
      weather: "Rain in the morning",
      hoursLost: 1,
      photoCount: 3,
      summary: "Pile caps on grid C poured. Dumper back from the workshop on Thursday.",
    }),
    report("rep_5", "YTH", person.zainab, at(-2, "16:30"), {
      title: "Level 2 containment",
      crewOnSite: 18,
      weather: "Sunny",
      hoursLost: 0,
      photoCount: 2,
      summary: "Containment for level 2 cabling done. Ceiling grid starts Monday.",
    }),
    report("rep_6", "LPR", person.tolu, at(-2, "17:05"), {
      title: "Level 6 slab formwork",
      crewOnSite: 51,
      weather: "Sunny",
      hoursLost: 0,
      photoCount: 9,
      summary: `Formwork to the level 6 slab 80% complete. Rebar fixing for beams started. Concrete pour booked for ${formatDate(day(30), "short")}.`,
    }),
    report("rep_7", "LPR", person.chinedu, at(-3, "16:40"), {
      title: "MEP sleeves and conduits, levels 3–4",
      crewOnSite: 46,
      weather: "Cloudy",
      hoursLost: 0,
      photoCount: 4,
      summary:
        "Aqua MEP completed sleeves on L3 and started conduit runs on L4. Toolbox talk on working at height held for all crews.",
    }),
    report("rep_8", "LPR", person.tolu, at(-4, "17:15"), {
      title: "Roof truss delivery inspection",
      crewOnSite: 44,
      weather: "Rain in the morning",
      hoursLost: 1,
      photoCount: 7,
      summary:
        "Prime Roofing delivered 40% of the trusses. Two rejected for split members; replacements due Friday.",
    }),
  ];

  const variationOrders: VariationOrder[] = [
    {
      id: "vo_007",
      code: "VO-007",
      project: p("LPR"),
      title: "Upgrade penthouse windows to thermally broken aluminium",
      amount: 18_600_000,
      timeImpactDays: 9,
      status: "pending",
      raisedBy: ref(person.chinedu),
      raisedAt: at(-5, "11:20"),
      decidedBy: null,
      decidedAt: null,
    },
    {
      id: "vo_006",
      code: "VO-006",
      project: p("LPR"),
      title: "Additional borehole and water treatment unit",
      amount: 7_450_000,
      timeImpactDays: 0,
      status: "approved",
      raisedBy: ref(person.chinedu),
      raisedAt: at(-60, "10:05"),
      decidedBy: ref(person.adaeze),
      decidedAt: at(-54, "15:30"),
    },
    {
      id: "vo_010",
      code: "VO-010",
      project: p("ICT"),
      title: "Lift lobby finishes upgrade",
      amount: 35_200_000,
      timeImpactDays: 0,
      status: "approved",
      raisedBy: ref(person.folake),
      raisedAt: at(-52, "12:40"),
      decidedBy: ref(person.adaeze),
      decidedAt: at(-46, "09:15"),
    },
    {
      id: "vo_009",
      code: "VO-009",
      project: p("ICT"),
      title: "Additional basement waterproofing",
      amount: 51_200_000,
      timeImpactDays: 6,
      status: "approved",
      raisedBy: ref(person.folake),
      raisedAt: at(-58, "16:20"),
      decidedBy: ref(person.adaeze),
      decidedAt: at(-50, "11:00"),
    },
  ];

  /*
   * Invoices. What's stored is what someone entered: lines, rates, terms and
   * payments. Totals, balances, due dates and statuses are worked out when
   * they're read (mocks/invoicing.ts), so the six unpaid ones come to the
   * dashboard's ₦412.6m because their lines do.
   */
  const vatRate = 0.075;
  // A building contract's valuations carry VAT, and the client holds back 5%
  // until handover. Homes are sold without VAT, so instalments carry neither.
  const valuation = { chargeVat: true, retentionRate: 0.05 };
  const noTax = { chargeVat: false, retentionRate: 0 };
  const prelims = (offset: number) =>
    `Preliminaries: ${formatMonth(day(offset).slice(0, 7), "long")}`;

  interface InvoiceSeed {
    number: number;
    client: Client;
    /** A project code. */
    project: string | null;
    reference: string;
    /** Days from today. */
    issued: number;
    terms: number;
    billing: { chargeVat: boolean; retentionRate: number };
    lines: [description: string, quantity: number, unit: string, rate: Naira][];
    clientReference?: string;
    notes?: string;
    /** Still a draft, created the day before. Otherwise it was sent on the day it's dated. */
    draft?: boolean;
    /** Leave out `amount` for whatever's still owed. */
    payments?: { on: number; amount?: Naira; method?: PaymentMethod; reference?: string }[];
    /** What else happened to it, besides being drafted, sent and paid. */
    events?: { at: ISODateTime; title: string; by?: PersonRecord; detail?: string }[];
  }

  const invoice = (seed: InvoiceSeed): InvoiceRecord => {
    const code = String(seed.number).padStart(4, "0");
    const id = `inv_${code}`;
    const by = ref(person.ngozi);
    const record: InvoiceRecord = {
      id,
      number: `INV-2026-${code}`,
      client: ref(seed.client),
      project: seed.project ? p(seed.project) : null,
      reference: seed.reference,
      state: seed.draft ? "draft" : "issued",
      issuedOn: day(seed.issued),
      sendTo: seed.client.email,
      clientReference: seed.clientReference ?? null,
      paymentTermsDays: seed.terms,
      lines: seed.lines.map(([description, quantity, unit, rate], index) => ({
        id: `${id}_${index + 1}`,
        description,
        quantity,
        unit,
        rate,
      })),
      vatRate,
      ...seed.billing,
      notes: seed.notes ?? null,
      payments: [],
      activity: [],
      createdBy: by,
    };

    const events: InvoiceEvent[] = (seed.events ?? []).map((event) => ({
      id: "",
      at: event.at,
      title: event.title,
      by: event.by ? ref(event.by) : null,
      detail: event.detail ?? null,
    }));
    if (seed.draft) {
      events.push({
        id: "",
        at: at(seed.issued - 1, "16:10"),
        title: `Draft created from ${seed.reference}`,
        by,
        detail: null,
      });
    } else {
      events.push({
        id: "",
        at: at(seed.issued, "10:00"),
        title: `Sent to ${record.sendTo}`,
        by,
        detail: null,
      });
    }

    let owed = invoiceTotals(record).total;
    for (const [index, entry] of (seed.payments ?? []).entries()) {
      const payment: InvoicePayment = {
        id: `pay_${code}_${index + 1}`,
        amount: entry.amount ?? owed,
        receivedOn: day(entry.on),
        method: entry.method ?? "bank_transfer",
        reference: entry.reference ?? null,
        recordedBy: by,
      };
      owed -= payment.amount;
      record.payments.push(payment);
      events.push({ id: "", at: at(entry.on, "11:20"), ...paymentEvent(payment, owed <= 0) });
    }

    record.activity = events
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((event, index) => ({ ...event, id: `${id}_e${index + 1}` }));
    return record;
  };

  const invoices: InvoiceRecord[] = [
    invoice({
      number: 149,
      client: client.oyo,
      project: "IRP",
      reference: "Valuation 3",
      issued: 0,
      terms: 30,
      billing: valuation,
      lines: [
        ["Valuation 3: substructure, pile caps and ground beams", 1, "item", 46_500_000],
        ["Materials on site: rebar 16mm", 12, "t", 1_050_000],
        [prelims(0), 1, "month", 4_350_000],
      ],
      clientReference: "ORV-PO-0088",
      notes: `Valuation 3 certified by the client’s QS on ${formatDate(day(-2))}. Retention is released 50% at practical completion and 50% after the defects period.`,
      draft: true,
    }),
    invoice({
      number: 147,
      client: client.crestview,
      project: "ICT",
      reference: "Valuation 6",
      issued: -7,
      terms: 30,
      billing: valuation,
      lines: [
        ["Valuation 6: superstructure, levels 9 to 11", 1, "item", 180_000_000],
        ["Materials on site: formwork and rebar", 1, "item", 13_775_609.76],
      ],
      clientReference: "CVH-ICT-PO-114",
      events: [{ at: at(-6, "09:12"), title: "Viewed by client" }],
    }),
    invoice({
      number: 146,
      client: client.ngoziOkonkwo,
      project: "LPR",
      reference: "Unit B-07, instalment 3 of 4",
      issued: -12,
      terms: 30,
      billing: noTax,
      lines: [["Unit B-07, instalment 3 of 4 (25% of ₦185,000,000)", 1, "item", 46_250_000]],
    }),
    invoice({
      number: 145,
      client: client.arewa,
      project: "MTC",
      reference: "Terraces T7–T8, instalment 2",
      issued: -17,
      terms: 30,
      billing: noTax,
      lines: [
        ["Terrace T7, instalment 2", 1, "item", 36_200_000],
        ["Terrace T8, instalment 2", 1, "item", 36_200_000],
      ],
      payments: [{ on: -9, amount: 33_500_000, reference: "ACP-2210" }],
      events: [{ at: at(-16, "14:32"), title: "Viewed by client" }],
    }),
    invoice({
      number: 144,
      client: client.yabaLabs,
      project: "YTH",
      reference: "Valuation 1",
      issued: -21,
      terms: 30,
      billing: valuation,
      lines: [
        ["Valuation 1: strip-out, partitions and ceilings", 1, "item", 26_400_000],
        [prelims(-21), 1, "month", 2_800_000],
      ],
    }),
    invoice({
      number: 143,
      client: client.crestview,
      project: "ICT",
      reference: "Valuation 5",
      issued: -35,
      terms: 30,
      billing: valuation,
      lines: [
        ["Valuation 5: superstructure, levels 6 to 8", 1, "item", 160_000_000],
        [prelims(-35), 1, "month", 12_000_000],
      ],
      payments: [{ on: -5, reference: "CVH-TRF-88213" }],
    }),
    invoice({
      number: 141,
      client: client.harbourline,
      project: "VIR",
      reference: "Final account",
      issued: -25,
      terms: 14,
      billing: noTax,
      lines: [
        ["Final account: agreed variations", 1, "item", 11_100_000],
        ["Release of retention (5% of ₦240,000,000)", 1, "item", 12_000_000],
      ],
      payments: [{ on: -11, reference: "HLP-0412" }],
    }),
    invoice({
      number: 140,
      client: client.ifeoma,
      project: "LPR",
      reference: "Unit A-03, instalment 2 of 4",
      issued: -26,
      terms: 14,
      billing: noTax,
      lines: [["Unit A-03, instalment 2 of 4 (25% of ₦185,000,000)", 1, "item", 46_250_000]],
      payments: [{ on: -19 }],
    }),
    invoice({
      number: 138,
      client: client.emekaNwosu,
      project: "MTC",
      reference: "Terrace T6, final payment",
      issued: -26,
      terms: 14,
      billing: noTax,
      lines: [["Terrace T6, final payment", 1, "item", 12_500_000]],
      events: [
        {
          at: at(-7, "12:30"),
          title: "Buyer promised to pay by the end of the month",
          by: person.ngozi,
          detail: "Call",
        },
      ],
    }),
    invoice({
      number: 131,
      client: client.crestview,
      project: "ICT",
      reference: "Variations VO-009, VO-010",
      issued: -42,
      terms: 30,
      billing: noTax,
      lines: [
        ["VO-009: additional basement waterproofing", 1, "item", 51_200_000],
        ["VO-010: lift lobby finishes upgrade", 1, "item", 35_200_000],
      ],
      events: [
        {
          at: at(-11, "09:00"),
          title: "Reminder sent to payables@crestview.example",
          by: person.ngozi,
        },
        {
          at: at(-11, "15:20"),
          title: "Client disputes VO-010 quantities",
          by: person.folake,
          detail: `Call. A joint site measure is booked for ${formatDate(day(1), "short")}.`,
        },
        {
          at: at(-6, "10:05"),
          title: "Second reminder sent to payables@crestview.example",
          by: person.ngozi,
        },
      ],
    }),
    // Older ones, all paid, so the list has more than one page.
    invoice({
      number: 130,
      client: client.harbourline,
      project: "VIR",
      reference: "Valuation 6",
      issued: -44,
      terms: 14,
      billing: valuation,
      lines: [["Valuation 6: services second fix and ceilings", 1, "item", 28_000_000]],
      payments: [{ on: -31, reference: "HLP-0377" }],
    }),
    invoice({
      number: 129,
      client: client.ngoziOkonkwo,
      project: "LPR",
      reference: "Unit B-07, instalment 2 of 4",
      issued: -47,
      terms: 30,
      billing: noTax,
      lines: [["Unit B-07, instalment 2 of 4 (25% of ₦185,000,000)", 1, "item", 46_250_000]],
      payments: [{ on: -20 }],
    }),
    invoice({
      number: 128,
      client: client.oyo,
      project: "IRP",
      reference: "Valuation 2",
      issued: -50,
      terms: 30,
      billing: valuation,
      lines: [
        ["Valuation 2: piling", 1, "item", 186_000_000],
        [prelims(-50), 1, "month", 4_350_000],
      ],
      payments: [{ on: -22, reference: "ORV-PAY-2291" }],
    }),
    invoice({
      number: 127,
      client: client.emekaNwosu,
      project: "MTC",
      reference: "Terrace T6, instalment 3",
      issued: -53,
      terms: 14,
      billing: noTax,
      lines: [["Terrace T6, instalment 3", 1, "item", 60_000_000]],
      payments: [{ on: -41, method: "cheque", reference: "004417" }],
    }),
    invoice({
      number: 126,
      client: client.arewa,
      project: "MTC",
      reference: "Terraces T7–T8, instalment 1",
      issued: -56,
      terms: 30,
      billing: noTax,
      lines: [
        ["Terrace T7, instalment 1", 1, "item", 120_000_000],
        ["Terrace T8, instalment 1", 1, "item", 120_000_000],
      ],
      payments: [{ on: -30, reference: "ACP-2147" }],
    }),
    invoice({
      number: 125,
      client: client.harbourline,
      project: "VIR",
      reference: "Valuation 5",
      issued: -59,
      terms: 14,
      billing: valuation,
      lines: [["Valuation 5: partitions and raised floors", 1, "item", 34_000_000]],
      payments: [{ on: -46, reference: "HLP-0351" }],
    }),
    invoice({
      number: 124,
      client: client.ifeoma,
      project: "LPR",
      reference: "Unit A-03, instalment 1 of 4",
      issued: -62,
      terms: 14,
      billing: noTax,
      lines: [["Unit A-03, instalment 1 of 4 (25% of ₦185,000,000)", 1, "item", 46_250_000]],
      payments: [{ on: -50 }],
    }),
    invoice({
      number: 123,
      client: client.crestview,
      project: "ICT",
      reference: "Valuation 4",
      issued: -65,
      terms: 30,
      billing: valuation,
      lines: [
        ["Valuation 4: superstructure, levels 3 to 5", 1, "item", 154_000_000],
        [prelims(-65), 1, "month", 12_000_000],
      ],
      payments: [{ on: -38, reference: "CVH-TRF-87406" }],
    }),
    invoice({
      number: 122,
      client: client.ngoziOkonkwo,
      project: "LPR",
      reference: "Unit B-07, instalment 1 of 4",
      issued: -68,
      terms: 14,
      billing: noTax,
      lines: [["Unit B-07, instalment 1 of 4 (25% of ₦185,000,000)", 1, "item", 46_250_000]],
      payments: [{ on: -60 }],
    }),
    invoice({
      number: 121,
      client: client.harbourline,
      project: "VIR",
      reference: "Valuation 4",
      issued: -71,
      terms: 14,
      billing: valuation,
      lines: [["Valuation 4: strip-out and first fix", 1, "item", 41_000_000]],
      payments: [{ on: -58, reference: "HLP-0322" }],
    }),
    invoice({
      number: 120,
      client: client.emekaNwosu,
      project: "MTC",
      reference: "Terrace T6, instalment 2",
      issued: -74,
      terms: 14,
      billing: noTax,
      lines: [["Terrace T6, instalment 2", 1, "item", 60_000_000]],
      payments: [{ on: -63, method: "cheque", reference: "004402" }],
    }),
    invoice({
      number: 119,
      client: client.oyo,
      project: "IRP",
      reference: "Valuation 1",
      issued: -77,
      terms: 30,
      billing: valuation,
      lines: [
        ["Valuation 1: site clearance and enabling works", 1, "item", 96_000_000],
        ["Mobilisation", 1, "item", 25_000_000],
      ],
      payments: [{ on: -45, reference: "ORV-PAY-2188" }],
    }),
    invoice({
      number: 118,
      client: client.crestview,
      project: "ICT",
      reference: "Valuation 3",
      issued: -80,
      terms: 30,
      billing: valuation,
      lines: [
        ["Valuation 3: superstructure, levels 1 and 2", 1, "item", 138_000_000],
        [prelims(-80), 1, "month", 12_000_000],
      ],
      payments: [{ on: -52, reference: "CVH-TRF-86655" }],
    }),
  ];

  const invoicing: Db["invoicing"] = {
    vatRate,
    paymentTerms: [7, 14, 30, 45],
    retentionRates: [0, 0.05, 0.1],
  };

  /*
   * The Settings board. The company's legal details are left for the company
   * to fill in, as the design does; invoices show placeholders until then.
   */
  const notification = (
    key: string,
    event: string,
    audience: string,
    [inApp, email, sms]: [boolean, boolean, boolean],
  ): NotificationRule => ({ key, event, audience, channels: { inApp, email, sms } });
  const integration = (key: string, name: string, description: string, connected: boolean) => ({
    key,
    name,
    description,
    connected,
  });
  const settings: SettingsRecord = {
    company: {
      tradingName: "Brick By Brick",
      legalName: null,
      rcNumber: null,
      tin: null,
      address: null,
      phone: null,
      accountsEmail: "accounts@brickbybrick.example",
      bank: null,
      logo: null,
    },
    finance: {
      yearStartMonth: 1,
      defaultPaymentTermsDays: 30,
      defaultRetentionRate: 0.05,
      chargeVat: true,
      withholdingTax: true,
    },
    escalateAfter48Hours: true,
    notifications: [
      notification("approval", "Approval needed", "The approver", [true, true, false]),
      notification("low_stock", "Stock below reorder level", "Storekeeper and project manager", [
        true,
        true,
        false,
      ]),
      notification("overdue", "Invoice overdue", "Accountant", [true, true, false]),
      notification("certificate", "Certificate expiring in 30 days", "HR officer and the person", [
        true,
        true,
        true,
      ]),
      notification("site_report", "Daily site report submitted", "Project manager", [
        true,
        false,
        false,
      ]),
      notification("service", "Equipment service due", "Site manager and the yard", [
        true,
        true,
        false,
      ]),
      notification("incident", "Safety incident reported", "HSE officer and directors", [
        true,
        true,
        true,
      ]),
    ],
    morningDigest: true,
    security: {
      requireTwoStep: true,
      singleSignOn: false,
      geofencedClockIn: true,
      idleTimeoutMinutes: 30,
    },
    integrations: [
      integration(
        "email",
        "Email sending",
        "Invoices, statements and alerts go out from accounts@brickbybrick.example",
        true,
      ),
      integration(
        "bank",
        "Bank statement import",
        "Match incoming payments to invoices from a CSV or MT940 file",
        false,
      ),
      integration(
        "accounting",
        "Accounting export",
        "Send invoices, bills and payments to your accounting package",
        true,
      ),
      integration("sms", "SMS alerts", "Urgent alerts by text for people on site", false),
      integration(
        "field",
        "Field app",
        "Clock-ins, daily reports and photos from site phones",
        true,
      ),
    ],
  };
  // The Today board's plan for Lekki Palms, and a shorter one for Ikoyi Crest.
  const task = (id: string, label: string, when: string | null, done = false): FieldTask => ({
    id,
    label,
    when,
    done,
  });
  const fieldPlans: Record<string, FieldTask[]> = {
    prj_lekki: [
      task("tsk_1", "Toolbox talk: working at height", "07:30", true),
      task("tsk_2", "Blockwork level 5, east side", "All day"),
      task("tsk_3", "Rebar check, level 6 beams", "11:00"),
      task("tsk_4", "Prepare for the roof inspection", "PM"),
    ],
    prj_ikoyi: [
      task("tsk_5", "Pre-pour check, level 10 slab", "08:00"),
      task("tsk_6", "Concrete pump booked for the pour", "All day"),
    ],
  };

  const sessions: Session[] = [
    {
      id: "ses_current",
      device: "Edge on Windows",
      location: "Ikeja, Lagos",
      current: true,
      signedInAt: at(0, "08:12"),
      lastActiveAt: now.toISOString(),
    },
    {
      id: "ses_phone",
      device: "Field app on Android",
      location: "Lekki, Lagos",
      current: false,
      signedInAt: at(-6, "07:02"),
      lastActiveAt: new Date(now.getTime() - 2 * 3_600_000).toISOString(),
    },
  ];

  // The catalogue: what the company stocks, valued at the last price paid.
  const itemRows: [string, string, string, string, Naira][] = [
    ["CEM-425", "Cement 42.5R (50kg bag)", "Cement & aggregates", "bags", 9_800],
    ["AGG-SND", "Sharp sand", "Cement & aggregates", "t", 14_500],
    ["AGG-GR34", "Granite ¾″", "Cement & aggregates", "t", 32_000],
    ["STL-R16", "Rebar 16mm", "Steel", "t", 1_050_000],
    ["STL-R12", "Rebar 12mm", "Steel", "t", 1_020_000],
    ["STL-A142", "BRC mesh A142", "Steel", "sheets", 46_000],
    ["MAS-B9", "Hollow blocks 9″", "Masonry", "pcs", 650],
    ["FRM-PLY18", "Marine plywood 18mm", "Formwork", "sheets", 28_500],
    ["ROF-AL55", "Long-span aluminium roofing 0.55mm", "Roofing", "m²", 7_200],
    ["PLB-P4", "PVC pipe 4″ (6m)", "Plumbing", "lengths", 6_800],
    ["ELC-C25", "Cable 2.5mm² (100m roll)", "Electrical", "rolls", 62_000],
    ["FIN-T60", "Porcelain tiles 60×60", "Finishes", "m²", 11_500],
    ["FIN-EM20", "Emulsion paint (20L)", "Finishes", "pails", 38_000],
  ];
  const stockItems: StockItem[] = itemRows.map(([sku, name, category, unit, unitCost]) => ({
    id: `itm_${sku.toLowerCase()}`,
    sku,
    name,
    category,
    unit,
    unitCost,
  }));
  const bySku = Object.fromEntries(stockItems.map((entry) => [entry.sku, entry]));
  const item = (sku: string): StockItemRef => {
    const { id, name, unit } = bySku[sku]!;
    return { id, name, unit };
  };

  const locations: StockLocation[] = [
    { ...store.yard, kind: "yard", project: null },
    { ...store.lekki, kind: "site_store", project: p("LPR") },
    { ...store.ikoyi, kind: "site_store", project: p("ICT") },
    { ...store.maitama, kind: "site_store", project: p("MTC") },
    { ...store.yaba, kind: "site_store", project: p("YTH") },
    { ...store.ibadan, kind: "site_store", project: p("IRP") },
  ];

  // Item, store, on hand, reorder level.
  const levelRows: [string, Ref, number, number][] = [
    ["CEM-425", store.lekki, 38, 150],
    ["CEM-425", store.yard, 1_240, 400],
    ["AGG-SND", store.lekki, 18, 20],
    ["AGG-GR34", store.ikoyi, 64, 30],
    ["STL-R16", store.ikoyi, 2.1, 8],
    ["STL-R12", store.lekki, 6.2, 4],
    ["STL-A142", store.maitama, 0, 20],
    ["MAS-B9", store.lekki, 4_200, 1_500],
    ["FRM-PLY18", store.yard, 310, 120],
    ["ROF-AL55", store.yard, 1_850, 600],
    ["PLB-P4", store.ikoyi, 140, 60],
    ["ELC-C25", store.yaba, 24, 10],
    ["FIN-T60", store.maitama, 420, 150],
    ["FIN-EM20", store.maitama, 36, 40],
    ["FRM-PLY18", store.ibadan, 60, 40],
  ];
  const stock: StockLevelRecord[] = levelRows.map(
    ([sku, location, quantity, reorderLevel], index) => ({
      id: `stk_${String(index + 1).padStart(2, "0")}`,
      itemId: bySku[sku]!.id,
      location,
      quantity,
      reorderLevel,
    }),
  );

  /*
   * From the Suppliers board, plus Metro Roofing Sheets: a new supplier,
   * not yet vetted, that quoted for RFQ-0093. Tax clearance certificates run
   * for the calendar year; supplier agreements are renewed yearly.
   */
  const docs = (taxClearance: number | null, agreement: number | null): SupplierDocument[] => [
    { kind: "incorporation", expiresOn: null },
    ...(taxClearance === null
      ? []
      : [{ kind: "tax_clearance" as const, expiresOn: day(taxClearance) }]),
    ...(agreement === null ? [] : [{ kind: "agreement" as const, expiresOn: day(agreement) }]),
  ];
  const vendor = (
    id: string,
    name: string,
    category: string,
    status: SupplierStatus,
    contact: string | null,
    phone: string | null,
    email: string | null,
    paymentTerms: string,
    spendMillions: number,
    onTimeRate: number | null,
    bank: [bankName: string, accountNumber: string] | null,
    documents: SupplierDocument[],
    note: string | null,
  ): SupplierRecord => ({
    id,
    name,
    category,
    status,
    contact,
    phone,
    email,
    paymentTerms,
    note,
    bankAccount: bank && { bankName: bank[0], accountNumber: bank[1] },
    documents,
    spendThisYear: spendMillions * MILLION,
    onTimeRate,
  });
  const suppliers: SupplierRecord[] = [
    vendor(
      "sup_northgate",
      "Northgate Cement Distributors",
      "Cement & aggregates",
      "approved",
      "Ibukun Salami, Key accounts",
      "0803 210 4471",
      "orders@northgatecement.example",
      "Net 30",
      142.6,
      0.94,
      ["Zenith Bank", "1014624471"],
      docs(50, 220),
      "Main cement supplier. Delivers to the central yard and Lekki Palms twice a week.",
    ),
    vendor(
      "sup_apex",
      "Apex Steel Ltd",
      "Steel",
      "approved",
      "Musa Ahmed, Sales manager",
      "0805 118 9024",
      "sales@apexsteel.example",
      "Net 45",
      318.4,
      0.88,
      ["Access Bank", "0692219024"],
      docs(50, 160),
      "Rebar and mesh. Mill certificates supplied with every delivery.",
    ),
    vendor(
      "sup_lagoon",
      "Lagoon Aggregates",
      "Cement & aggregates",
      "under_review",
      "Peter Okoro, Dispatch",
      "0806 442 1180",
      "dispatch@lagoonaggregates.example",
      "Net 14",
      41.2,
      0.79,
      ["First Bank", "3087741180"],
      docs(50, 12),
      "Granite and sand. Three late deliveries this quarter, so it's under review.",
    ),
    vendor(
      "sup_coastline",
      "Coastline Building Supplies",
      "General & formwork",
      "approved",
      "Grace Udo, Accounts",
      "0802 776 3091",
      "accounts@coastlinesupplies.example",
      "Net 30",
      36.9,
      0.97,
      ["GTBank", "0158803091"],
      docs(50, 280),
      "Plywood, timber, fixings and roofing sheets.",
    ),
    vendor(
      "sup_unity",
      "Unity Timber & Sawmill",
      "General & formwork",
      "blocked",
      "Chidi Okafor, Sales",
      "0808 114 6620",
      null,
      "Net 7",
      3.1,
      0.61,
      ["UBA", "2044186620"],
      docs(-45, 90),
      "Blocked: its tax clearance certificate has expired. No new orders until it's renewed.",
    ),
    vendor(
      "sup_skyline",
      "Skyline Lifting Ltd",
      "Plant hire",
      "approved",
      "Daniel Eke, Hire desk",
      "0809 300 5512",
      "hire@skylinelifting.example",
      "Monthly in arrears",
      92.4,
      1,
      ["Stanbic IBTC", "0031275512"],
      docs(50, 190),
      "Tower crane TC-1 on hire at Ikoyi Crest Towers, with its operator.",
    ),
    vendor(
      "sup_lagosplant",
      "Lagos Plant Rental",
      "Plant hire",
      "approved",
      "Sola Lawal, Hire desk",
      "0803 905 2208",
      "hire@lagosplant.example",
      "Monthly in arrears",
      18.7,
      0.92,
      ["Fidelity Bank", "6120552208"],
      docs(50, 240),
      "Telehandler on hire at Yaba Tech Hub.",
    ),
    vendor(
      "sup_readymix",
      "Readymix Pump Services",
      "Plant hire",
      "approved",
      "Aliyu Garba, Operations",
      "0807 661 4430",
      "bookings@readymixpump.example",
      "Net 14",
      24.1,
      0.96,
      ["Zenith Bank", "1017724430"],
      docs(50, 130),
      "Concrete pump with operator, booked per pour.",
    ),
    vendor(
      "sup_aqua",
      "Aqua MEP Services Ltd",
      "Subcontractor",
      "approved",
      "Engr. Bola Ige, Director",
      "0802 551 7763",
      "projects@aquamep.example",
      "Monthly valuation",
      126,
      0.9,
      ["Access Bank", "0698017763"],
      docs(50, 300),
      "Plumbing and electrical subcontractor on Lekki Palms.",
    ),
    vendor(
      "sup_prime",
      "Prime Roofing Co.",
      "Subcontractor",
      "under_review",
      "Kayode Fashola, Owner",
      "0806 207 8845",
      "prime.roofing@mail.example",
      "Monthly valuation",
      22.8,
      0.75,
      ["Wema Bank", "0233458845"],
      docs(50, 20),
      "Two roof trusses were rejected at Lekki Palms; replacements are promised this week.",
    ),
    // Subcontractors already on sites, so every one on a project is a supplier too.
    vendor(
      "sup_apexformwork",
      "Apex Formwork Ltd",
      "Subcontractor",
      "approved",
      "Tunde Bakare, Contracts manager",
      "0803 664 2219",
      "contracts@apexformwork.example",
      "Monthly valuation",
      84.5,
      0.91,
      ["Zenith Bank", "1012552219"],
      docs(50, 210),
      "Formwork and falsework on Ikoyi Crest Towers.",
    ),
    vendor(
      "sup_capital",
      "Capital Finishes Ltd",
      "Subcontractor",
      "approved",
      "Rukayat Bello, Director",
      "0805 771 3348",
      "office@capitalfinishes.example",
      "Monthly valuation",
      19.2,
      0.88,
      ["GTBank", "0157713348"],
      docs(50, 150),
      "Painting and tiling at Maitama Court.",
    ),
    vendor(
      "sup_deep",
      "Deep Foundations Ltd",
      "Subcontractor",
      "approved",
      "Engr. Kola Ade, Projects",
      "0802 330 9914",
      "projects@deepfoundations.example",
      "Monthly valuation",
      61.7,
      0.85,
      ["Access Bank", "0693309914"],
      docs(50, 260),
      "Piling and pile caps at Ibadan Ring Road Plaza.",
    ),
    vendor(
      "sup_metro",
      "Metro Roofing Sheets",
      "General & formwork",
      "under_review",
      "Femi Balogun, Sales",
      "0809 442 7716",
      "sales@metroroofing.example",
      "50% upfront",
      0,
      null,
      null,
      docs(null, null),
      "New supplier. Quoted for RFQ-0093; its documents haven't been checked yet.",
    ),
  ];
  const supplier = (id: string): Ref => ref(suppliers.find((entry) => entry.id === id)!);

  const purchasing: Db["purchasing"] = {
    vatRate: 0.075,
    approvalThreshold: 5_000_000,
    approver: ref(person.adaeze),
    supplierCategories: [
      "Cement & aggregates",
      "Steel",
      "General & formwork",
      "Plant hire",
      "Subcontractor",
    ],
    supplierPaymentTerms: [
      "Net 7",
      "Net 14",
      "Net 30",
      "Net 45",
      "Monthly in arrears",
      "Monthly valuation",
      "50% upfront",
    ],
  };

  const request = (
    code: string,
    sku: string,
    quantity: number,
    note: string,
    projectCode: string,
    by: PersonRecord,
    requested: [offset: number, time: string],
    neededIn: number,
  ): MaterialRequest => ({
    id: `mr_${code.slice(3)}`,
    code,
    item: item(sku),
    quantity,
    note,
    project: p(projectCode),
    requestedBy: ref(by),
    requestedAt: at(...requested),
    neededBy: day(neededIn),
    status: "pending",
    decidedBy: null,
    decidedAt: null,
    transfer: null,
  });
  const materialRequests: MaterialRequest[] = [
    request(
      "MR-0412",
      "CEM-425",
      200,
      "Stock at 38 bags; blockwork L5–L6",
      "LPR",
      person.chinedu,
      [-1, "10:12"],
      1,
    ),
    request(
      "MR-0411",
      "STL-R16",
      10,
      "Level 10 slab beams",
      "ICT",
      person.folake,
      [-1, "09:40"],
      0,
    ),
    request(
      "MR-0410",
      "STL-A142",
      30,
      "External paving bed",
      "MTC",
      person.ibrahim,
      [-2, "15:05"],
      4,
    ),
    request(
      "MR-0409",
      "AGG-SND",
      40,
      "Plastering, levels 1–2",
      "LPR",
      person.tolu,
      [-2, "11:30"],
      3,
    ),
    {
      ...request(
        "MR-0408",
        "MAS-B9",
        2_000,
        "Blockwork L4",
        "LPR",
        person.chinedu,
        [-7, "09:20"],
        -4,
      ),
      status: "approved",
      decidedBy: ref(person.adaeze),
      decidedAt: at(-6, "14:05"),
      // Sent from the yard the next morning (TRF-0338 below).
      transfer: { code: "TRF-0338", from: store.yard, at: at(-5, "08:30") },
    },
  ];

  const line = (
    sku: string,
    quantity: number,
    unitPrice: Naira,
    received = 0,
  ): PurchaseOrderLine => ({
    item: item(sku),
    quantity,
    unitPrice,
    received,
  });
  const order = (
    code: string,
    supplierId: string,
    deliverTo: Ref,
    lines: PurchaseOrderLine[],
    status: PurchaseOrder["status"],
    by: PersonRecord,
    raised: [offset: number, time: string],
    expectedIn: number,
    notes: string | null,
    decided: [offset: number, time: string] | null = null,
  ): PurchaseOrder => ({
    id: `po_${code.slice(-4)}`,
    code,
    supplier: supplier(supplierId),
    deliverTo,
    lines,
    ...orderTotals(lines, purchasing.vatRate),
    status,
    raisedBy: ref(by),
    raisedAt: at(...raised),
    expectedDelivery: day(expectedIn),
    notes,
    decidedBy: decided ? ref(person.adaeze) : null,
    decidedAt: decided ? at(...decided) : null,
  });
  const purchaseOrders: PurchaseOrder[] = [
    order(
      "PO-2026-0233",
      "sup_northgate",
      store.yard,
      [line("CEM-425", 1_000, 9_650)],
      "awaiting_approval",
      person.bisi,
      [-2, "14:20"],
      4,
      "Two drops of 500 bags, mornings only.",
    ),
    order(
      "PO-2026-0232",
      "sup_apex",
      store.ikoyi,
      [line("STL-R16", 20, 1_050_000)],
      "awaiting_approval",
      person.folake,
      [-3, "12:10"],
      3,
      "Mill certificates with the delivery, please.",
    ),
    // Under the approval threshold, so it went straight to the supplier.
    order(
      "PO-2026-0231",
      "sup_lagoon",
      store.ikoyi,
      [line("AGG-GR34", 60, 32_000, 30)],
      "part_delivered",
      person.bisi,
      [-8, "10:40"],
      -1,
      null,
    ),
    order(
      "PO-2026-0221",
      "sup_northgate",
      store.lekki,
      [line("CEM-425", 750, 9_700, 750)],
      "received",
      person.bisi,
      [-24, "11:30"],
      -18,
      null,
      [-24, "15:10"],
    ),
    order(
      "PO-2026-0229",
      "sup_coastline",
      store.yard,
      [line("FRM-PLY18", 200, 28_500, 200)],
      "received",
      person.bisi,
      [-14, "09:15"],
      -9,
      null,
      [-14, "16:00"],
    ),
  ];

  const quote = (
    id: string,
    supplierId: string,
    unitPrice: Naira,
    leadTimeDays: number,
    paymentTerms: string,
  ): QuoteRecord => ({ id, supplierId, unitPrice, leadTimeDays, paymentTerms });
  const quoteRequests: QuoteRequestRecord[] = [
    {
      id: "rfq_0093",
      code: "RFQ-0093",
      itemId: item("ROF-AL55").id,
      description: "Long-span aluminium roofing 0.55mm",
      quantity: 2_400,
      unit: "m²",
      project: p("LPR"),
      deliverTo: store.lekki,
      neededBy: day(17),
      closesOn: day(-1),
      invited: ["sup_coastline", "sup_prime", "sup_metro"],
      quotes: [
        quote("qte_0093_1", "sup_coastline", 7_150, 5, "Net 30"),
        quote("qte_0093_2", "sup_prime", 6_980, 10, "Net 14"),
        quote("qte_0093_3", "sup_metro", 7_320, 3, "50% upfront"),
      ],
      award: null,
    },
    {
      id: "rfq_0092",
      code: "RFQ-0092",
      itemId: item("FIN-EM20").id,
      description: "Emulsion paint (20L)",
      quantity: 120,
      unit: "pails",
      project: p("MTC"),
      deliverTo: store.maitama,
      neededBy: day(20),
      closesOn: day(2),
      invited: ["sup_coastline", "sup_northgate", "sup_lagoon"],
      quotes: [
        quote("qte_0092_1", "sup_coastline", 37_400, 4, "Net 30"),
        quote("qte_0092_2", "sup_northgate", 38_900, 6, "Net 30"),
      ],
      award: null,
    },
    {
      id: "rfq_0090",
      code: "RFQ-0090",
      itemId: item("FIN-T60").id,
      description: "Porcelain tiles 60×60",
      quantity: 900,
      unit: "m²",
      project: p("ICT"),
      deliverTo: store.ikoyi,
      neededBy: day(-6),
      closesOn: day(-20),
      invited: ["sup_coastline", "sup_northgate", "sup_lagoon"],
      quotes: [
        quote("qte_0090_1", "sup_coastline", 11_200, 6, "Net 30"),
        quote("qte_0090_2", "sup_northgate", 11_650, 7, "Net 30"),
        quote("qte_0090_3", "sup_lagoon", 10_900, 14, "Net 14"),
      ],
      award: {
        quoteId: "qte_0090_1",
        purchaseOrder: { id: "po_0224", code: "PO-2026-0224" },
      },
    },
  ];

  // From the Suppliers board's Bills to pay.
  const supplierBills: SupplierBillRecord[] = [
    {
      id: "bil_ncd_55120",
      number: "NCD-55120",
      supplier: supplier("sup_northgate"),
      receivedOn: day(-10),
      dueOn: day(4),
      against: {
        kind: "purchase_order",
        orderId: "po_0221",
        billedQuantity: 750,
        billedUnitPrice: 9_700,
      },
      state: "open",
      scheduledFor: null,
      paidOn: null,
      decidedBy: null,
      decidedAt: null,
    },
    // Billed for all 60 t; only 30 t have arrived (see PO-2026-0231).
    {
      id: "bil_la_2207",
      number: "LA-2207",
      supplier: supplier("sup_lagoon"),
      receivedOn: day(-3),
      dueOn: day(8),
      against: {
        kind: "purchase_order",
        orderId: "po_0231",
        billedQuantity: 60,
        billedUnitPrice: 32_000,
      },
      state: "open",
      scheduledFor: null,
      paidOn: null,
      decidedBy: null,
      decidedAt: null,
    },
    {
      id: "bil_sll_1045",
      number: "SLL-1045",
      supplier: supplier("sup_skyline"),
      receivedOn: day(-2),
      dueOn: day(10),
      against: { kind: "hire", code: "HIRE-0012", days: 31, dayRate: 385_000 },
      state: "open",
      scheduledFor: null,
      paidOn: null,
      decidedBy: null,
      decidedAt: null,
    },
    {
      id: "bil_ams_val_04",
      number: "AMS-VAL-04",
      supplier: supplier("sup_aqua"),
      receivedOn: day(-5),
      dueOn: day(13),
      against: {
        kind: "subcontract",
        code: "SUB-LPR-004",
        valuation: "Valuation 4",
        certifiedBy: ref(person.ngozi),
        amount: 18_460_000,
      },
      state: "open",
      scheduledFor: null,
      paidOn: null,
      decidedBy: null,
      decidedAt: null,
    },
    {
      id: "bil_cbs_9931",
      number: "CBS-9931",
      supplier: supplier("sup_coastline"),
      receivedOn: day(-1),
      dueOn: day(18),
      against: {
        kind: "purchase_order",
        orderId: "po_0229",
        billedQuantity: 200,
        billedUnitPrice: 28_500,
      },
      state: "open",
      scheduledFor: null,
      paidOn: null,
      decidedBy: null,
      decidedAt: null,
    },
  ];

  const movement = (
    code: string,
    kind: StockMovement["kind"],
    sku: string,
    quantity: number,
    from: string | null,
    to: string | null,
    reference: string | null,
    by: PersonRecord,
    when: [offset: number, time: string],
  ): StockMovement => ({
    id: `mov_${code.toLowerCase()}`,
    code,
    kind,
    item: item(sku),
    quantity,
    from,
    to,
    reference,
    by: ref(by),
    at: at(...when),
  });
  const stockMovements: StockMovement[] = [
    movement(
      "ISS-1188",
      "issue",
      "CEM-425",
      -24,
      store.lekki.name,
      "Blockwork L5",
      null,
      person.bisi,
      [-1, "08:14"],
    ),
    movement(
      "GRN-0907",
      "receipt",
      "AGG-GR34",
      30,
      "Lagoon Aggregates",
      store.ikoyi.name,
      "PO-2026-0231",
      person.yusuf,
      [-2, "16:40"],
    ),
    movement(
      "TRF-0341",
      "transfer",
      "FRM-PLY18",
      60,
      store.yard.name,
      store.ibadan.name,
      null,
      person.bisi,
      [-2, "11:05"],
    ),
    movement(
      "ISS-1181",
      "issue",
      "STL-R12",
      -1.4,
      store.lekki.name,
      "Level 6 beams",
      null,
      person.bisi,
      [-3, "17:22"],
    ),
    movement(
      "ADJ-0058",
      "adjustment",
      "FIN-EM20",
      -2,
      store.maitama.name,
      null,
      "Stock count",
      person.hauwa,
      [-3, "09:10"],
    ),
    movement(
      "GRN-0902",
      "receipt",
      "ROF-AL55",
      900,
      "Coastline Building Supplies",
      store.yard.name,
      "PO-2026-0226",
      person.bisi,
      [-4, "14:30"],
    ),
    movement(
      "GRN-0899",
      "receipt",
      "FRM-PLY18",
      200,
      "Coastline Building Supplies",
      store.yard.name,
      "PO-2026-0229",
      person.bisi,
      [-9, "11:00"],
    ),
    movement(
      "TRF-0338",
      "transfer",
      "MAS-B9",
      2_000,
      store.yard.name,
      store.lekki.name,
      "MR-0408",
      person.yusuf,
      [-5, "08:30"],
    ),
  ];

  /*
   * The board's register. Usage is generated for the last 14 days from a
   * machine's typical day (hours) and how much diesel it burns an hour; a
   * Sunday is a rest day. The maintenance logs are the board's.
   */
  const site = (id: string): EquipmentLocation => {
    const project = projects.find((entry) => entry.id === id)!;
    return { kind: "project", id: project.id, name: project.name };
  };
  const yard: EquipmentLocation = { kind: "store", ...store.yard };
  const hirer = (id: string): Ref => {
    const vendor = suppliers.find((entry) => entry.id === id)!;
    return { id: vendor.id, name: vendor.name };
  };
  const service = (offset: number, description: string, dueAtReading: number | null = null) => ({
    dueOn: day(offset),
    description,
    dueAtReading,
  });
  const hours = (reading: number) => ({ reading, unit: "hours" as const });
  /** A typical day's hours (0 for idle), diesel litres an hour, and the last day it worked. */
  const worked = (typical: number, burn: number, lastOffset = 0): EquipmentUsageDay[] => {
    if (typical === 0) return [];
    return Array.from({ length: 14 }, (_, index) => {
      const offset = index - 13;
      const date = day(offset);
      const sunday = new Date(`${date}T12:00:00Z`).getUTCDay() === 0;
      const hours =
        sunday || offset > lastOffset
          ? 0
          : Math.max(0, Math.min(10, typical + ((index * 7 + typical * 3) % 5) - 2));
      return { date, hours, litres: Math.round(hours * burn) };
    }).filter((entry) => entry.hours > 0);
  };
  let logged = 0;
  const entry = (
    offset: number,
    kind: MaintenanceEntry["kind"],
    description: string,
    by: string | null = null,
    cost: Naira | null = null,
  ): MaintenanceEntry => ({
    id: `mnt_${String(++logged).padStart(3, "0")}`,
    date: day(offset),
    kind,
    description,
    by,
    cost,
  });

  const machine = (
    record: Omit<EquipmentRecord, "hiredFrom" | "repair" | "usage" | "maintenance"> &
      Partial<Pick<EquipmentRecord, "hiredFrom" | "repair" | "usage" | "maintenance">>,
  ): EquipmentRecord => ({
    hiredFrom: null,
    repair: null,
    usage: [],
    maintenance: [],
    ...record,
  });

  const equipment: EquipmentRecord[] = [
    machine({
      id: "eqp_001",
      code: "EQ-001",
      name: "Tower crane 8t",
      status: "in_use",
      location: site("prj_ikoyi"),
      hiredFrom: hirer("sup_skyline"),
      dayRate: 385_000,
      operator: "Emeka Obi",
      meter: hours(3_420),
      nextService: service(16, "Monthly inspection"),
      note: "Serving levels 9 and 10. Load test certificate valid to March next year.",
      usage: worked(9, 0),
      maintenance: [
        entry(-14, "service", "Monthly inspection passed", "Skyline Lifting inspector"),
      ],
    }),
    machine({
      id: "eqp_002",
      code: "EQ-002",
      name: "Tower crane 6t",
      status: "in_use",
      location: site("prj_lekki"),
      dayRate: 38_000,
      operator: "Samuel Etim",
      meter: hours(5_880),
      nextService: service(8, "Monthly inspection"),
      note: "Jib extended for the roof truss lifts this week.",
      usage: worked(8, 0),
    }),
    machine({
      id: "eqp_003",
      code: "EQ-003",
      name: "Concrete pump 36m",
      status: "in_use",
      location: site("prj_ikoyi"),
      hiredFrom: hirer("sup_readymix"),
      dayRate: 210_000,
      operator: "Supplied with the pump",
      meter: hours(1_210),
      nextService: service(24, "Service"),
      note: "Booked through the level 10 slab pour.",
      usage: worked(5, 14),
    }),
    machine({
      id: "eqp_004",
      code: "EQ-004",
      name: "Excavator 20t",
      status: "in_use",
      location: site("prj_ibadan"),
      dayRate: 62_000,
      operator: "Yakubu Garba",
      meter: hours(5_236),
      nextService: service(2, "250-hour service", 5_250),
      note: "Excavating for the retaining wall, grid lines A to D.",
      usage: worked(7, 17),
      maintenance: [
        entry(
          -24,
          "service",
          "250-hour service: oil, fuel and hydraulic filters",
          "Yakubu Garba",
          186_000,
        ),
        entry(-73, "repair", "Left track tension adjusted", "Site fitter"),
        entry(-88, "service", "250-hour service: oil and filters", null, 172_500),
      ],
    }),
    machine({
      id: "eqp_005",
      code: "EQ-005",
      name: "Backhoe loader",
      status: "available",
      location: yard,
      dayRate: 41_000,
      operator: null,
      meter: hours(7_912),
      nextService: service(34, "Service"),
      note: "Reserved for Ajah Gardens Phase II.",
    }),
    machine({
      id: "eqp_006",
      code: "EQ-006",
      name: "Generator 100 kVA",
      status: "in_use",
      location: site("prj_lekki"),
      dayRate: 24_000,
      operator: "Site electrician",
      meter: hours(11_204),
      nextService: service(7, "Oil and filters"),
      note: "Primary site power. Diesel use averages 160 litres a day.",
      usage: worked(10, 16),
      maintenance: [entry(-22, "service", "Oil and filters", "Site electrician", 64_000)],
    }),
    machine({
      id: "eqp_007",
      code: "EQ-007",
      name: "Generator 60 kVA",
      status: "in_use",
      location: site("prj_maitama"),
      dayRate: 17_500,
      operator: "Site electrician",
      meter: hours(8_850),
      nextService: service(22, "Service"),
      note: "Backup since grid supply reached towers 1 to 4.",
      usage: worked(3, 11),
    }),
    machine({
      id: "eqp_008",
      code: "EQ-008",
      name: "Concrete mixer 350L",
      status: "in_use",
      location: site("prj_lekki"),
      dayRate: 6_500,
      operator: "Sunday Okon",
      meter: hours(2_310),
      nextService: service(49, "Service"),
      note: "Used for blockwork mortar and small pours.",
      usage: worked(6, 2),
    }),
    machine({
      id: "eqp_009",
      code: "EQ-009",
      name: "Dumper 6t",
      status: "maintenance",
      location: site("prj_ibadan"),
      dayRate: 19_000,
      operator: null,
      meter: hours(4_402),
      nextService: null,
      repair: { reason: "Hydraulic hose on the tipping ram. Parts collected.", backOn: day(3) },
      note: "Hydraulic hose failure on the tipping ram.",
      usage: worked(2, 6, -3),
      maintenance: [
        entry(-2, "breakdown", "Hydraulic hose failure on the tipping ram", "Kunle Ajayi"),
        entry(-38, "service", "250-hour service: oil and filters", null, 98_000),
      ],
    }),
    machine({
      id: "eqp_010",
      code: "EQ-010",
      name: "Telehandler 4t",
      status: "in_use",
      location: site("prj_yaba"),
      hiredFrom: hirer("sup_lagosplant"),
      dayRate: 145_000,
      operator: "Ifeanyi Nnaji",
      meter: hours(640),
      nextService: service(13, "Service"),
      note: "Lifting ductwork and plant to roof level.",
      usage: worked(6, 9),
    }),
    machine({
      id: "eqp_011",
      code: "EQ-011",
      name: "Plate compactor",
      status: "available",
      location: yard,
      dayRate: 4_000,
      operator: null,
      meter: hours(1_118),
      nextService: service(36, "Service"),
      note: "Ready to dispatch.",
    }),
    machine({
      id: "eqp_012",
      code: "EQ-012",
      name: "Scaffold set (600 m²)",
      status: "in_use",
      location: site("prj_lekki"),
      dayRate: 12_000,
      operator: "Scaffold team",
      meter: null,
      nextService: service(4, "Weekly inspection"),
      note: "Erected to lift 3 on the north and east elevations.",
    }),
    machine({
      id: "eqp_013",
      code: "EQ-013",
      name: "Total station",
      status: "available",
      location: yard,
      dayRate: null,
      operator: "Survey team",
      meter: null,
      nextService: service(64, "Calibration"),
      note: "Set-out kit with tripod and prism pole.",
    }),
    machine({
      id: "eqp_014",
      code: "EQ-014",
      name: "Tipper truck 30t",
      status: "out_of_service",
      location: yard,
      dayRate: 55_000,
      operator: null,
      meter: { reading: 18_940, unit: "km" },
      nextService: null,
      repair: { reason: "Gearbox rebuild, waiting on parts.", backOn: null },
      note: "Gearbox failure. A rebuild is quoted at ₦2.4m; replacing it is under review.",
      maintenance: [
        entry(-9, "breakdown", "Gearbox failure; towed to the yard workshop", "Musa Danladi"),
        entry(-54, "repair", "Front brake pads replaced", "Yard workshop", 145_000),
      ],
    }),
  ];

  // Last week's, submitted from site. Rates are an hour; overtime is paid at 1.5 times.
  const lastWeek = shiftDay(mondayOf(day(0)), -7);
  const projectRef = (id: string): Ref => ref(projects.find((entry) => entry.id === id)!);
  const timesheet = (
    id: string,
    title: string,
    site: string,
    [regularHours, overtimeHours, hourlyRate]: [number, number, Naira],
    by: Ref,
    time: string,
  ): TimesheetRecord => ({
    id,
    title,
    site: projectRef(site),
    weekOf: lastWeek,
    regularHours,
    overtimeHours,
    hourlyRate,
    submittedBy: ref(by),
    submittedAt: at(-1, time),
    status: "pending",
    decidedBy: null,
    decidedAt: null,
    query: null,
  });
  const timesheets: TimesheetRecord[] = [
    timesheet("ts_1", "Masonry crew A (22)", "prj_lekki", [968, 64, 3_200], person.sunday, "18:00"),
    timesheet("ts_2", "Steel fixers (14)", "prj_ikoyi", [616, 112, 3_500], person.folake, "18:05"),
    timesheet(
      "ts_3",
      "Carpenters & formwork (11)",
      "prj_ikoyi",
      [484, 38, 3_375],
      person.folake,
      "18:06",
    ),
    timesheet(
      "ts_4",
      "Finishing crew (12)",
      "prj_maitama",
      [528, 0, 3_000],
      person.ibrahim,
      "17:50",
    ),
    timesheet(
      "ts_5",
      "Groundworks crew (9)",
      "prj_ibadan",
      [396, 22, 3_000],
      person.kunle,
      "17:45",
    ),
    timesheet(
      "ts_6",
      "Emeka Obi, crane operator",
      "prj_ikoyi",
      [44, 12, 4_300],
      person.folake,
      "18:07",
    ),
    timesheet(
      "ts_7",
      "Yakubu Garba, plant operator",
      "prj_ibadan",
      [44, 6, 4_200],
      person.kunle,
      "17:46",
    ),
  ];

  const certificate = (
    id: string,
    holder: Ref,
    name: string,
    expiresOn: ISODate | null,
  ): CertificationRecord => ({ id, person: ref(holder), name, expiresOn, remindedAt: null });
  const certifications: CertificationRecord[] = [
    certificate("crt_1", person.tolu, "Working at height", day(9)),
    certificate("crt_2", person.sunday, "Working at height", day(14)),
    certificate("crt_3", person.emeka, "Working at height", day(19)),
    certificate("crt_4", person.emeka, "Tower crane operator licence", day(160)),
    certificate("crt_5", person.yakubu, "Excavator operator", day(210)),
    certificate("crt_6", person.samuel, "Working at height", day(44)),
    certificate("crt_7", person.samuel, "Tower crane operator licence", day(300)),
    certificate("crt_8", person.musa, "NEBOSH International General", null),
    certificate("crt_9", person.nnaji, "Telehandler operator", day(-40)),
    certificate("crt_10", person.tolu, "First aid at work", day(120)),
  ];

  /*
   * Today's clock-ins. The headcounts on each site add up to its crew on site
   * above (48 at Lekki Palms, 71 at Ikoyi Crest…), so the dashboard, the
   * projects and Staff agree. Sites start at 07:30.
   */
  let clocked = 0;
  const clockIn = (
    name: string,
    personId: string | null,
    headcount: number,
    where: Workplace,
    time: string,
    method: ClockInMethod,
  ): ClockInRecord => ({
    id: `clk_${String(++clocked).padStart(3, "0")}`,
    name,
    personId,
    headcount,
    workplace: where,
    at: at(0, time),
    method,
  });
  const one = (who: PersonRecord, time: string, method: ClockInMethod = "app") =>
    clockIn(who.name, who.id, 1, who.workplace, time, method);
  const crew = (name: string, headcount: number, where: Workplace, time: string) =>
    clockIn(name, null, headcount, where, time, "gate_qr");
  const clockIns: ClockInRecord[] = [
    one(person.musa, "06:41"),
    one(person.samuel, "06:50"),
    clockIn("Sunday Okon + 21 crew", person.sunday.id, 22, workplace.lekki, "06:55", "gate_qr"),
    one(person.chinedu, "07:02"),
    one(person.tolu, "07:05"),
    crew("Steel fixers B (12)", 12, workplace.lekki, "07:10"),
    crew("Brightwire electrical crew (10)", 10, workplace.lekki, "07:20"),
    one(person.emeka, "06:58"),
    one(person.folake, "07:00"),
    crew("Carpenters & formwork (11)", 11, workplace.ikoyi, "07:05"),
    crew("Steel fixers (14)", 14, workplace.ikoyi, "07:12"),
    crew("Concrete gang (24)", 24, workplace.ikoyi, "07:15"),
    crew("Labourers (20)", 20, workplace.ikoyi, "07:22"),
    one(person.ibrahim, "07:00"),
    crew("Finishing crew (12)", 12, workplace.maitama, "07:10"),
    crew("Tiling crew (13)", 13, workplace.maitama, "07:25"),
    one(person.kunle, "07:05"),
    crew("Groundworks crew (9)", 9, workplace.ibadan, "07:20"),
    crew("Drainage crew (12)", 12, workplace.ibadan, "07:30"),
    one(person.yakubu, "07:46", "supervisor"),
    one(person.ifeanyi, "07:15"),
    crew("Fit-out crew (16)", 16, workplace.yaba, "07:25"),
    one(person.zainab, "07:28"),
    one(person.yusuf, "07:10"),
    one(person.blessing, "08:00"),
    one(person.adaeze, "08:05"),
    one(person.ngozi, "08:10"),
    one(person.bisi, "08:20"),
    one(person.rukayat, "08:25"),
  ];
  const leave: LeaveRecord[] = [
    { id: "lv_1", personId: person.hauwa.id, kind: "annual", from: day(-3), to: day(3) },
  ];

  /*
   * The Properties board: four developments and their 108 units, laid out as
   * its stacking plans are (top floor first). Statuses are the board's, one
   * letter a unit: Sold, Reserved, Leased, Available. Buyers are clients.
   */
  const developments: DevelopmentRecord[] = [
    {
      id: "dev_lpr",
      code: "LPR",
      name: "Lekki Palms Residences",
      description: "Lekki Phase 1 · 2 blocks, 6 floors · completion Jun 2027",
    },
    {
      id: "dev_ikc",
      code: "IKC",
      name: "Ikoyi Crest Towers",
      description: "Ikoyi · residences on floors 5 to 13 · completion Mar 2028",
    },
    {
      id: "dev_mtc",
      code: "MTC",
      name: "Maitama Court",
      description: "Maitama, Abuja · 8 terraces · T1 to T4 handed over",
    },
    {
      id: "dev_ajg",
      code: "AJG",
      name: "Ajah Gardens Phase II",
      description: "Ajah · 40 bungalows, selling off-plan",
    },
  ];

  const buyerNames = [
    "Tunde & Bisola Ojo",
    "Chiamaka Obi",
    "Dr. Femi Lawal",
    "Aisha Mohammed",
    "Kelechi Amadi",
    "Funmi Adeyemi",
    "Segun Bakare",
    "Halima Yusuf",
    "Uche Nnamdi",
    "Olumide Sanni",
    "Zara Ibrahim",
    "Ebuka Okeke",
  ];
  const slug = (name: string) =>
    name
      .toLowerCase()
      .replace(/^dr\.\s*/, "")
      .replace(/[^a-z]+/g, "");
  const buyers: Client[] = buyerNames.map((name, index) => ({
    id: `cli_${slug(name)}`,
    name,
    kind: "buyer",
    contact: null,
    email: `${slug(name)}@mail.example`,
    phone: `080${3 + (index % 6)} ${String(410 + index * 37).padStart(3, "0")} ${String(2200 + index * 413).slice(-4)}`,
  }));
  const tenant: Client = {
    id: "cli_kestrel",
    name: "Kestrel Corporate Housing Ltd",
    kind: "buyer",
    contact: "Adebola Martins, Leasing manager",
    email: "leasing@kestrelhousing.example",
    phone: "0809 214 7730",
  };
  const buyer = (name: string) => ref(buyers.find((entry) => entry.name === name)!);

  type Spec = {
    code: string;
    type: string;
    size: string;
    location: string;
    level: string;
    price: Naira;
  };
  const pad = (n: number) => String(n).padStart(2, "0");
  // Each development's units in plan order, and the board's status letters in its own order.
  const plans: { id: string; statuses: string; specs: Spec[]; planOrder: number[] }[] = [
    {
      id: "dev_lpr",
      statuses: "SSSSRSSASRAS" + "SSASSRSSARAS",
      specs: Array.from({ length: 24 }, (_, i) => {
        const block = i < 12 ? "A" : "B";
        const n = (i % 12) + 1;
        const floor = Math.ceil(n / 2);
        const penthouse = floor === 6;
        return {
          code: `${block}-${pad(n)}`,
          type: penthouse ? "4-bed penthouse" : "3-bed apartment",
          size: penthouse ? "240 m²" : "165 m²",
          location: `Block ${block}, floor ${floor}`,
          level: penthouse ? "Floor 6 · penthouses" : `Floor ${floor}`,
          price: penthouse ? 290_000_000 : 185_000_000,
        };
      }),
      // Top floor first; on each floor, block A's two then block B's.
      planOrder: [6, 5, 4, 3, 2, 1].flatMap((f) => [
        2 * f - 2,
        2 * f - 1,
        12 + 2 * f - 2,
        12 + 2 * f - 1,
      ]),
    },
    {
      id: "dev_ikc",
      statuses: "SSSSSRAASAAAAARAAASAAAAAAASAAAAAAAAR",
      specs: Array.from({ length: 36 }, (_, i) => {
        const floor = 5 + Math.floor(i / 4);
        const large = floor >= 10;
        return {
          code: `${floor}${pad((i % 4) + 1)}`,
          type: large ? "3-bed residence" : "2-bed residence",
          size: large ? "175 m²" : "120 m²",
          location: `Tower, floor ${floor}`,
          level: `Floor ${floor}`,
          price: large ? 320_000_000 : 210_000_000,
        };
      }),
      planOrder: [13, 12, 11, 10, 9, 8, 7, 6, 5].flatMap((f) =>
        [0, 1, 2, 3].map((j) => (f - 5) * 4 + j),
      ),
    },
    {
      id: "dev_mtc",
      statuses: "SSSLLSSS",
      specs: Array.from({ length: 8 }, (_, i) => ({
        code: `T${i + 1}`,
        type: "4-bed terrace",
        size: "280 m²",
        location: `Terrace ${i + 1}`,
        level: "Terraces",
        price: 240_000_000,
      })),
      planOrder: [0, 1, 2, 3, 4, 5, 6, 7],
    },
    {
      id: "dev_ajg",
      statuses: "SSRSSAASRAAASARAASAARSASAAASARAAASAASRAA",
      specs: Array.from({ length: 40 }, (_, i) => {
        const row = String.fromCharCode(65 + Math.floor(i / 8));
        return {
          code: `P${pad(i + 1)}`,
          type: "3-bed bungalow (off-plan)",
          size: "140 m² on a 450 m² plot",
          location: `Row ${row}, plot ${i + 1}`,
          level: `Row ${row}`,
          price: 78_000_000,
        };
      }),
      planOrder: Array.from({ length: 40 }, (_, i) => i),
    },
  ];

  // Who bought or holds the units the boards name; the rest go round the buyers.
  const named: Record<
    string,
    { client: Ref; paid?: number; soldDaysAgo?: number; reservedFor?: number }
  > = {
    "dev_lpr:B-07": { client: ref(client.ngoziOkonkwo), paid: 0.5, soldDaysAgo: 290 },
    "dev_lpr:A-03": { client: ref(client.ifeoma), paid: 0.5, soldDaysAgo: 250 },
    "dev_lpr:A-05": { client: buyer("Funmi Adeyemi"), reservedFor: 2 },
    "dev_lpr:B-06": { client: buyer("Segun Bakare"), reservedFor: 8 },
    "dev_ajg:P03": { client: buyer("Halima Yusuf"), reservedFor: 10 },
    "dev_mtc:T6": {
      client: ref(client.emekaNwosu),
      paid: 227_500_000 / 240_000_000,
      soldDaysAgo: 420,
    },
    "dev_mtc:T7": { client: ref(client.arewa), paid: 220_550_000 / 240_000_000, soldDaysAgo: 380 },
    "dev_mtc:T8": { client: ref(client.arewa), paid: 220_550_000 / 240_000_000, soldDaysAgo: 380 },
  };
  const PAID = [0.25, 0.5, 0.75, 0.5, 0.25];
  const agent = ref(person.rukayat);
  const kobo = (amount: number) => Math.round(amount * 100) / 100;

  const units: UnitRecord[] = plans.flatMap((plan) =>
    plan.planOrder.map((i) => {
      const spec = plan.specs[i]!;
      const letter = plan.statuses[i];
      const key = `${plan.id}:${spec.code}`;
      const holder = named[key];
      const generic = ref(buyers[(i * 5 + spec.code.length) % buyers.length]!);
      const base = {
        id: `unt_${plan.id.slice(4)}_${spec.code.toLowerCase().replace("-", "")}`,
        developmentId: plan.id,
        code: spec.code,
        type: spec.type,
        size: spec.size,
        location: spec.location,
        level: spec.level,
        listPrice: spec.price,
        agent: null,
        client: null,
        sale: null,
        reservation: null,
        lease: null,
      };
      switch (letter) {
        case "S":
          return {
            ...base,
            status: "sold" as const,
            client: holder?.client ?? generic,
            agent,
            sale: {
              price: spec.price,
              instalments: 4,
              paid: kobo(spec.price * (holder?.paid ?? PAID[i % PAID.length]!)),
              soldOn: day(-(holder?.soldDaysAgo ?? 60 + ((i * 23) % 300))),
            },
          };
        case "R":
          return {
            ...base,
            status: "reserved" as const,
            client: holder?.client ?? generic,
            agent,
            reservation: {
              until: day(holder?.reservedFor ?? 3 + (i % 11)),
              fee: kobo(spec.price * 0.05),
            },
          };
        case "L":
          return {
            ...base,
            status: "leased" as const,
            client: ref(tenant),
            agent,
            lease: { rent: 18_000_000, paidTo: day(320), renewsOn: day(321) },
          };
        default:
          return { ...base, status: "available" as const };
      }
    }),
  );

  // What the Clients board shows logged against each client. Invoices and payments come from Invoices.
  let activities = 0;
  const activity = (
    who: Client,
    kind: ClientActivityRecord["kind"],
    offset: number,
    time: string,
    summary: string,
    by: Ref | null,
  ): ClientActivityRecord => ({
    id: `act_${String(++activities).padStart(3, "0")}`,
    clientId: who.id,
    kind,
    at: at(offset, time),
    summary,
    by: by && ref(by),
  });
  const clientActivity: ClientActivityRecord[] = [
    activity(
      client.crestview,
      "email",
      -5,
      "10:12",
      "Second reminder for INV-2026-0131",
      person.ngozi,
    ),
    activity(
      client.crestview,
      "call",
      -10,
      "15:40",
      "Disputes VO-010 quantities; site measure agreed",
      person.folake,
    ),
    activity(
      client.crestview,
      "meeting",
      -17,
      "11:00",
      "Monthly progress walk with the client's QS",
      person.folake,
    ),
    activity(
      client.oyo,
      "note",
      -1,
      "16:20",
      "Valuation 3 certified; INV-2026-0149 in draft",
      person.ngozi,
    ),
    activity(
      client.oyo,
      "meeting",
      -24,
      "10:00",
      "Programme review: substructure 6 weeks behind",
      person.kunle,
    ),
    activity(
      client.arewa,
      "meeting",
      -14,
      "14:30",
      "Pre-handover inspection booked for the terraces",
      person.rukayat,
    ),
    activity(
      client.ngoziOkonkwo,
      "meeting",
      -23,
      "12:00",
      "Site visit to level 4 with the buyer",
      person.rukayat,
    ),
    activity(
      client.emekaNwosu,
      "call",
      -6,
      "09:45",
      "Promised the final transfer by the end of the month",
      person.rukayat,
    ),
  ];

  /*
   * The sales pipeline: enquiries to reservations. The three reserved are the
   * units held on the stacking plan for these buyers (A-05, B-06, P03).
   */
  const developmentRef = (id: string) => ref(developments.find((entry) => entry.id === id)!);
  const unitRef = (id: string): Ref => {
    const unit = units.find((entry) => entry.id === id)!;
    return { id: unit.id, name: unit.code };
  };
  const lead = (
    id: string,
    name: string,
    developmentId: string,
    interest: string,
    budget: Naira,
    source: Lead["source"],
    stage: Lead["stage"],
    updatedAt: ISODateTime,
    extra: Partial<Lead> = {},
  ): LeadRecord => ({
    id,
    name,
    phone: null,
    email: null,
    development: developmentRef(developmentId),
    interest,
    budget,
    source,
    stage,
    viewingAt: null,
    offerSentOn: null,
    unit: null,
    client: null,
    updatedAt,
    ...extra,
  });
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
  const leads: LeadRecord[] = [
    lead(
      "led_01",
      "Tobi Ajayi",
      "dev_lpr",
      "3-bed apartment",
      185_000_000,
      "website",
      "enquiry",
      hoursAgo(2),
      { phone: "0803 771 2045", email: "tobi.ajayi@mail.example" },
    ),
    lead(
      "led_02",
      "Dr. Amina Bello",
      "dev_ikc",
      "3-bed residence",
      320_000_000,
      "referral",
      "enquiry",
      at(-1, "17:10"),
      { phone: "0805 118 6630" },
    ),
    lead(
      "led_03",
      "Kunle & Bimpe Ade",
      "dev_ajg",
      "3-bed bungalow",
      78_000_000,
      "social",
      "enquiry",
      at(-3, "12:30"),
      { email: "ade.family@mail.example" },
    ),
    lead(
      "led_04",
      "Chika Eze",
      "dev_lpr",
      "4-bed penthouse",
      290_000_000,
      "walk_in",
      "viewing",
      at(-2, "15:00"),
      { phone: "0809 330 4412", viewingAt: at(3, "11:00") },
    ),
    lead(
      "led_05",
      "Okon Family Trust",
      "dev_ajg",
      "2 bungalows",
      156_000_000,
      "agent",
      "viewing",
      at(-4, "10:20"),
      { email: "trustees@okonfamily.example", viewingAt: at(5, "10:00") },
    ),
    lead(
      "led_06",
      "Mr. & Mrs. Danjuma",
      "dev_ikc",
      "2-bed residence",
      210_000_000,
      "website",
      "offer",
      at(-4, "16:45"),
      { phone: "0803 994 2271", offerSentOn: day(-4) },
    ),
    lead(
      "led_07",
      "Lola Martins",
      "dev_ajg",
      "3-bed bungalow, plot P19",
      78_000_000,
      "exhibition",
      "offer",
      at(-7, "11:30"),
      { email: "lola.martins@mail.example", offerSentOn: day(-7) },
    ),
    lead(
      "led_08",
      "Funmi Adeyemi",
      "dev_lpr",
      "3-bed apartment",
      185_000_000,
      "referral",
      "reserved",
      at(-12, "14:00"),
      { client: buyer("Funmi Adeyemi"), unit: unitRef("unt_lpr_a05"), offerSentOn: day(-16) },
    ),
    lead(
      "led_09",
      "Segun Bakare",
      "dev_lpr",
      "3-bed apartment",
      185_000_000,
      "website",
      "reserved",
      at(-6, "13:15"),
      { client: buyer("Segun Bakare"), unit: unitRef("unt_lpr_b06"), offerSentOn: day(-9) },
    ),
    lead(
      "led_10",
      "Halima Yusuf",
      "dev_ajg",
      "3-bed bungalow",
      78_000_000,
      "agent",
      "reserved",
      at(-4, "09:30"),
      { client: buyer("Halima Yusuf"), unit: unitRef("unt_ajg_p03"), offerSentOn: day(-8) },
    ),
  ];

  /*
   * The Documents board's folders and files. Each project has a folder; Lekki
   * Palms has subfolders. The files have no content: a download gets a
   * stand-in. Sizes are the board's, in bytes.
   */
  const folder = (
    id: string,
    name: string,
    parentId: string | null,
    projectId: string | null,
  ): FolderRecord => ({ id, name, parentId, scope: projectId ? "project" : "company", projectId });
  const folders: FolderRecord[] = [
    folder("fld_lpr", "Lekki Palms Residences", null, "prj_lekki"),
    folder("fld_lpr_drw", "Drawings", "fld_lpr", "prj_lekki"),
    folder("fld_lpr_con", "Contracts", "fld_lpr", "prj_lekki"),
    folder("fld_lpr_per", "Permits & approvals", "fld_lpr", "prj_lekki"),
    folder("fld_lpr_rep", "Site reports", "fld_lpr", "prj_lekki"),
    folder("fld_ikc", "Ikoyi Crest Towers", null, "prj_ikoyi"),
    folder("fld_mtc", "Maitama Court", null, "prj_maitama"),
    folder("fld_irp", "Ibadan Ring Road Plaza", null, "prj_ibadan"),
    folder("fld_yth", "Yaba Tech Hub fit-out", null, "prj_yaba"),
    folder("fld_ajg", "Ajah Gardens Phase II", null, "prj_ajah"),
    folder("fld_pol", "Policies & HSE", null, null),
    folder("fld_hr", "HR", null, null),
    folder("fld_tpl", "Templates", null, null),
  ];

  const MB = 1_000_000;
  // Earlier revisions, for a drawing on "Rev X": one every few weeks before it.
  const EARLIER = [-42, -66, -88];
  const file = (
    folderId: string,
    code: string,
    name: string,
    type: string,
    revision: string | null,
    status: DocumentStatus,
    offset: number,
    uploadedBy: string,
    size: number,
    reviewer: Ref | null = null,
  ): DocumentRecord => {
    const letter = revision?.match(/^Rev ([A-Z])$/)?.[1];
    const earlier = letter
      ? Array.from({ length: letter.charCodeAt(0) - 65 }, (_, index) => ({
          revision: `Rev ${String.fromCharCode(letter.charCodeAt(0) - index - 1)}`,
          uploadedAt: at(EARLIER[index] ?? -100 - index * 20, "10:00"),
          uploadedBy,
          size: Math.round(size * (0.9 - index * 0.05)),
          content: null,
        }))
      : [];
    return {
      id: `doc_${code.toLowerCase().replace(/[^a-z0-9]+/g, "")}`,
      folderId,
      code,
      name,
      type,
      status,
      review: reviewer && {
        reviewer: ref(reviewer),
        decidedAt: status === "in_review" ? null : at(offset + 1, "15:00"),
        note: null,
      },
      versions: [
        { revision, uploadedAt: at(offset, "11:30"), uploadedBy, size, content: null },
        ...earlier,
      ],
    };
  };
  const documents: DocumentRecord[] = [
    file(
      "fld_lpr_drw",
      "LPR-ARC-101",
      "Ground floor plan",
      "PDF",
      "Rev D",
      "approved",
      -8,
      "Tolu Adebayo",
      4.2 * MB,
      person.chinedu,
    ),
    file(
      "fld_lpr_drw",
      "LPR-ARC-102",
      "Typical floor plan, levels 1 to 5",
      "PDF",
      "Rev C",
      "approved",
      -24,
      "Tolu Adebayo",
      3.8 * MB,
      person.chinedu,
    ),
    file(
      "fld_lpr_drw",
      "LPR-STR-201",
      "Level 6 slab reinforcement",
      "PDF",
      "Rev C",
      "in_review",
      -2,
      "Structural consultant",
      6.1 * MB,
      person.chinedu,
    ),
    file(
      "fld_lpr_drw",
      "LPR-STR-202",
      "Roof structure details",
      "PDF",
      "Rev B",
      "approved",
      -17,
      "Structural consultant",
      2.9 * MB,
      person.chinedu,
    ),
    file(
      "fld_lpr_drw",
      "LPR-MEP-301",
      "Plumbing risers and stacks",
      "DWG",
      "Rev A",
      "in_review",
      -4,
      "Aqua MEP Services",
      11.4 * MB,
      person.chinedu,
    ),
    file(
      "fld_lpr_drw",
      "LPR-ARC-110",
      "Penthouse elevations",
      "PDF",
      "Rev B",
      "superseded",
      -57,
      "Tolu Adebayo",
      2.2 * MB,
      person.chinedu,
    ),
    file(
      "fld_lpr_con",
      "LPR-CON-001",
      "Main contract, design and build (signed)",
      "PDF",
      "Final",
      "approved",
      -291,
      "Adaeze Okafor",
      1.6 * MB,
    ),
    file(
      "fld_lpr_con",
      "LPR-SUB-004",
      "Subcontract, Aqua MEP Services Ltd",
      "PDF",
      "Final",
      "approved",
      -115,
      "Ngozi Ume",
      980_000,
    ),
    file(
      "fld_lpr_con",
      "LPR-SUB-006",
      "Subcontract, Prime Roofing Co.",
      "DOCX",
      "Draft 2",
      "in_review",
      -6,
      "Ngozi Ume",
      420_000,
      person.chinedu,
    ),
    file(
      "fld_lpr_per",
      "LPR-PRM-001",
      "Building permit approval",
      "PDF",
      null,
      "reference",
      -308,
      "Adaeze Okafor",
      2.4 * MB,
    ),
    file(
      "fld_lpr_per",
      "LPR-PRM-002",
      "Environmental impact assessment approval",
      "PDF",
      null,
      "reference",
      -320,
      "Adaeze Okafor",
      3.1 * MB,
    ),
    file(
      "fld_lpr_per",
      "LPR-PRM-003",
      "Fire service no-objection letter",
      "PDF",
      null,
      "reference",
      -315,
      "Adaeze Okafor",
      640_000,
    ),
    file(
      "fld_lpr_rep",
      "LPR-DSR-0287",
      `Daily site report, ${formatDate(day(-1))}`,
      "PDF",
      null,
      "approved",
      -1,
      "Chinedu Eze",
      3.3 * MB,
    ),
    file(
      "fld_lpr_rep",
      "LPR-DSR-0286",
      `Daily site report, ${formatDate(day(-2))}`,
      "PDF",
      null,
      "approved",
      -2,
      "Tolu Adebayo",
      4.0 * MB,
    ),
    file(
      "fld_lpr_rep",
      "LPR-HSE-043",
      "Weekly HSE inspection",
      "XLSX",
      null,
      "approved",
      -2,
      "Musa Danladi",
      210_000,
    ),
    file(
      "fld_ikc",
      "IKC-STR-410",
      "Level 10 slab, pour sequence",
      "PDF",
      "Rev A",
      "in_review",
      -1,
      "Folake Adeyemi",
      1.9 * MB,
      person.folake,
    ),
    file(
      "fld_ikc",
      "IKC-VO-010",
      "Variations VO-009 and VO-010, valuation backup",
      "XLSX",
      null,
      "reference",
      -42,
      "Ngozi Ume",
      340_000,
    ),
    file(
      "fld_ikc",
      "IKC-CON-001",
      "Main contract, Crestview Holdings (signed)",
      "PDF",
      "Final",
      "approved",
      -349,
      "Adaeze Okafor",
      2.3 * MB,
    ),
    file(
      "fld_mtc",
      "MTC-HND-001",
      "Handover pack, terraces 1 to 4",
      "ZIP",
      "Draft 1",
      "in_review",
      -3,
      "Ibrahim Musa",
      48 * MB,
      person.ibrahim,
    ),
    file(
      "fld_mtc",
      "MTC-ARC-AB1",
      "As-built drawings, terraces 1 to 4",
      "PDF",
      "Rev A",
      "approved",
      -6,
      "Ibrahim Musa",
      9.7 * MB,
      person.ibrahim,
    ),
    file(
      "fld_pol",
      "BBB-POL-001",
      "Health, safety and environment policy",
      "PDF",
      "v4",
      "approved",
      -293,
      "Adaeze Okafor",
      880_000,
    ),
    file(
      "fld_pol",
      "BBB-HSE-012",
      "Working at height procedure",
      "PDF",
      "v2",
      "approved",
      -226,
      "Musa Danladi",
      540_000,
    ),
    file(
      "fld_tpl",
      "BBB-TPL-003",
      "Interim valuation template",
      "XLSX",
      "v6",
      "approved",
      -266,
      "Ngozi Ume",
      96_000,
    ),
    file(
      "fld_tpl",
      "BBB-TPL-011",
      "Offer letter, property sale",
      "DOCX",
      "v3",
      "approved",
      -160,
      "Legal",
      58_000,
    ),
  ];

  /*
   * The Users & roles board: nine roles, each a grid of actions by module
   * (one letter an action: view, create, edit, approve, delete, export), the
   * company's accounts and two of a client's, and the audit log.
   */
  const MODULE_KEYS = [
    "dashboard",
    "projects",
    "site_reports",
    "inventory",
    "purchase_orders",
    "equipment",
    "staff",
    "timesheets",
    "invoices",
    "budgets",
    "properties",
    "documents",
    "users",
  ];
  const LETTERS: Record<string, PermissionAction> = {
    v: "view",
    c: "create",
    e: "edit",
    a: "approve",
    d: "delete",
    x: "export",
  };
  const grid = (rows: string[]) =>
    Object.fromEntries(
      MODULE_KEYS.map((key, index) => [
        key,
        [...(rows[index] ?? "")].flatMap((letter) => (LETTERS[letter] ? [LETTERS[letter]!] : [])),
      ]),
    );
  const role = (
    id: string,
    name: string,
    description: string,
    scope: Role["scope"],
    rows: string[],
    extra: Partial<RoleRecord> = {},
  ): RoleRecord => ({
    id,
    name,
    description,
    system: false,
    scope,
    approvalLimit: null,
    permissions: grid(rows),
    ...extra,
  });
  const ALL = [
    "v----x",
    "vceadx",
    "vceadx",
    "vceadx",
    "vceadx",
    "vceadx",
    "vceadx",
    "vceadx",
    "vceadx",
    "vceadx",
    "vceadx",
    "vceadx",
    "vce-dx",
  ];
  const roles: RoleRecord[] = [
    role("rol_admin", "Super admin", "Everything, including billing and roles", "all", ALL, {
      system: true,
    }),
    role("rol_director", "Director", "All modules; approves above every limit", "all", [
      "v----x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "vcea-x",
      "v-----",
    ]),
    role(
      "rol_pm",
      "Project manager",
      "Runs assigned projects; approves within a limit",
      "assigned",
      [
        "v----x",
        "vce--x",
        "vcea-x",
        "vc---x",
        "vc-a-x",
        "vce--x",
        "v-----",
        "v--a-x",
        "v-----",
        "v-e--x",
        "------",
        "vcea-x",
        "------",
      ],
      { approvalLimit: 5_000_000 },
    ),
    role(
      "rol_supervisor",
      "Site supervisor",
      "Daily reports, attendance and material requests",
      "assigned",
      [
        "v-----",
        "v-----",
        "vce---",
        "vc----",
        "------",
        "v-e---",
        "v-----",
        "vce---",
        "------",
        "------",
        "------",
        "vc----",
        "------",
      ],
    ),
    role("rol_store", "Storekeeper", "Stock, receipts, issues and transfers", "assigned", [
      "v-----",
      "v-----",
      "v-----",
      "vce--x",
      "vce--x",
      "vce---",
      "------",
      "------",
      "------",
      "------",
      "------",
      "vc----",
      "------",
    ]),
    role(
      "rol_accounts",
      "Accountant",
      "Invoices, payments and budgets",
      "all",
      [
        "v----x",
        "v----x",
        "------",
        "v----x",
        "v--a-x",
        "v-----",
        "v-----",
        "v----x",
        "vcea-x",
        "vce--x",
        "v----x",
        "vc---x",
        "------",
      ],
      { approvalLimit: 25_000_000 },
    ),
    role("rol_hr", "HR officer", "Staff records, timesheets and certificates", "all", [
      "v-----",
      "v-----",
      "------",
      "------",
      "------",
      "------",
      "vce-dx",
      "vcea-x",
      "------",
      "------",
      "------",
      "vc----",
      "v-----",
    ]),
    role("rol_sales", "Sales & leasing", "Units, buyers, reservations and payment plans", "all", [
      "v-----",
      "v-----",
      "------",
      "------",
      "------",
      "------",
      "------",
      "------",
      "vc----",
      "------",
      "vce--x",
      "vc----",
      "------",
    ]),
    role("rol_client", "Client (external)", "Read-only view of their own project", "own", [
      "------",
      "v-----",
      "v-----",
      "------",
      "------",
      "------",
      "------",
      "------",
      "v----x",
      "------",
      "------",
      "v----x",
      "------",
    ]),
  ];

  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const account = (
    who: PersonRecord,
    roleId: string,
    twoStep: boolean,
    lastActiveAt: ISODateTime | null,
  ): UserRecord => ({
    id: `usr_${who.id.replace(/^[a-z]+_/, "")}`,
    name: who.name,
    email: `${who.name.toLowerCase().replace(/[^a-z]+/g, ".")}@brickbybrick.example`,
    roleId,
    personId: who.id,
    clientId: null,
    twoStep,
    status: "active",
    lastActiveAt,
  });
  const users: UserRecord[] = [
    account(person.adaeze, "rol_director", true, minutesAgo(1)),
    {
      id: "usr_femi",
      name: "Femi Adebanjo",
      email: "femi.adebanjo@brickbybrick.example",
      roleId: "rol_admin",
      personId: null,
      clientId: null,
      twoStep: true,
      status: "active",
      lastActiveAt: minutesAgo(120),
    },
    account(person.chinedu, "rol_pm", true, minutesAgo(12)),
    account(person.folake, "rol_pm", true, minutesAgo(60)),
    account(person.kunle, "rol_pm", true, minutesAgo(190)),
    account(person.zainab, "rol_pm", true, at(-1, "17:20")),
    account(person.ibrahim, "rol_supervisor", false, at(-1, "16:05")),
    account(person.tolu, "rol_supervisor", true, minutesAgo(40)),
    account(person.ifeanyi, "rol_supervisor", true, minutesAgo(135)),
    account(person.hauwa, "rol_supervisor", true, at(-4, "15:40")),
    account(person.musa, "rol_supervisor", true, minutesAgo(70)),
    account(person.sunday, "rol_supervisor", false, minutesAgo(200)),
    account(person.bisi, "rol_store", true, minutesAgo(35)),
    account(person.yusuf, "rol_store", true, minutesAgo(80)),
    account(person.ngozi, "rol_accounts", true, minutesAgo(20)),
    account(person.blessing, "rol_hr", true, minutesAgo(180)),
    account(person.rukayat, "rol_sales", false, at(-1, "18:10")),
    {
      id: "usr_bakande",
      name: "Bayo Akande",
      email: "b.akande@crestview.example",
      roleId: "rol_client",
      personId: null,
      clientId: client.crestview.id,
      twoStep: true,
      status: "active",
      lastActiveAt: at(-5, "10:30"),
    },
    {
      id: "usr_crestpay",
      name: "Crestview payables",
      email: "payables@crestview.example",
      roleId: "rol_client",
      personId: null,
      clientId: client.crestview.id,
      twoStep: true,
      status: "active",
      lastActiveAt: at(-12, "09:15"),
    },
  ];

  let audited = 0;
  const auditEntry = (
    offset: number,
    time: string,
    actor: string,
    action: string,
    detail: string | null,
    kind: AuditEntry["kind"],
  ): AuditRecord => ({
    id: `aud_${String(++audited).padStart(4, "0")}`,
    at: at(offset, time),
    actor,
    action,
    detail,
    kind,
  });
  const audit: AuditRecord[] = [
    auditEntry(
      0,
      "08:12",
      "Adaeze Okafor",
      "signed in from a new device",
      "Edge on Windows · Ikeja, Lagos · 2-step verified",
      "sign_in",
    ),
    auditEntry(
      -1,
      "17:40",
      "Femi Adebanjo",
      "gave Storekeeper Create on Purchase orders",
      "Previously view only · requested by Bisi Alade",
      "role_change",
    ),
    auditEntry(
      -2,
      "11:05",
      "Blessing Effiong",
      "moved Tolu Adebayo from Gbagada Mews to Lekki Palms Residences",
      "Site access updated automatically",
      "assignment",
    ),
    auditEntry(
      -4,
      "08:31",
      "System",
      "locked the account of a former contractor after 5 failed sign-ins",
      "Unlocking needs a Super admin",
      "security",
    ),
    auditEntry(
      -14,
      "15:20",
      "Adaeze Okafor",
      "set Project manager approval limit to ₦5,000,000",
      "Previously ₦2,500,000",
      "role_change",
    ),
    auditEntry(
      -24,
      "10:02",
      "Blessing Effiong",
      "invited Zainab Bello as Project manager",
      "Yaba Tech Hub fit-out · invitation accepted the next day",
      "invite",
    ),
  ];

  // ₦ millions, oldest first, ending with the current month (to date).
  const monthly: [number, number][] = [
    [420, 398],
    [380, 402],
    [455, 390],
    [498, 470],
    [560, 512],
    [534, 520],
    [512, 468],
    [640, 590],
    [585, 502],
    [720, 655],
    [698, 610],
    [742, 455],
  ];
  const cashFlow: CashFlowMonth[] = monthly.map(([invoiced, collected], index) => ({
    month: lagosMonth(now, index - (monthly.length - 1)),
    invoiced: invoiced * MILLION,
    collected: collected * MILLION,
  }));

  const notifications: Notification[] = [
    {
      id: "ntf_1",
      title: "INV-2026-0131 is 12 days overdue · Crestview Holdings Ltd",
      createdAt: at(0, "08:00"),
      read: false,
      href: "/invoices?invoice=inv_0131",
    },
    {
      id: "ntf_2",
      title: "Excavator 20t (EQ-004) is due its 250-hour service in 2 days",
      createdAt: at(0, "07:30"),
      read: false,
      href: "/equipment",
    },
    {
      id: "ntf_3",
      title: "Folake Adeyemi raised PO-2026-0232 for your approval",
      createdAt: at(-1, "17:40"),
      read: false,
      href: "/inventory/orders",
    },
    {
      id: "ntf_4",
      title: "Chinedu Eze filed the daily report for Lekki Palms Residences",
      createdAt: at(-1, "16:52"),
      read: false,
      href: "/projects/prj_lekki/reports",
    },
    {
      id: "ntf_5",
      title: "3 Working at height certificates expire within three weeks",
      createdAt: at(-1, "09:00"),
      read: false,
      href: "/staff",
    },
    {
      id: "ntf_6",
      title: "Crestview Holdings Ltd paid INV-2026-0143 in full",
      createdAt: at(-5, "11:20"),
      read: true,
      href: "/invoices?invoice=inv_0143",
    },
  ];

  return {
    day: day(0),
    currentUser: {
      id: person.adaeze.id,
      name: person.adaeze.name,
      email: "adaeze.okafor@brickbybrick.example",
      role: person.adaeze.role,
    },
    people: Object.values(person),
    projects,
    phases,
    budgets,
    issues,
    teams,
    milestones,
    siteReports,
    variationOrders,
    clients: [...Object.values(client), ...buyers, tenant],
    invoices,
    invoicing,
    settings,
    sessions,
    fieldPlans,
    stockItems,
    locations,
    stock,
    stockMovements,
    suppliers,
    purchasing,
    materialRequests,
    purchaseOrders,
    quoteRequests,
    supplierBills,
    sequences: {
      purchaseOrder: 233,
      invoice: 149,
      transfer: 341,
      receipt: 907,
      quoteRequest: 93,
      equipment: 14,
      maintenance: equipment.reduce((count, item) => count + item.maintenance.length, 0),
      certification: certifications.length,
      activity: clientActivity.length,
      lead: leads.length,
      folder: folders.length,
      document: documents.length,
      role: roles.length,
      user: users.length,
      audit: audit.length,
    },
    equipment,
    timesheets,
    certifications,
    clockIns,
    leave,
    developments,
    units,
    clientActivity,
    leads,
    reportSchedules: ["receivables-aging"],
    folders,
    documents,
    roles,
    users,
    audit,
    cashFlow,
    notifications,
  };
}

/**
 * Subtotal, VAT and total for a purchase order's lines, to the kobo. The
 * server works these out; a client's preview is only ever a preview.
 */
export function orderTotals(
  lines: Pick<PurchaseOrderLine, "quantity" | "unitPrice">[],
  vatRate: number,
): Pick<PurchaseOrder, "subtotal" | "vat" | "total"> {
  const toKobo = (amount: number) => Math.round(amount * 100);
  const subtotal = lines.reduce(
    (total, entry) => total + toKobo(entry.quantity * entry.unitPrice),
    0,
  );
  const vat = Math.round(subtotal * vatRate);
  return { subtotal: subtotal / 100, vat: vat / 100, total: (subtotal + vat) / 100 };
}
