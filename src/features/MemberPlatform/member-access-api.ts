import { isLocalPlatformTester } from "./local-platform-profile";
import { isProjectMemberPreview } from "./local-member-profile-selection";
import { localFinanceProfileSelection } from "./local-finance-profile";
import { memberSessionToken } from "../MemberCV/session";
import { memberFetch } from "./performance";
import type { MemberRequest } from "./performance-contract";
import { resolveFeatureToggles, type FeatureToggleKey } from "./feature-toggles";
import { isLocalMemberMode, localMemberAccount, localMemberSignedIn } from "./local-mode";
import { WORKSPACE_SPACES, type WorkspaceAccessChange, type WorkspaceSpace } from "../Workspace/access";
import type { PlatformRole, PlatformRoleKey } from "./MemberFeatureAccess";
import type { WorkspaceSeason } from "./workspace-seasons";

export type AccessDepartment = { id: string; name: string };
export type AccessMember = { id: string; email: string; name: string; departmentId: string | null; roleKeys: PlatformRoleKey[]; spaceKeys: WorkspaceSpace[] };
export type AccessDirectory = { departments: AccessDepartment[]; roles: PlatformRole[]; members: AccessMember[] };

const roleOptions: PlatformRole[] = [
  { key: "project_manager", label: "Project Manager" },
  { key: "department_lead", label: "Department Lead" },
  { key: "team_member", label: "Team Member" },
  { key: "platform_administrator", label: "Platform administrator" },
  { key: "financials", label: "Finance" },
];
const departmentOptions: AccessDepartment[] = [
  { id: "finance", name: "Finance" },
  { id: "mechanical-production", name: "Mechanical & Production" },
  { id: "electrical", name: "Electrical" },
  { id: "software-autonomous", name: "Software & Autonomous" },
  { id: "business-marketing", name: "Business & Marketing" },
  { id: "logistics", name: "Logistics" },
];
const LOCAL_SPACE_ACCESS_KEY = "helix-member-local-space-access-v1";
export const MEMBER_ACCESS_CHANGED = "helix-member-access-changed";

export async function memberFeatureRequest(path: string, owner: { current: string | null }, init: RequestInit = {}, endpoint?: MemberRequest["endpoint"]) {
  const token = await memberSessionToken(owner);
  init.signal?.throwIfAborted();
  const options: RequestInit = {
    ...init, cache: "no-store", credentials: "include",
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  };
  const response = endpoint ? await memberFetch(endpoint, path, options) : await fetch(path, options);
  // An administrator may have disabled this feature while the tab was open.
  if (response.status === 403) window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED));
  return response;
}

const LOCAL_TOGGLES_KEY = "helix-member-local-feature-toggles-v1";

export function localFeatureToggles() {
  if (!isLocalMemberMode() || !localMemberSignedIn()) return resolveFeatureToggles({});
  try { return resolveFeatureToggles(JSON.parse(localStorage.getItem(LOCAL_TOGGLES_KEY) ?? "{}")); }
  catch { return resolveFeatureToggles({}); }
}

export async function saveFeatureToggle(owner: { current: string | null }, key: FeatureToggleKey, enabled: boolean) {
  if (isLocalMemberMode() && localMemberSignedIn()) {
    if (isProjectMemberPreview(true)) throw new Error("Platform administrator access is required.");
    localStorage.setItem(LOCAL_TOGGLES_KEY, JSON.stringify({ ...localFeatureToggles(), [key]: enabled }));
    return;
  }
  const response = await memberFeatureRequest("/api/member-access", owner, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "set_feature_toggle", key, enabled }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.saved !== true) throw new Error("Could not save the feature toggle.");
}

/** The seasons Helix knows, the latest first. Only platform administrators can read them. */
export async function loadWorkspaceSeasons(owner: { current: string | null }): Promise<WorkspaceSeason[]> {
  if (isLocalMemberMode() && localMemberSignedIn()) {
    const { createLocalWorkspaceRepository } = await import("../Workspace/local-repository");
    const code = (await createLocalWorkspaceRepository().load()).season ?? "S27";
    const year = 2000 + Number(code.slice(1));
    return [{ code, startsOn: `${year - 1}-08-01`, endsOn: `${year}-07-31`, state: "current" }];
  }
  const response = await memberFeatureRequest("/api/member-access?action=seasons", owner);
  const body = await response.json().catch(() => null) as { seasons?: WorkspaceSeason[]; error?: string } | null;
  if (!response.ok || !Array.isArray(body?.seasons)) throw new Error(body?.error ?? "Try again.");
  return body.seasons;
}

