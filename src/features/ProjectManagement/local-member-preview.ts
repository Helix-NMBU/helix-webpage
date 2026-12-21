import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { isProjectMemberPreview } from "../MemberPlatform/local-member-profile-selection";
import type { ProjectWorkspace } from "./types";

/** A reversible local projection. Never persist these synthetic lead assignments. */
export function projectMemberWorkspace(workspace: ProjectWorkspace): ProjectWorkspace {
  if (!isProjectMemberPreview(isLocalMemberMode())) return workspace;
  const viewer = workspace.viewerId;
  const other = workspace.members.find(member => member.id !== viewer)?.id;
  const leads = (ids: string[]) => {
    const remaining = ids.filter(id => id !== viewer);
    return ids.includes(viewer) && !remaining.length && other ? [other] : remaining;
  };
  return {
    ...workspace, canManage: false, taskLeadCategories: [],
    projects: workspace.projects.map(project => ({ ...project, leadIds: leads(project.leadIds ?? []) })),
    departments: workspace.departments.map(department => {
      const leadIds = leads(department.leadIds ?? (department.leadId ? [department.leadId] : []));
      // Full test data adds the tester to Management. The restricted profile
      // must not inherit its purchase or vehicle permissions after a switch.
      if (department.name === "Management") {
        return {
          ...department, leadIds, leadId: leadIds[0] ?? null,
          memberIds: department.memberIds.filter(id => id !== viewer),
          viewerIds: department.viewerIds?.filter(id => id !== viewer),
        };
      }
      return { ...department, leadIds, leadId: leadIds[0] ?? null };
    }),
  };
}
