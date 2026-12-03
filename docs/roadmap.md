# Roadmap: what's parked, and what comes next

v1 is a small core on purpose. It has to make sense to a firm that has never used software like this, in one
walkthrough, and its backend has to be small enough to build properly. Everything else from the design was
built on mock data first, then taken off `main` on 17 November 2026. It's kept, working, on the
**`full-design` branch** (commit `11f5310`).

To bring a feature back, start from that branch: its screens, its `lib/api` and `lib/queries` files, and its
`mocks/routes/*` file, which is the spec for the Express routes. Expect to adapt it to what `main` has changed
since: units of measure, notes and documents, progress by stage.

Each feature below is grouped into an add-on it could be sold as.

## Parked add-ons

### Workforce

People on site, day by day.

- **Attendance**: who's clocked in today on each site (gate QR, the field app, a supervisor), lateness, leave.
- **Timesheets**: a week's hours per crew or person, submitted from site, approved or queried, labour cost
  worked out by the server (overtime at 1.5×).
- **Certifications**: certificates and licences with expiry dates, renewals, reminders.
- **Labour cost report**.
- On `full-design`: `components/staff/{attendance,timesheets,certifications}.tsx`, `mocks/staff.ts`,
  `mocks/routes/staff.ts`.
- Backend: daily records that grow fast (clock-ins), a scheduled job for reminders, SMS.

### Procurement

Buying beyond a plain purchase order.

- **Quote requests (RFQs)**: ask several suppliers to price an item, record their quotes, scored on price,
  lead time and on-time record; awarding one drafts the purchase order.
- **Supplier bills**: a three-way match of bill, order and delivery; approve into a weekly payment run, or
  query.
- **Supplier compliance**: certificate of incorporation, tax clearance and agreement on file and in date
  before a supplier can be approved. In v1 these are just documents filed under the supplier.
- **Supplier statement**.
- On `full-design`: `components/suppliers/{quote-requests,request-quotes-sheet,supplier-bills}.tsx`,
  `mocks/purchasing.ts`, `mocks/routes/suppliers.ts`.
- Backend: scoring, matching rules, scheduled payment runs, withholding tax.

### Plant & equipment

- **Register**: owned and hired plant, where it is, who's operating it.
- **Services, moves, fuel and hours**: a 14-day usage chart, maintenance log, service due alerts on the
  dashboard.
- On `full-design`: `components/equipment/`, `mocks/equipment.ts`, `mocks/routes/equipment.ts`.

### Sales (for developers)

A different buyer from a contractor: a developer selling or letting units.

- **Properties**: developments, a stacking plan of units, reserve and sell.
- **Buyers and the leads pipeline**: enquiry, viewing, offer, reserved.
- **Sale instalments** on invoices; clients split into contract clients and property buyers.
- **Sales report**, and sales figures on the dashboard.
- On `full-design`: `components/properties/`, `components/clients/sales-pipeline.tsx`, `mocks/properties.ts`,
  `mocks/routes/properties.ts`, the leads routes in `mocks/routes/clients.ts`.

### Scheduling

- **Programme**: phases on a Gantt chart with planned dates and their own progress; milestones.
- On `full-design`: `components/projects/project-schedule.tsx`, `components/charts/gantt-chart.tsx`,
  `mocks/programme.ts` (phases).
- v1 measures progress by stage instead (see below). Scheduling would sit beside it, not replace it.

### Insights

- **Reports**: budget against progress, receivables ageing, stock valuation, labour cost, sales; CSV, print,
  emailed on Mondays.
- **Cash flow chart** on the dashboard; the dashboard export.
- On `full-design`: `components/reports/`, `components/charts/` (column chart, stacked bar, bar list),
  `mocks/routes/reports.ts`.

### Field app

- A phone-first app at `/field`: today on site (plan, clock-in, deliveries), the daily report, one queue of
  approvals.
- On `full-design`: `app/(field)/`, `components/field/`, `mocks/routes/field.ts`.
- v1 covers the most important part from the main app, which works on a phone: posting a site report with
  photos, and requesting materials.

### Document control

- **Folders, revisions by code** (Rev A, B, C) and **approval** of drawings.
- On `full-design`: `components/documents/`, `mocks/routes/documents.ts`.
- v1 keeps documents simple: one list per record, no versions or approval.

### Access control

- **A role editor**: a grid of actions per module, data scope (all sites, assigned sites, own records),
  approval limits.
- **Client users**: a client's own logins (a client portal).
- **Security settings**: required 2-step sign-in, single sign-on, idle timeout, sessions; **integrations**;
  **approval rules** in Settings.
- v1 has six fixed roles, described in words.

## Next, from what v1 taught us

- **Custom progress stages**: let a company set its own stages and weights (a fit-out has no
  substructure). The API already serves the stages (`GET /progress-stages`), so the screens won't change.
- **Page documents and site reports on the server**: site reports already page; documents load whole for now.
- **Unit conversions**: units have a kind (count, weight, volume) and a factor, so a tonne can be bought and
  bags issued.
- **Field-by-field server errors**, once the backend settles its error format.
