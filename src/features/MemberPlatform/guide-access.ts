import { hasModuleWork } from "./sidebar-destination";
import { canBrowseBom } from "../Bom/access";
import { isManagementMember } from "../Finance/purchase-access";
import { departmentAccess } from "../ProjectManagement/permissions";
import { canManageVehicleCatalog } from "../VehicleCatalog/access";
import type { WorkspaceDirectory } from "../Workspace/types";
import type { MemberFeatureState } from "./MemberFeatureAccess";
import type { useFinanceAccess } from "./FinanceAccess";

type Access = {
  member: Pick<MemberFeatureState, "features" | "featureToggles" | "sponsorPages" | "roles"> | null;
  workspace?: WorkspaceDirectory | null;
  finance: Pick<ReturnType<typeof useFinanceAccess>, "access" | "capabilities" | "profiles">;
  recruiter: boolean;
  budgetRole?: ReturnType<typeof import("../Finance/project-budget-local").localBudgetRole>;
};

/** Mirror the mounted controls. Never infer grants from a displayed position or role label. */
export function guideAccess({ member, workspace, finance, recruiter, budgetRole }: Access) {
  const pages = member?.sponsorPages;
  const isAdmin = !!member?.roles.some(role => role.key === "platform_administrator");
  const capabilities = finance.access === "allowed" ? finance.capabilities : null;
  const lead = workspace?.departments.some(d => departmentAccess(d, workspace.viewerId) === "lead");
  return {
    projects: !!workspace?.projectAccess,
    productionWork: hasModuleWork(workspace, "production"),
    businessWork: hasModuleWork(workspace, "business"),
    planning: !!workspace?.canManageProjects || !!lead,
    schedule: !!workspace?.projectAccess && workspace.canManageProjects,
    componentSchedule: canBrowseBom(workspace),
    vehicles: canManageVehicleCatalog(workspace),
    position: !!workspace?.canAdmin,
    calendar: !!member?.featureToggles.calendar,
    inbox: !!member?.featureToggles.inbox,
    feedback: !!member?.featureToggles.feedback,
    signature: isAdmin && !!member?.featureToggles.inbox,
    featureToggles: isAdmin,
    membership: !!member?.features.includes("member_access.manage"),
    purchases: isManagementMember(workspace),
    budgetAuthor: (!budgetRole || budgetRole === "project_lead") && !!workspace?.projectAccess && workspace.projects.some(p => p.leadIds?.includes(workspace.viewerId)),
    budgetLead: (!budgetRole || budgetRole === "department_lead") && !!lead,
    finance: finance.access === "allowed",
    balance: !!capabilities?.draftBudgetItems,
    income: !!capabilities?.purchaseRegister && !!capabilities.financing,
    head: !!capabilities && finance.profiles.includes("head_of_finance"),
    financeReviews: !!pages?.financeReviews,
    directory: !!pages?.pipeline && !!pages.directory,
    pipeline: !!pages?.pipeline,
    agreements: !!pages?.agreements,
    partnerRequests: !!pages?.requests,
    recruiting: recruiter && !!member?.features.includes("recruitment.manage"),
  };
}

export type GuideAccess = ReturnType<typeof guideAccess>;
