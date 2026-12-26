import type { MemberChange, WorkspaceDirectory, WorkspaceProject } from "./types.js";

export const WORKSPACE_SPACES = [
  { key: "season-overview", label: "Season Overview" },
  { key: "recruiting", label: "Recruiting" },
  { key: "financials", label: "Finance" },
  { key: "pipeline", label: "Pipeline" },
  { key: "partner-agreements", label: "Agreements" },
] as const;
export type WorkspaceSpace = typeof WORKSPACE_SPACES[number]["key"];
export type SponsorPageAccess = { pipeline: boolean; directory: boolean; agreements: boolean; financeReviews: boolean; requests: boolean };

export interface WorkspaceAccessChange {
  memberId: string;
  expectedRevision: number;
  departments: MemberChange["departments"];
  spaceKeys: WorkspaceSpace[];
  partnerSpacesConfigured?: boolean;
}

export function canEditProject(project: WorkspaceProject, directory: WorkspaceDirectory) {
  return directory.canAdmin || directory.canManageProjects || directory.departments.some(department =>
    project.departments.includes(department.name) &&
    (department.leadIds ?? (department.leadId ? [department.leadId] : [])).includes(directory.viewerId));
}
