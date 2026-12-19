import type { MemberChange } from "./types.js";

export const WORKSPACE_SPACES = [
  { key: "season-overview", label: "Season Overview" },
  { key: "recruiting", label: "Recruiting" },
  { key: "financials", label: "Finance" },
  { key: "pipeline", label: "Pipeline" },
  { key: "partner-agreements", label: "Partner agreements" },
] as const;
export type WorkspaceSpace = typeof WORKSPACE_SPACES[number]["key"];
export type SponsorPageAccess = { pipeline: boolean; directory: boolean; agreements: boolean; financeReviews: boolean };

export interface WorkspaceAccessChange {
  memberId: string;
  expectedRevision: number;
  departments: MemberChange["departments"];
  spaceKeys: WorkspaceSpace[];
  partnerSpacesConfigured?: boolean;
}