function savedLocalSpaces(): Record<string, WorkspaceSpace[]> {
  if (!isLocalMemberMode() || !localMemberSignedIn()) return {};
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LOCAL_SPACE_ACCESS_KEY) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const spaces = Object.fromEntries(Object.entries(value).filter((entry): entry is [string, WorkspaceSpace[]] => Array.isArray(entry[1]) && entry[1].every((key: unknown) => WORKSPACE_SPACES.some(space => space.key === key))));
    const viewerId = "00000000-0000-4000-8000-000000000001";
    if (!localStorage.getItem("helix-member-local-partner-spaces-v1")) {
      if (spaces[viewerId]) spaces[viewerId] = [...new Set<WorkspaceSpace>([...spaces[viewerId], "pipeline", "partner-agreements"])];
      localStorage.setItem(LOCAL_SPACE_ACCESS_KEY, JSON.stringify(spaces));
      localStorage.setItem("helix-member-local-partner-spaces-v1", "1");
    }
    return spaces;
  } catch { return {}; }
}
let localDirectory: AccessDirectory | null = null;
async function localAccessDirectory(): Promise<AccessDirectory> {
  const { createLocalWorkspaceRepository } = await import("../Workspace/local-repository");
  const workspace = await createLocalWorkspaceRepository().load();
  const previous = localDirectory;
  const savedSpaces = savedLocalSpaces();
  localDirectory = {
    departments: departmentOptions,
    roles: roleOptions,
    members: workspace.members.map(member => ({
      id: member.id, name: member.name,
      email: member.id === workspace.viewerId ? localMemberAccount.email : `${member.id}@example.invalid`,
      departmentId: previous?.members.find(item => item.id === member.id)?.departmentId ?? "mechanical-production",
      spaceKeys: savedSpaces[member.id] ?? previous?.members.find(item => item.id === member.id)?.spaceKeys ?? (member.id === workspace.viewerId ? ["season-overview", "recruiting", "pipeline", "partner-agreements"] : []),
      roleKeys: previous?.members.find(item => item.id === member.id)?.roleKeys ?? (member.id === workspace.viewerId ? ["team_member", "platform_administrator"] : ["team_member"]),
    })),
  };
  return structuredClone({ ...localDirectory, members: localDirectory.members.map(member =>
    isLocalPlatformTester() && member.id === workspace.viewerId
      ? {...member, spaceKeys: WORKSPACE_SPACES.map(space => space.key), roleKeys: roleOptions.map(role => role.key)}
      : member),
  });
}

export function localMemberHasSeasonOverview(): boolean {
  if (isLocalPlatformTester()) return true;
  if (!localDirectory) return true; // Matches the default local workspace access.
  return localDirectory.members.some(member => member.email === localMemberAccount.email && member.spaceKeys.includes("season-overview"));
}

export function localMemberHasFinancials(): boolean {
  if (isProjectMemberPreview(isLocalMemberMode())) return false;
  const selected = localFinanceProfileSelection();
  if (!isLocalMemberMode() || !localMemberSignedIn()) return false;
  if (selected !== undefined) return selected !== null;
  if (localDirectory) return localDirectory.members.some(member => member.email === localMemberAccount.email && (member.spaceKeys.includes("financials") || member.roleKeys.includes("financials")));
  return savedLocalSpaces()["00000000-0000-4000-8000-000000000001"]?.includes("financials") ?? false;
}

export function localMemberHasPartnerSpace(space: "pipeline" | "partner-agreements"): boolean {
  if (isProjectMemberPreview(isLocalMemberMode())) return false;
  if (!isLocalMemberMode() || !localMemberSignedIn()) return false;
  if (isLocalPlatformTester()) return true;
  const id = "00000000-0000-4000-8000-000000000001";
  const selected = savedLocalSpaces()[id];
  return selected ? selected.includes(space) : true;
}

async function getToken(owner: { current: string | null }) {
  return memberSessionToken(owner);
}

export async function getAccessDirectory(owner: { current: string | null }): Promise<AccessDirectory> {
  if (isLocalMemberMode() && localMemberSignedIn()) return localAccessDirectory();
  const token = await getToken(owner);
  const response = await fetch("/api/member-access?action=members", {
    cache: "no-store", credentials: "include", headers: { Authorization: `Bearer ${token}` },
  });
  const body = await response.json().catch(() => null) as (AccessDirectory & { error?: string }) | null;
  if (!response.ok) throw new Error(body?.error || "Could not load member access.");
  if (!body || !Array.isArray(body.members) || !Array.isArray(body.roles) || !Array.isArray(body.departments)) throw new Error("The member access response was incomplete.");
  return body;
}

export async function saveAccessAssignment(owner: { current: string | null }, input: { memberId: string; departmentId: string; roleKeys: PlatformRoleKey[] }): Promise<void> {
  if (isLocalMemberMode() && localMemberSignedIn()) {
    const directory = await localAccessDirectory();
    localDirectory = {
      ...directory,
      members: directory.members.map((member) => member.id === input.memberId
        ? { ...member, departmentId: input.departmentId, roleKeys: input.roleKeys }
        : member),
    };
    window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED));
    return;
  }
  const token = await getToken(owner);
  const response = await fetch("/api/member-access", {
    method: "POST", cache: "no-store", credentials: "include",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "save", memberId: input.memberId, departmentId: input.departmentId, roleKeys: input.roleKeys }),
  });
  const body = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) throw new Error(body?.error || "Could not save member access.");
  window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED));
}

export async function saveWorkspaceAccess(owner: { current: string | null }, input: WorkspaceAccessChange): Promise<void> {
  if (isLocalMemberMode() && localMemberSignedIn()) {
    const { createLocalWorkspaceRepository } = await import("../Workspace/local-repository");
    const repository = createLocalWorkspaceRepository();
    const workspace = await repository.load();
    const member = workspace.members.find(item => item.id === input.memberId);
    if (!member) throw new Error("This member is no longer available.");
    const directory = await localAccessDirectory();
    await repository.saveMember({ action: "save_member", id: member.id, expectedRevision: input.expectedRevision, name: member.name, helixRole: member.helixRole, departments: input.departments });
    localDirectory = { ...directory, members: directory.members.map(item => item.id === input.memberId ? { ...item, spaceKeys: input.spaceKeys } : item) };
    try { localStorage.setItem(LOCAL_SPACE_ACCESS_KEY, JSON.stringify({ ...savedLocalSpaces(), [input.memberId]: input.spaceKeys })); } catch { /* Keep the grant in memory when storage is unavailable. */ }
    window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED));
    return;
  }
  const token = await getToken(owner);
  const response = await fetch("/api/member-access", {
    method: "POST", cache: "no-store", credentials: "include",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "save_workspace_access", ...input, partnerSpacesConfigured: true }),
  });
  const body = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) throw new Error(body?.error || "Could not save member access.");
  window.dispatchEvent(new Event(MEMBER_ACCESS_CHANGED));
}
