import { resetDb } from "./db";
import { createRouter } from "./router";
import { registerAccessRoutes } from "./routes/access";
import { registerAuthRoutes } from "./routes/auth";
import { registerClientRoutes } from "./routes/clients";
import { registerDashboardRoutes } from "./routes/dashboard";
import { registerDocumentRoutes } from "./routes/documents";
import { registerFieldRoutes } from "./routes/field";
import { registerEquipmentRoutes } from "./routes/equipment";
import { registerInventoryRoutes } from "./routes/inventory";
import { registerInvoiceRoutes } from "./routes/invoices";
import { registerMeRoutes } from "./routes/me";
import { registerPeopleRoutes } from "./routes/people";
import { registerProjectRoutes } from "./routes/projects";
import { registerPropertyRoutes } from "./routes/properties";
import { registerReportRoutes } from "./routes/reports";
import { registerSearchRoutes } from "./routes/search";
import { registerSettingsRoutes } from "./routes/settings";
import { registerStaffRoutes } from "./routes/staff";
import { registerSupplierRoutes } from "./routes/suppliers";

/**
 * The stand-in backend, served by app/api/[...path]/route.ts.
 *
 * As each area moves to the real Express API, its register… call goes, and
 * the requests it handled get forwarded there instead. When the last one
 * goes, so does this folder.
 */
export const mockApi = createRouter();

/*
 * Not part of the API: puts the mock data back to the seed, so a test (or
 * you) can start from a known state without restarting the server.
 */
mockApi.post("/__mock/reset", ({ now }) => resetDb(now));

registerAuthRoutes(mockApi);
registerMeRoutes(mockApi);
registerPeopleRoutes(mockApi);
registerDashboardRoutes(mockApi);
registerProjectRoutes(mockApi);
registerInventoryRoutes(mockApi);
registerSupplierRoutes(mockApi);
registerEquipmentRoutes(mockApi);
registerStaffRoutes(mockApi);
registerPropertyRoutes(mockApi);
registerDocumentRoutes(mockApi);
registerAccessRoutes(mockApi);
registerSettingsRoutes(mockApi);
registerFieldRoutes(mockApi);
registerInvoiceRoutes(mockApi);
registerClientRoutes(mockApi);
registerReportRoutes(mockApi);
registerSearchRoutes(mockApi);
