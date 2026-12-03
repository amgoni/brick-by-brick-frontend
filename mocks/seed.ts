import type {
  AuditEntry,
  BudgetLine,
  Client,
  CompanyProfile,
  CurrentUser,
  DocumentFile,
  EmploymentType,
  FinanceSettings,
  InvoiceEvent,
  InvoiceLine,
  InvoicePayment,
  InvoicingSettings,
  ISODate,
  ISODateTime,
  MaterialRequest,
  Naira,
  Note,
  Notification,
  NotificationRule,
  PaymentMethod,
  ProgressStage,
  ProjectDetail,
  ProjectIssue,
  ProjectTeam,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchasingSettings,
  RecordType,
  Ref,
  Role,
  ScheduleHealth,
  Session,
  SiteReport,
  StockItem,
  StockItemRef,
  StockLocation,
  StockMovement,
  SupplierStatus,
  UnitOfMeasure,
  UnitRef,
  Upload,
  UserStatus,
  VariationOrder,
  Workplace,
} from "@/lib/api/types";
import { formatDate, formatMonth } from "@/lib/format";
import { invoiceTotals, paymentEvent } from "./invoicing";
import { generateBudget } from "./programme";
import { latestFor, progressOf } from "./progress";
import { lagosAt, lagosDay } from "./time";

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
 * A project as stored. What ProjectDetail has beyond this is worked out when
 * it's read: `committed` from the budget, the stage, progress and health from
 * its latest progress update, `lastReportAt` from its site reports.
 */
export type ProjectRecord = Omit<
  ProjectDetail,
  "committed" | "stage" | "progress" | "health" | "lastReportAt"
>;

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

/** A unit as stored. How many records use it is counted when it's read. */
export type UnitRecord = Omit<UnitOfMeasure, "inUse">;

/** A progress update as stored. Its project's progress is worked out from the stage when read. */
export interface ProgressRecord {
  id: string;
  projectId: string;
  stageId: string;
  health: ScheduleHealth;
  note: string | null;
  author: Ref;
  createdAt: ISODateTime;
}

/** A site report as stored. Its attachments are the documents it brought in. */
export type SiteReportRecord = Omit<SiteReport, "attachments">;

/** A note as stored. Its attachments are the documents it brought in. */
export type NoteRecord = Omit<Note, "attachments">;

/** A role as stored; how many users have it is counted when it's read. */
export type RoleRecord = Omit<Role, "users">;

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  roleId: string;
  /** The staff member this account is. */
  personId: string | null;
  twoStep: boolean;
  status: UserStatus;
  lastActiveAt: ISODateTime | null;
}

export type AuditRecord = AuditEntry;

/** Settings as stored. Numbering previews are worked out when read. */
export interface SettingsRecord {
  company: CompanyProfile;
  finance: FinanceSettings;
  notifications: NotificationRule[];
  morningDigest: boolean;
}

/**
 * A document as stored: the file and what it's filed under. The owner keeps
 * only the record's id; its name is looked up when it's read, so renaming a
 * supplier renames its folder.
 */
export interface DocumentRecord {
  id: string;
  name: string;
  contentType: string;
  size: number;
  owner: { type: "company" } | { type: RecordType; id: string };
  source: DocumentFile["source"];
  uploadedBy: Ref;
  uploadedAt: ISODateTime;
  /** Base64. Null for the seeded files, which have no content; they're served as stand-ins. */
  content: string | null;
}

/** A file uploaded and not yet attached to anything. */
export interface UploadRecord extends Upload {
  content: string;
  uploadedAt: ISODateTime;
}

export interface PersonRecord extends Ref {
  role: string;
  phone: string | null;
  employment: EmploymentType;
  workplace: Workplace;
}

