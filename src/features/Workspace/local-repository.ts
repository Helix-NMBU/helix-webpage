import { readLocalTour } from "../MemberPlatform/get-started-storage";
import { isProjectMemberPreview } from "../MemberPlatform/local-member-profile-selection";
import { departmentAccess } from "../ProjectManagement/permissions";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import type { ModuleOverrides } from "../ProjectManagement/project-modules";
import { createLocalProjectRepository } from "../ProjectManagement/local-repository";
import { validateProject } from "../ProjectManagement/model";
import { WorkspaceRequestError } from "./repository";
import type {
  MemberChange,
  WorkspaceDirectory,
  WorkspaceMember,
  WorkspaceRepository,
} from "./types";
const KEY = "helix-member-local-directory-v1";
// Shares the existing project/membership fixture store. Never imported in production.
export function createLocalWorkspaceRepository(overrides?: Record<string, ModuleOverrides>): WorkspaceRepository {
  if (!isLocalMemberMode())
    throw new Error("Local workspace requires member-local mode on loopback.");
  const projects = createLocalProjectRepository(overrides);
  async function read(): Promise<WorkspaceDirectory> {
    const data = await projects.load();
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<
      string,
      Partial<WorkspaceMember>
    >;
    return {
      viewerId: data.viewerId,
      getStarted: readLocalTour(data.viewerId),
      season: data.season,
      spaceOrder: JSON.parse(localStorage.getItem(`helix-space-order:${data.viewerId}`) ?? "[]") as string[],
      taskLeadCategories: data.taskLeadCategories,
      canAdmin: !isProjectMemberPreview(isLocalMemberMode()),
      projectAccess: true,
      canManageProjects: data.canManage,
      members: data.members.map((m) => ({
        ...m,
        helixRole: null,
        role: m.id === data.viewerId ? "Admin" : "Member",
        joinedAt: null,
        lastSeenAt: null,
        revision: 1,
        ...saved[m.id],
        ...(m.id === data.viewerId && isProjectMemberPreview(isLocalMemberMode()) ? { role: "Member" } : {}),
      })),
      departments: data.departments,
      projects: data.projects.map((p) => {
        const tasks = data.tasks.filter(
          (t) =>
            t.projectId === p.id &&
            t.kind === "task" &&
            t.status !== "cancelled",
        );
        return {
          ...p,
          total: tasks.length,
          done: tasks.filter((t) => t.status === "done").length,
          milestones: data.tasks
            .filter(
              (t) =>
                t.projectId === p.id &&
                t.kind === "milestone" &&
                !["done", "cancelled"].includes(t.status),
            )
            .map(({ id, title, deadline, priority }) => ({
              id,
              title,
              deadline,
              priority,
            })),
        };
      }),
    };
  }
  async function saveMember(change: MemberChange) {
    const data = await read();
    if (!data.canAdmin)
      throw new WorkspaceRequestError(
        "Only platform admins can edit members.",
        403,
      );
    const member = data.members.find((m) => m.id === change.id);
    if (
      !member ||
      member.revision !== change.expectedRevision ||
      data.departments.some(
        (d) =>
          change.departments.find((c) => c.id === d.id)?.revision !==
          d.revision,
      )
    )
      throw new WorkspaceRequestError(
        "This record changed. Reload before saving.",
        409,
      );
    if (
      !change.name.trim() ||
      change.name.length > 160 ||
      (change.helixRole?.length ?? 0) > 150 ||
      change.departments.length !== 7
    )
      throw new Error("Check the member details.");
    if (change.departments.some(c => c.lead && !c.member)) throw new Error("A Lead must be a member.");
    // Validate all changes before writing the fixture snapshot.
    const raw = await projects.load();
    raw.members = raw.members.map((m) =>
      m.id === member.id ? { ...m, name: change.name.trim() } : m,
    );
    raw.departments = raw.departments.map((d) => {
      const c = change.departments.find((c) => c.id === d.id)!;
      const memberIds = c.member
        ? [...new Set([...d.memberIds, member.id])]
        : d.memberIds.filter((id) => id !== member.id);
      const leadIds = (d.leadIds ?? (d.leadId ? [d.leadId] : [])).filter(id => id !== member.id);
      if (c.lead) leadIds.push(member.id);
      const leadId = leadIds[0] ?? null;
      const level = c.access !== undefined ? c.access : c.lead ? "lead" : c.member ? departmentAccess(d, member.id) ?? "member" : null;
      const viewerIds = [...(d.viewerIds ?? []).filter(id => id !== member.id), ...(level === "viewer" ? [member.id] : [])];
      return {
        ...d,
        viewerIds,
        memberIds,
        leadId,
        leadIds,
        revision:
          d.revision +
          (departmentAccess(d, member.id) !== level
            ? 1
            : 0),
      };
    });
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    saved[member.id] = {
      name: change.name.trim(),
      helixRole: change.helixRole?.trim() || null,
      revision: member.revision + 1,
    };
    projects.saveFixtureChanges({ members: raw.members, departments: raw.departments });
    localStorage.setItem(KEY, JSON.stringify(saved));
    return read();
  }
  return {
    load: read,
    saveMember,
    async saveSpaceOrder(order) {
      const data = await projects.load();
      localStorage.setItem(`helix-space-order:${data.viewerId}`, JSON.stringify(order));
      return read();
    },
    async saveProject(change) {
      validateProject(change.project);
      await projects.mutate(change);
      return read();
    },
  };
}
