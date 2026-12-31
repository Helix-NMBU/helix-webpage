import { taskScopes } from "../ProjectManagement/task-scopes";
import { financeRoutes } from "../Finance/routes";
import { vehicleCatalogPath } from "../VehicleCatalog/access";

// The sidebar and React.lazy share the same imports. Warming a module never
// mounts the page or starts its protected data requests.
export const memberPages = {
  WonDeals: () => import("../PartnerDeals/WonDeals").then(module => ({ default: module.WonDeals })),
  PartnerDirectory: () => import("../PartnerDeals/PartnerDirectory"),
  SponsorPipeline: () => import("../PartnerDeals/Pipeline"),
  PartnerRequests: () => import("../PartnerRequests/PartnerRequestsPage"),
  PartnerAccess: () => import("../PartnerAccess/PartnerAccessPage"),
  CalendarPage: () => import("./CalendarPage"),
  MailWorkspace: () => import("./MailWorkspace").then(module => ({ default: module.MailWorkspace })),
  RecruitmentPortal: () => import("../Recruitment/RecruitmentPortal"),
  ManagementPurchasesPage: () => import("../Finance/ManagementPurchasesPage"),
  FinanceEntry: () => import("../Finance/FinancePages").then(module => ({ default: module.FinanceEntry })),
  MembersPage: () => import("../Workspace/MembersPage").then(module => ({ default: module.MembersPage })),
  ProjectDetailPage: () => import("../Workspace/ProjectDetailPage").then(module => ({ default: module.ProjectDetailPage })),
  DepartmentHomePage: () => import("../Workspace/DepartmentHomePage").then(module => ({ default: module.DepartmentHomePage })),
  ProjectsPage: () => import("../Workspace/ProjectsPage").then(module => ({ default: module.ProjectsPage })),
  DepartmentsPage: () => import("../Workspace/DepartmentsPage").then(module => ({ default: module.DepartmentsPage })),
  SystemsPage: () => import("../Schedule/SystemsPage"),
  SchedulePage: () => import("../Schedule/SchedulePage"),
  InventoryPage: () => import("../Inventory/InventoryPage"),
  VehicleCatalogPage: () => import("../VehicleCatalog/VehicleCatalogPage"),
  DepartmentProjectsPage: () => import("../Workspace/DepartmentViews").then(module => ({ default: module.DepartmentProjectsPage })),
  ModuleTasksPage: () => import("../Workspace/ModuleTasksPage"),
  DepartmentTasksPage: () => import("../Workspace/DepartmentViews").then(module => ({ default: module.DepartmentTasksPage })),
  ProjectManagement: () => import("../ProjectManagement/ProjectManagement"),
};

const destinations = new Map<string, () => Promise<unknown>>([
  ["/members", memberPages.MembersPage],
  ["/projects", memberPages.ProjectsPage],
  ["/production/projects", memberPages.ProjectsPage],
  ["/business/projects", memberPages.ProjectsPage],
  ["/departments", memberPages.DepartmentsPage],
  ...Object.values(taskScopes).map(scope => [scope.path, memberPages.ModuleTasksPage] as const),
  ["/tasks", memberPages.ProjectManagement],
  ["/season-overview", memberPages.ProjectManagement],
  ["/calendar", memberPages.CalendarPage],
  ["/mail", memberPages.MailWorkspace],
  ["/recruiting/applications", memberPages.RecruitmentPortal],
  ["/recruiting/positions", memberPages.RecruitmentPortal],
  [financeRoutes.purchases, memberPages.ManagementPurchasesPage],
  ["/companies", memberPages.PartnerDirectory],
  ["/contacts", memberPages.PartnerDirectory],
  ["/sponsor-pipeline", memberPages.SponsorPipeline],
  ["/partner-deals", memberPages.WonDeals],
  ["/partner-requests", memberPages.PartnerRequests],
  ["/partner-access", memberPages.PartnerAccess],
  [financeRoutes.overview, memberPages.FinanceEntry],
  [financeRoutes.budgets, memberPages.FinanceEntry],
  ["/production/systems", memberPages.SystemsPage],
  ["/production/schedule", memberPages.SchedulePage],
  ["/production/inventory", memberPages.InventoryPage],
  [vehicleCatalogPath, memberPages.VehicleCatalogPage],
]);

export function preloadMemberPage(path: string) {
  const load = destinations.get(path)
    ?? (/^\/projects\/[^/]+$/.test(path) ? memberPages.ProjectDetailPage : undefined)
    ?? (/^\/departments\/[^/]+$/.test(path) ? memberPages.DepartmentHomePage : undefined)
    ?? (/^\/departments\/[^/]+\/tasks$/.test(path) ? memberPages.DepartmentTasksPage : undefined)
    ?? (/^\/departments\/[^/]+\/projects$/.test(path) ? memberPages.DepartmentProjectsPage : undefined);
  // Speculation must never interrupt the current page. Navigation still owns errors.
  void load?.().catch(() => {});
}