/**
 * A supplier as stored. `openOrders` isn't here: it's counted from the
 * purchase orders when it's read. The full account number
 * stays on the server; only its last four digits are ever sent.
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
  /*
   * Stand-ins for figures the backend will work out itself: spend from the
   * year's purchase orders, the on-time rate from delivery dates against
   * promised ones.
   */
  spendThisYear: Naira;
  onTimeRate: number | null;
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
  budgets: Record<string, BudgetLine[]>;
  issues: Record<string, ProjectIssue[]>;
  teams: Record<string, ProjectTeam>;
  /** The same for every company for now. */
  progressStages: ProgressStage[];
  progressUpdates: ProgressRecord[];
  siteReports: SiteReportRecord[];
  variationOrders: VariationOrder[];
  clients: Client[];
  invoices: InvoiceRecord[];
  /** What Settings doesn't decide; GET /invoicing/settings adds the rest from `settings`. */
  invoicing: Pick<InvoicingSettings, "vatRate" | "paymentTerms" | "retentionRates">;
  settings: SettingsRecord;
  sessions: Session[];
  unitsOfMeasure: UnitRecord[];
  stockItems: StockItem[];
  locations: StockLocation[];
  stock: StockLevelRecord[];
  stockMovements: StockMovement[];
  suppliers: SupplierRecord[];
  purchasing: PurchasingSettings;
  materialRequests: MaterialRequest[];
  purchaseOrders: PurchaseOrder[];
  /** The last number given out, per kind of record: PO-2026-0233, INV-2026-0149, TRF-0341, GRN-0907. */
  sequences: {
    purchaseOrder: number;
    invoice: number;
    transfer: number;
    receipt: number;
    stockItem: number;
    unit: number;
    progress: number;
    siteReport: number;
    note: number;
    document: number;
    upload: number;
    user: number;
    audit: number;
  };
  notes: NoteRecord[];
  documents: DocumentRecord[];
  uploads: UploadRecord[];
  roles: RoleRecord[];
  users: UserRecord[];
  audit: AuditRecord[];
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
      contact: "Bayo Akande, Head of Development",
      email: "payables@crestview.example",
      phone: "0803 554 2190",
    },
    oyo: {
      id: "cli_oyo",
      name: "Oyo Retail Ventures Ltd",
      contact: "Kemi Adegoke, Projects Director",
      email: "accounts@oyoretail.example",
      phone: "0805 330 7712",
    },
    yabaLabs: {
      id: "cli_yabalabs",
      name: "Yaba Labs Ltd",
      contact: "Seun Ogundipe, COO",
      email: "ap@yabalabs.example",
      phone: "0809 778 1025",
    },
    harbourline: {
      id: "cli_harbourline",
      name: "Harbourline Partners",
      contact: "Ifeanyi Obi, Facilities manager",
      email: "accounts@harbourline.example",
      phone: "0802 640 3317",
    },
    arewa: {
      id: "cli_arewa",
      name: "Arewa Capital Partners",
      contact: "Hadiza Bello, Investment manager",
      email: "finance@arewacap.example",
      phone: "0803 912 6650",
    },
    ngoziOkonkwo: {
      id: "cli_nokonkwo",
      name: "Ngozi Okonkwo",
      contact: null,
      email: "n.okonkwo@mail.example",
      phone: "0806 221 9083",
    },
    ifeoma: {
      id: "cli_ichukwu",
      name: "Ifeoma Chukwu",
      contact: null,
      email: "ifeoma.c@mail.example",
      phone: "0802 118 4426",
    },
    emekaNwosu: {
      id: "cli_enwosu",
      name: "Emeka Nwosu",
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
      budget: 1_840_000_000,
      spent: 1_070_000_000,
      billed: 1_100_000_000,
      startDate: day(-288),
      targetDate: day(246),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.chinedu),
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
      budget: 4_200_000_000,
      spent: 1_720_000_000,
      billed: 1_680_000_000,
      startDate: day(-380),
      targetDate: day(520),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.folake),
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
      budget: 960_000_000,
      spent: 806_000_000,
      billed: 816_000_000,
      startDate: day(-610),
      targetDate: day(65),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.ibrahim),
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
      budget: 1_350_000_000,
      spent: 419_000_000,
      billed: 405_000_000,
      startDate: day(-200),
      targetDate: day(395),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.kunle),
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
      budget: 310_000_000,
      spent: 47_000_000,
      billed: 119_000_000,
      startDate: day(-45),
      targetDate: day(120),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.zainab),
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
      budget: 2_110_000_000,
      spent: 38_000_000,
      billed: 0,
      startDate: day(13),
      targetDate: day(740),
      pausedDate: null,
      completedDate: null,
      manager: ref(person.chinedu),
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
      budget: 780_000_000,
      spent: 96_000_000,
      billed: 0,
      startDate: day(-300),
      targetDate: day(-60),
      pausedDate: day(-80),
      completedDate: null,
      manager: ref(person.kunle),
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
      budget: 240_000_000,
      spent: 231_000_000,
      billed: 240_000_000,
      startDate: day(-330),
      targetDate: day(-95),
      pausedDate: null,
      completedDate: day(-95),
      manager: ref(person.folake),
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

  /*
   * The units the company counts and measures in. Stock items and invoice
   * lines below name theirs by symbol; they're matched to these.
   */
  const unitsOfMeasure: UnitRecord[] = [
    { id: "uom_bags", name: "Bags (50 kg)", symbol: "bags", wholeNumbers: true },
    { id: "uom_t", name: "Tonnes", symbol: "t", wholeNumbers: false },
    { id: "uom_m2", name: "Square metres", symbol: "m²", wholeNumbers: false },
    { id: "uom_m3", name: "Cubic metres", symbol: "m³", wholeNumbers: false },
    { id: "uom_m", name: "Metres", symbol: "m", wholeNumbers: false },
    { id: "uom_pcs", name: "Pieces", symbol: "pcs", wholeNumbers: true },
    { id: "uom_sheets", name: "Sheets", symbol: "sheets", wholeNumbers: true },
    { id: "uom_lengths", name: "Lengths (6 m)", symbol: "lengths", wholeNumbers: true },
    { id: "uom_rolls", name: "Rolls", symbol: "rolls", wholeNumbers: true },
    { id: "uom_pails", name: "Pails (20 L)", symbol: "pails", wholeNumbers: true },
    { id: "uom_trips", name: "Trips (tipper loads)", symbol: "trips", wholeNumbers: true },
    { id: "uom_item", name: "Items", symbol: "item", wholeNumbers: false },
    { id: "uom_month", name: "Months", symbol: "month", wholeNumbers: false },
  ];

  const unit = (symbol: string): UnitRef => {
    const found = unitsOfMeasure.find((entry) => entry.symbol === symbol)!;
    return { id: found.id, symbol: found.symbol, wholeNumbers: found.wholeNumbers };
  };

  /*
   * The stages every project goes through, and what each is worth. A site's
   * progress is the weight of the stages before the one it's at, so these add
   * up to 1 and Handover, the last, weighs nothing.
   */
  const progressStages: ProgressStage[] = [
    { id: "stg_mobilisation", name: "Mobilisation", weight: 0.05 },
    { id: "stg_substructure", name: "Substructure", weight: 0.15 },
    { id: "stg_superstructure", name: "Superstructure", weight: 0.3 },
    { id: "stg_roofing", name: "Roofing", weight: 0.1 },
    { id: "stg_services", name: "MEP services", weight: 0.15 },
    { id: "stg_finishes", name: "Finishes", weight: 0.2 },
    { id: "stg_external", name: "External works", weight: 0.05 },
    { id: "stg_handover", name: "Handover", weight: 0 },
  ];

  /*
   * Files that came in with a report, an update or a note. The seeded ones
   * have no content: the API serves a stand-in picture or page for them.
   */
  const attached: DocumentRecord[] = [];
  const attach = (
    owner: DocumentRecord["owner"],
    source: DocumentRecord["source"],
    by: Ref,
    when: ISODateTime,
    names: string[],
  ) => {
    for (const name of names) {
      attached.push({
        id: `doc_${String(attached.length + 1).padStart(3, "0")}`,
        name,
        contentType: name.endsWith(".pdf") ? "application/pdf" : "image/jpeg",
        size: name.endsWith(".pdf")
          ? 380_000 + name.length * 9_000
          : 2_100_000 + name.length * 31_000,
        owner,
        source,
        uploadedBy: ref(by),
        uploadedAt: when,
        content: null,
      });
    }
  };

  // Each active site's way to where it is now, oldest first.
  const progressUpdates: ProgressRecord[] = [];
  const update = (
    projectId: string,
    stage: string,
    health: ScheduleHealth,
    author: PersonRecord,
    createdAt: ISODateTime,
    note: string | null,
    photos: string[] = [],
  ) => {
    const id = `upd_${String(progressUpdates.length + 1).padStart(3, "0")}`;
    const stageId = progressStages.find((entry) => entry.name === stage)!.id;
    progressUpdates.push({ id, projectId, stageId, health, note, author: ref(author), createdAt });
    attach(
      { type: "project", id: projectId },
      { kind: "progress_update", id },
      author,
      createdAt,
      photos,
    );
  };
  update(
    "prj_lekki",
    "Mobilisation",
    "on_track",
    person.chinedu,
    at(-284, "09:10"),
    "Hoarding up, site cabins in, setting out done with the surveyor.",
  );
  update(
    "prj_lekki",
    "Substructure",
    "on_track",
    person.chinedu,
    at(-250, "16:30"),
    "Piling finished. Excavating for the pile caps.",
  );
  update(
    "prj_lekki",
    "Superstructure",
    "on_track",
    person.chinedu,
    at(-140, "17:05"),
    "Ground floor slab cast. The frame starts this week.",
    ["Ground floor slab.jpg"],
  );
  update(
    "prj_lekki",
    "Roofing",
    "on_track",
    person.chinedu,
    at(-6, "17:40"),
    "Frame is up to level 6 and the first roof trusses are on site. Blockwork and the level 6 slab carry on alongside.",
    ["Roof trusses delivered.jpg", "Level 6 from the street.jpg"],
  );
  update("prj_ikoyi", "Mobilisation", "on_track", person.folake, at(-376, "10:00"), null);
  update(
    "prj_ikoyi",
    "Substructure",
    "on_track",
    person.folake,
    at(-330, "15:20"),
    "Basement dig started. Dewatering pumps running day and night.",
  );
  update(
    "prj_ikoyi",
    "Superstructure",
    "on_track",
    person.folake,
    at(-150, "16:45"),
    "Podium slab done. Tower core climbing.",
  );
  update(
    "prj_ikoyi",
    "Superstructure",
    "at_risk",
    person.folake,
    at(-9, "18:10"),
    "Level 9 columns cast, but the 16mm rebar is two weeks late from Dangote. The level 10 slab is at risk. Looking at a second supplier.",
  );
  update("prj_maitama", "Mobilisation", "on_track", person.ibrahim, at(-605, "09:00"), null);
  update("prj_maitama", "Substructure", "on_track", person.ibrahim, at(-560, "15:00"), null);
  update(
    "prj_maitama",
    "Superstructure",
    "on_track",
    person.ibrahim,
    at(-470, "15:00"),
    "All twelve terraces out of the ground.",
  );
  update("prj_maitama", "Roofing", "on_track", person.ibrahim, at(-300, "16:00"), null);
  update(
    "prj_maitama",
    "MEP services",
    "on_track",
    person.ibrahim,
    at(-200, "16:20"),
    "Roofs on across the site. First fix starting on T1 to T4.",
  );
  update(
    "prj_maitama",
    "Finishes",
    "on_track",
    person.ibrahim,
    at(-20, "17:00"),
    "Painting and snagging from T3 on. Handover of the first six terraces planned for next month.",
    ["T3 living room.jpg"],
  );
  update("prj_ibadan", "Mobilisation", "on_track", person.kunle, at(-196, "10:30"), null);
  update(
    "prj_ibadan",
    "Substructure",
    "on_track",
    person.kunle,
    at(-120, "16:10"),
    "Piling done on grids A and B.",
  );
  update(
    "prj_ibadan",
    "Substructure",
    "delayed",
    person.kunle,
    at(-12, "17:25"),
    "Two weeks of rain flooded the pile cap excavations on grid C. Pumping out; the ground beams move back about three weeks.",
    ["Grid C flooded.jpg"],
  );
  update(
    "prj_yaba",
    "Mobilisation",
    "on_track",
    person.zainab,
    at(-44, "11:00"),
    "Strip-out started on level 1.",
  );
  update(
    "prj_yaba",
    "MEP services",
    "on_track",
    person.zainab,
    at(-25, "16:40"),
    "Strip-out done. Containment and first-fix cabling on levels 1 and 2.",
  );
  update("prj_gbagada", "Mobilisation", "on_track", person.kunle, at(-296, "10:00"), null);
  update(
    "prj_gbagada",
    "Substructure",
    "delayed",
    person.kunle,
    at(-80, "12:00"),
    "On hold while the client reviews funding. Site secured; plant off hired.",
  );
  update("prj_vi", "Finishes", "on_track", person.folake, at(-140, "15:00"), null);
  update(
    "prj_vi",
    "Handover",
    "on_track",
    person.folake,
    at(-95, "14:00"),
    "Handed over to the client. Defects period runs six months.",
    ["Handover certificate.pdf"],
  );

  /** What each project's progress comes to now, from its latest update. */
  const progressAt: Record<string, number> = {};
  for (const record of projects) {
    progressAt[record.id] = progressOf(progressStages, latestFor(progressUpdates, record.id));
  }

  // Lekki Palms' cost codes are the design board's, exactly.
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

  const budgets: Record<string, BudgetLine[]> = {};
  for (const record of projects) {
    if (record.id === "prj_lekki") {
      budgets[record.id] = lekkiCosts.map(([code, name, budget, committed, spent]) => ({
        code,
        name,
        budget: budget * MILLION,
        committed: committed * MILLION,
        spent: spent * MILLION,
      }));
    } else {
      budgets[record.id] = generateBudget(record, progressAt[record.id] ?? 0);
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

  const member = (who: PersonRecord, role: string, leads: number | null = null) => ({
    person: ref(who),
    role,
    leads,
  });
  const teams: Record<string, ProjectTeam> = {
    prj_lekki: {
      members: [
        member(person.chinedu, "Project manager"),
        member(person.tolu, "Site engineer"),
        member(person.ngozi, "Quantity surveyor"),
        member(person.musa, "HSE officer"),
        member(person.bisi, "Storekeeper"),
        member(person.sunday, "Foreman, masonry", 22),
      ],
      subcontractors: [
        {
          id: "sub_lpr_aqua",
          name: "Aqua MEP Services Ltd",
          trade: "Plumbing & electrical",
          contractValue: 212 * MILLION,
        },
        {
          id: "sub_lpr_prime",
          name: "Prime Roofing Co.",
          trade: "Roof structure & covering",
          contractValue: 64 * MILLION,
        },
      ],
    },
    prj_ikoyi: {
      members: [
        member(person.folake, "Project manager"),
        member(person.ifeanyi, "Site engineer"),
        member(person.ngozi, "Quantity surveyor"),
        member(person.emeka, "Crane operator"),
      ],
      subcontractors: [
        {
          id: "sub_ict_apex",
          name: "Apex Formwork Ltd",
          trade: "Formwork & falsework",
          contractValue: 310 * MILLION,
        },
        {
          id: "sub_ict_aqua",
          name: "Aqua MEP Services Ltd",
          trade: "Plumbing & electrical",
          contractValue: 486 * MILLION,
        },
      ],
    },
    prj_maitama: {
      members: [member(person.ibrahim, "Site manager"), member(person.hauwa, "Site engineer")],
      subcontractors: [
        {
          id: "sub_mtc_capital",
          name: "Capital Finishes Ltd",
          trade: "Painting & tiling",
          contractValue: 58 * MILLION,
        },
      ],
    },
    prj_ibadan: {
      members: [member(person.kunle, "Project manager"), member(person.yakubu, "Plant operator")],
      subcontractors: [
        {
          id: "sub_irp_deep",
          name: "Deep Foundations Ltd",
          trade: "Piling & pile caps",
          contractValue: 145 * MILLION,
        },
      ],
    },
    prj_yaba: {
      members: [member(person.zainab, "Fit-out lead")],
      subcontractors: [
        {
          id: "sub_yth_aqua",
          name: "Aqua MEP Services Ltd",
          trade: "Mechanical & electrical",
          contractValue: 96 * MILLION,
        },
      ],
    },
    prj_ajah: {
      members: [
        member(person.chinedu, "Project manager"),
        member(person.ngozi, "Quantity surveyor"),
      ],
      subcontractors: [],
    },
    prj_gbagada: {
      members: [member(person.kunle, "Project manager")],
      subcontractors: [],
    },
    prj_vi: {
      members: [member(person.folake, "Project manager")],
      subcontractors: [],
    },
  };

  // Reports from site, as they'd come in on WhatsApp: a few lines and some photos.
  const siteReports: SiteReportRecord[] = [];
  const report = (
    code: string,
    author: PersonRecord,
    submittedAt: ISODateTime,
    body: string,
    photos: string[] = [],
  ) => {
    const id = `rep_${String(siteReports.length + 1).padStart(3, "0")}`;
    const where = p(code);
    siteReports.push({ id, project: where, author: ref(author), submittedAt, body });
    attach(
      { type: "project", id: where.id },
      { kind: "site_report", id },
      author,
      submittedAt,
      photos,
    );
  };
  report(
    "ICT",
    person.folake,
    at(-1, "17:10"),
    "Level 9 columns cast today. Still waiting on the 16mm rebar before we can start the L10 slab.",
    ["L9 columns 1.jpg", "L9 columns 2.jpg"],
  );
  report(
    "LPR",
    person.chinedu,
    at(-1, "16:52"),
    "Blockwork on level 5 about 70% done. Lost two hours to rain after 2pm, tarps on order. Cement down to 38 bags, I've raised a request.",
    ["Blockwork L5.jpg", "Scaffold lift 3.jpg", "Rain stop.jpg"],
  );
  report(
    "MTC",
    person.ibrahim,
    at(-1, "15:40"),
    "Snagging on T3 closed out. Painters started on T4.",
    ["T3 snag list signed.pdf", "T4 painting.jpg"],
  );
  report(
    "IRP",
    person.kunle,
    at(-1, "14:05"),
    "Pile caps on grid C poured this morning after the rain cleared. Dumper back from the workshop Thursday.",
    ["Grid C pile caps.jpg"],
  );
  report(
    "LPR",
    person.tolu,
    at(-2, "17:05"),
    `Level 6 slab formwork about 80% complete. Rebar fixing for the beams started. Pour booked for ${formatDate(day(30), "short")}.`,
    ["L6 formwork.jpg", "L6 beam rebar.jpg"],
  );
  report(
    "ICT",
    person.ifeanyi,
    at(-2, "12:30"),
    "Concrete cubes from the L8 pour passed at 7 days.",
    ["L8 cube results.pdf"],
  );
  report(
    "LPR",
    person.chinedu,
    at(-3, "16:40"),
    "Aqua MEP finished sleeves on L3 and started conduit runs on L4. Toolbox talk on working at height for all crews this morning.",
  );
  report(
    "LPR",
    person.tolu,
    at(-4, "17:15"),
    "Prime Roofing delivered 40% of the trusses. Rejected two for split members, replacements due Friday.",
    ["Rejected truss.jpg", "Truss delivery note.pdf"],
  );
  report(
    "YTH",
    person.zainab,
    at(-5, "16:30"),
    "Containment for level 2 cabling done. Ceiling grid starts Monday.",
    ["L2 containment.jpg"],
  );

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
      lines: seed.lines.map(([description, quantity, symbol, rate], index) => ({
        id: `${id}_${index + 1}`,
        description,
        quantity,
        unit: symbol,
        unitId: unit(symbol).id,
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
    },
    notifications: [
      notification("approval", "Approval needed", "The approver", [true, true, false]),
      notification("low_stock", "Stock below reorder level", "Storekeeper and project manager", [
        true,
        true,
        false,
      ]),
      notification("overdue", "Invoice overdue", "Accountant", [true, true, false]),
      notification("site_report", "Site report posted", "Project manager", [true, false, false]),
      notification("progress", "Site marked at risk or delayed", "Directors", [true, true, true]),
    ],
    morningDigest: true,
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
      device: "Chrome on Android",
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
  const stockItems: StockItem[] = itemRows.map(([sku, name, category, symbol, unitCost]) => ({
    id: `itm_${sku.toLowerCase()}`,
    sku,
    name,
    category,
    unit: unit(symbol),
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
  /*
   * A supplier's papers, filed under it in Documents: the certificate of
   * incorporation, and the tax clearance and supply agreement where there are
   * any. The numbers are days from today the latter two run to; the files
   * were uploaded when the supplier was taken on.
   */
  const docs = (taxClearance: number | null, agreement: number | null): string[] => [
    "Certificate of incorporation.pdf",
    ...(taxClearance === null
      ? []
      : [`Tax clearance certificate, valid to ${formatDate(day(taxClearance), "short")}.pdf`]),
    ...(agreement === null
      ? []
      : [`Supply agreement, renews ${formatDate(day(agreement), "short")}.pdf`]),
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
    papers: string[],
    note: string | null,
  ): SupplierRecord => {
    attach(
      { type: "supplier", id },
      { kind: "upload" },
      person.bisi,
      at(-200 + attached.length * 3, "11:00"),
      papers,
    );
    return {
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
      spendThisYear: spendMillions * MILLION,
      onTimeRate,
    };
  };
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
   * Notes. The Clients board's log of calls, emails and meetings comes over
   * as notes on each client; a few more sit on projects, suppliers and people.
   */
  const notes: NoteRecord[] = [];
  const note = (
    record: NoteRecord["record"],
    author: PersonRecord,
    createdAt: ISODateTime,
    body: string,
    files: string[] = [],
  ) => {
    const id = `note_${String(notes.length + 1).padStart(3, "0")}`;
    notes.push({ id, record, body, author: ref(author), createdAt });
    const owner = { ...record };
    attach(owner, { kind: "note", id }, author, createdAt, files);
  };
  const LOGGED = { call: "Call", email: "Email", meeting: "Meeting", note: null } as const;
  const activity = (
    who: Client,
    kind: keyof typeof LOGGED,
    offset: number,
    time: string,
    summary: string,
    by: PersonRecord,
  ) => {
    const label = LOGGED[kind];
    note(
      { type: "client", id: who.id },
      by,
      at(offset, time),
      label ? `${label}: ${summary}.` : `${summary}.`,
    );
  };

  activity(
    client.crestview,
    "email",
    -5,
    "10:12",
    "Second reminder for INV-2026-0131",
    person.ngozi,
  );
  activity(
    client.crestview,
    "call",
    -10,
    "15:40",
    "Disputes VO-010 quantities; site measure agreed",
    person.folake,
  );
  activity(
    client.crestview,
    "meeting",
    -17,
    "11:00",
    "Monthly progress walk with the client's QS",
    person.folake,
  );
  activity(
    client.oyo,
    "note",
    -1,
    "16:20",
    "Valuation 3 certified; INV-2026-0149 in draft",
    person.ngozi,
  );
  activity(
    client.oyo,
    "meeting",
    -24,
    "10:00",
    "Programme review: substructure 6 weeks behind",
    person.kunle,
  );
  activity(
    client.arewa,
    "meeting",
    -14,
    "14:30",
    "Pre-handover inspection booked for the terraces",
    person.rukayat,
  );
  activity(
    client.ngoziOkonkwo,
    "meeting",
    -23,
    "12:00",
    "Site visit to level 4 with the buyer",
    person.rukayat,
  );
  activity(
    client.emekaNwosu,
    "call",
    -6,
    "09:45",
    "Promised the final transfer by the end of the month",
    person.rukayat,
  );

  note(
    { type: "project", id: "prj_lekki" },
    person.chinedu,
    at(-9, "12:40"),
    "The client wants to see a sample of the thermally broken penthouse windows before VO-007 goes ahead. Supplier is sending one next week.",
    ["Window sample quote.pdf"],
  );
  note(
    { type: "project", id: "prj_ikoyi" },
    person.folake,
    at(-4, "09:15"),
    "Crestview's QS asked for weekly photos of the core. Please post them with your site reports.",
  );
  note(
    { type: "project", id: "prj_ibadan" },
    person.kunle,
    at(-11, "15:30"),
    "Agreed with the client to re-sequence the ground beams so grid A can carry on while C dries out.",
  );
  note(
    { type: "supplier", id: "sup_northgate" },
    person.bisi,
    at(-15, "10:20"),
    "Price review: ₦9,800 a bag holds to the end of the quarter if we keep ordering 400+ bags a month.",
  );
  note(
    { type: "supplier", id: "sup_apex" },
    person.bisi,
    at(-3, "14:05"),
    "16mm rebar delayed two weeks: their mill is down. Asked for a firm date in writing.",
    ["Apex delay letter.pdf"],
  );
  note(
    { type: "staff", id: "per_tolu" },
    person.adaeze,
    at(-30, "11:00"),
    "Passed the working at height refresher.",
    ["Working at height certificate.pdf"],
  );
  note(
    { type: "staff", id: "per_musa" },
    person.adaeze,
    at(-21, "16:45"),
    "Leads the toolbox talks on all Lagos sites from this month.",
  );

  /*
   * The Documents board's files, filed under the project their folder was
   * for, or the company. The files have no content: a download gets a
   * stand-in. Sizes are the board's, in bytes.
   */
  const FOLDER_OWNER: Record<string, string | null> = {
    fld_lpr: "prj_lekki",
    fld_lpr_drw: "prj_lekki",
    fld_lpr_con: "prj_lekki",
    fld_lpr_per: "prj_lekki",
    fld_lpr_rep: "prj_lekki",
    fld_ikc: "prj_ikoyi",
    fld_mtc: "prj_maitama",
    fld_irp: "prj_ibadan",
    fld_yth: "prj_yaba",
    fld_ajg: "prj_ajah",
  };
  const CONTENT_TYPES: Record<string, string> = {
    PDF: "application/pdf",
    DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    XLSX: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    DWG: "application/acad",
    ZIP: "application/zip",
    JPG: "image/jpeg",
  };
  const MB = 1_000_000;
  const uploader = (name: string): Ref => {
    const found = Object.values(person).find((entry) => entry.name === name);
    return found
      ? ref(found)
      : { id: `ext_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`, name };
  };
  const file = (
    folderId: string,
    code: string,
    name: string,
    type: string,
    revision: string | null,
    offset: number,
    uploadedBy: string,
    size: number,
  ): DocumentRecord => {
    const projectId = FOLDER_OWNER[folderId];
    return {
      id: `doc_${code.toLowerCase().replace(/[^a-z0-9]+/g, "")}`,
      name: `${code} ${name}${revision ? ` (${revision})` : ""}.${type.toLowerCase()}`,
      contentType: CONTENT_TYPES[type] ?? "application/octet-stream",
      size,
      owner: projectId ? { type: "project", id: projectId } : { type: "company" },
      source: { kind: "upload" },
      uploadedBy: uploader(uploadedBy),
      uploadedAt: at(offset, "11:30"),
      content: null,
    };
  };
  const documents: DocumentRecord[] = [
    file(
      "fld_lpr_drw",
      "LPR-ARC-101",
      "Ground floor plan",
      "PDF",
      "Rev D",
      -8,
      "Tolu Adebayo",
      4.2 * MB,
    ),
    file(
      "fld_lpr_drw",
      "LPR-ARC-102",
      "Typical floor plan, levels 1 to 5",
      "PDF",
      "Rev C",
      -24,
      "Tolu Adebayo",
      3.8 * MB,
    ),
    file(
      "fld_lpr_drw",
      "LPR-STR-201",
      "Level 6 slab reinforcement",
      "PDF",
      "Rev C",
      -2,
      "Structural consultant",
      6.1 * MB,
    ),
    file(
      "fld_lpr_drw",
      "LPR-STR-202",
      "Roof structure details",
      "PDF",
      "Rev B",
      -17,
      "Structural consultant",
      2.9 * MB,
    ),
    file(
      "fld_lpr_drw",
      "LPR-MEP-301",
      "Plumbing risers and stacks",
      "DWG",
      "Rev A",
      -4,
      "Aqua MEP Services",
      11.4 * MB,
    ),
    file(
      "fld_lpr_drw",
      "LPR-ARC-110",
      "Penthouse elevations",
      "PDF",
      "Rev B",
      -57,
      "Tolu Adebayo",
      2.2 * MB,
    ),
    file(
      "fld_lpr_con",
      "LPR-CON-001",
      "Main contract, design and build (signed)",
      "PDF",
      "Final",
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
      -6,
      "Ngozi Ume",
      420_000,
    ),
    file(
      "fld_lpr_per",
      "LPR-PRM-001",
      "Building permit approval",
      "PDF",
      null,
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
      -1,
      "Folake Adeyemi",
      1.9 * MB,
    ),
    file(
      "fld_ikc",
      "IKC-VO-010",
      "Variations VO-009 and VO-010, valuation backup",
      "XLSX",
      null,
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
      -3,
      "Ibrahim Musa",
      48 * MB,
    ),
    file(
      "fld_mtc",
      "MTC-ARC-AB1",
      "As-built drawings, terraces 1 to 4",
      "PDF",
      "Rev A",
      -6,
      "Ibrahim Musa",
      9.7 * MB,
    ),
    file(
      "fld_pol",
      "BBB-POL-001",
      "Health, safety and environment policy",
      "PDF",
      "v4",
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
      -160,
      "Legal",
      58_000,
    ),
  ];

  /*
   * The roles, fixed for now: what each can do is the server's rule, and the
   * screen lists it in these words. The company's accounts, and the audit log.
   */
  const roles: RoleRecord[] = [
    {
      id: "rol_admin",
      name: "Admin",
      description: "Runs the company's account.",
      can: [
        "Everything a director can",
        "Invite people and change their roles",
        "Change company settings and units",
      ],
    },
    {
      id: "rol_director",
      name: "Director",
      description: "Sees everything and approves anything.",
      can: [
        "See every project, order and invoice",
        "Approve material requests, purchase orders and variations of any amount",
        "Create and send invoices",
      ],
    },
    {
      id: "rol_pm",
      name: "Project manager",
      description: "Runs their own projects.",
      can: [
        "Update progress and post site reports on their projects",
        "Approve material requests and purchase orders for their projects, up to ₦5,000,000",
        "Add notes and documents to their projects",
      ],
    },
    {
      id: "rol_supervisor",
      name: "Site supervisor",
      description: "Reports from site.",
      can: [
        "Post site reports with photos and documents",
        "Request materials for their site",
        "Add notes to their site",
      ],
    },
    {
      id: "rol_store",
      name: "Storekeeper",
      description: "Keeps the stores and buys materials.",
      can: [
        "Receive deliveries and transfer stock",
        "Raise purchase orders and add stock items",
        "Add suppliers",
      ],
    },
    {
      id: "rol_accounts",
      name: "Accountant",
      description: "Bills clients and keeps track of payments.",
      can: [
        "Create and send invoices, and record payments",
        "Add clients",
        "See purchase orders and project budgets",
      ],
    },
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
    account(person.blessing, "rol_admin", true, minutesAgo(180)),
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
      "changed Bisi Alade's role to Storekeeper",
      "Previously Site supervisor",
      "role_change",
    ),
    auditEntry(
      -2,
      "11:05",
      "Blessing Effiong",
      "moved Tolu Adebayo from Gbagada Mews to Lekki Palms Residences",
      null,
      "record",
    ),
    auditEntry(
      -4,
      "08:31",
      "System",
      "locked the account of a former contractor after 5 failed sign-ins",
      "Unlocking needs an Admin",
      "sign_in",
    ),
    auditEntry(
      -14,
      "15:20",
      "Femi Adebanjo",
      "added the unit Trips (trips)",
      "For sand and granite deliveries by the tipper load",
      "settings",
    ),
    auditEntry(
      -24,
      "10:02",
      "Blessing Effiong",
      "invited Zainab Bello as Project manager",
      "Invitation accepted the next day",
      "invite",
    ),
  ];

  const notifications: Notification[] = [
    {
      id: "ntf_1",
      title: "INV-2026-0131 is 12 days overdue · Crestview Holdings Ltd",
      createdAt: at(0, "08:00"),
      read: false,
      href: "/invoices?invoice=inv_0131",
    },
    {
      id: "ntf_3",
      title: "Folake Adeyemi raised PO-2026-0232 for your approval",
      createdAt: at(-1, "16:40"),
      read: false,
      href: "/inventory/orders",
    },
    {
      id: "ntf_4",
      title: "Chinedu Eze posted a site report for Lekki Palms Residences",
      createdAt: at(-1, "16:52"),
      read: false,
      href: "/projects/prj_lekki/reports",
    },
    {
      id: "ntf_5",
      title: "Folake Adeyemi marked Ikoyi Crest Towers at risk",
      createdAt: at(-9, "18:10"),
      read: true,
      href: "/projects/prj_ikoyi",
    },
    {
      id: "ntf_6",
      title: "Crestview Holdings Ltd paid INV-2026-0143 in full",
      createdAt: at(-2, "11:20"),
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
    budgets,
    issues,
    teams,
    progressStages,
    progressUpdates,
    siteReports,
    variationOrders,
    clients: Object.values(client),
    invoices,
    invoicing,
    settings,
    sessions,
    unitsOfMeasure,
    stockItems,
    locations,
    stock,
    stockMovements,
    suppliers,
    purchasing,
    materialRequests,
    purchaseOrders,
    sequences: {
      purchaseOrder: 233,
      invoice: 149,
      transfer: 341,
      receipt: 907,
      stockItem: stockItems.length,
      unit: unitsOfMeasure.length,
      progress: progressUpdates.length,
      siteReport: siteReports.length,
      note: notes.length,
      document: documents.length + attached.length,
      upload: 0,
      user: users.length,
      audit: audit.length,
    },
    notes,
    documents: [...documents, ...attached],
    uploads: [],
    roles,
    users,
    audit,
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
