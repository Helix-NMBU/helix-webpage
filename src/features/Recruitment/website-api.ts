import { readLocalRecruitment, writeLocalRecruitment, localRecruitmentFile } from "./local-fixture";
import type { RecruitmentPosition } from "./positions";
import type { ApplicationStage } from "./stages";
import { memberSessionToken } from "../MemberCV/session";
import { isLocalMemberMode, localMemberAccount, localMemberSignedIn } from "../MemberPlatform/local-mode";
import { memberFetch } from "../MemberPlatform/performance";
import { memberContact, type PositionContactMember } from "./position-contact";
import { departmentMemberIds } from "../ProjectManagement/permissions";

export type WebsitePosition = RecruitmentPosition;
export type WebsitePositionInput = Omit<WebsitePosition, "id">;
export type ApplicationRow = {
  id: string; created_at: string; season: string; full_name: string; email: string; phone: string;
  study_program: string; study_program_other: string | null; year_of_study: number; motivation: string;
  position_id: string; position_title: string; interested_departments: string[];
  cv_path: string; photo_path: string | null; consent: boolean;
  stage: ApplicationStage; rejected_at: string | null;
};
export type RejectionResult = { application: ApplicationRow; emailStatus: "sent" | "skipped" };
export class RecruitmentRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
export function createRecruitmentApi(owner: { current: string | null }) {
  const local = () => isLocalMemberMode() && localMemberSignedIn();
  async function request<T>(query: string, body?: object): Promise<T> {
    // Read a fresh member JWT for every server-authorized operation.
    const token = await memberSessionToken(owner);
    const response = await memberFetch("recruitment", `/api/website${query}`, {
      method: body ? "POST" : "GET", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new RecruitmentRequestError(result.error || "Could not complete the request. Please try again.", response.status);
    return result as T;
  }
  async function removeLocal(id: string): Promise<{emailStatus: "skipped"; cleanupPending: boolean}> {
    const state = readLocalRecruitment();
    if (!state.applications.some(item => item.id === id)) throw new RecruitmentRequestError("Application not found.", 404);
    state.applications = state.applications.filter(item => item.id !== id);
    writeLocalRecruitment(state);
    return {emailStatus: "skipped", cleanupPending: false};
  }
  async function stageLocal(id: string, stage: ApplicationStage, expected: ApplicationStage): Promise<ApplicationRow> {
    const state = readLocalRecruitment();
    const saved = state.applications.find(item => item.id === id);
    if (!saved) throw new RecruitmentRequestError("Application not found.", 404);
    if (saved.stage !== expected && saved.stage !== stage) {
      throw new RecruitmentRequestError("Someone else has already moved this application. Reload to see its current stage.", 409);
    }
    const updated = { ...saved, stage, rejected_at: stage === "rejected" ? saved.rejected_at ?? new Date().toISOString() : null };
    writeLocalRecruitment({ ...state, applications: state.applications.map(item => item.id === id ? updated : item) });
    return updated;
  }
  async function contactMembers(): Promise<PositionContactMember[]> {
    if (import.meta.env.DEV && local()) {
      const { createLocalWorkspaceRepository } = await import("../Workspace/local-repository");
      const directory = await createLocalWorkspaceRepository().load();
      const department = directory.departments.find(department => department.name === "Management");
      const ids = department ? departmentMemberIds(department) : [];
      return directory.members.filter(member => ids.includes(member.id)).map(member => ({
        id: member.id, name: member.name, email: member.id === directory.viewerId ? localMemberAccount.email : `${member.name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.invalid`,
        ...(member.avatarUrl ? { avatarUrl: member.avatarUrl } : {}),
      }));
    }
    return (await request<{ members: PositionContactMember[] }>("?action=contact-members")).members;
  }
  return {
    contactMembers,
    session: () => {
      if (isLocalMemberMode() && localMemberSignedIn()) return Promise.resolve({ email: localMemberAccount.email, name: localMemberAccount.name });
      return request<{ email: string; name: string }>("?action=session");
    },
    async list() {
      if (local()) return structuredClone(readLocalRecruitment().applications);
      const applications: ApplicationRow[] = [];
      let offset: number | null = 0;
      while (offset !== null) {
        const page: { applications: ApplicationRow[]; nextOffset: number | null } = await request(`?action=applications&offset=${offset}`);
        applications.push(...page.applications);
        offset = page.nextOffset;
      }
      return applications;
    },
    async positions() {
      if (local()) return structuredClone(readLocalRecruitment().positions);
      return (await request<{ positions: RecruitmentPosition[] }>("?action=manage-positions")).positions;
    },
    async savePosition(position: Omit<RecruitmentPosition, "id"> & { id?: string }) {
      if (local()) {
        const member = (await contactMembers()).find(member => member.id === position.contactMemberId);
        if (!member) throw new RecruitmentRequestError("Choose a Management member as the contact.", 400);
        const saved = { ...position, id: position.id ?? crypto.randomUUID(), applyUrl: "", contact: memberContact(member) };
        const state = readLocalRecruitment();
        state.positions = [...state.positions.filter(row => row.id !== saved.id), saved];
        writeLocalRecruitment(state);
        return saved;
      }
      return (await request<{ position: RecruitmentPosition }>("", { action: "save-position", position })).position;
    },
    async deletePosition(id: string) {
      if (local()) { const state = readLocalRecruitment(); state.positions = state.positions.filter(row => row.id !== id); writeLocalRecruitment(state); return; }
      await request("", { action: "delete-position", position_id: id });
    },
    async setPositionVisibility(id: string, visible: boolean) {
      if (local()) {
        const state = readLocalRecruitment();
        const saved = state.positions.find(position => position.id === id);
        if (!saved) throw new RecruitmentRequestError("Position not found.", 404);
        const updated = { ...saved, visible };
        state.positions = state.positions.map(position => position.id === id ? updated : position);
        writeLocalRecruitment(state);
        return updated;
      }
      return (await request<{ position: RecruitmentPosition }>("", { action: "set-position-visibility", id, visible })).position;
    },
    managedPositions: async () => (await request<{ positions: RecruitmentPosition[] }>("?action=managed-positions")).positions,
    createPosition: (position: WebsitePositionInput) => request<{ position: WebsitePosition }>("", { action: "create-position", position }),
    updatePosition: (position: WebsitePosition) => request<{ position: WebsitePosition }>("", { action: "update-position", id: position.id, position }),
    file: (id: string, kind: "cv" | "photo") => local() ? localRecruitmentFile(id, kind) : request<{ url: string; expiresIn: number }>(`?action=file&id=${encodeURIComponent(id)}&kind=${kind}`),
    async setStage(id: string, stage: ApplicationStage, expected: ApplicationStage) {
      if (local()) return stageLocal(id, stage, expected);
      return (await request<{ application: ApplicationRow }>("", { action: "set-stage", application_id: id, stage, expected_stage: expected })).application;
    },
    async reject(id: string, expected: ApplicationStage): Promise<RejectionResult> {
      if (local()) return { application: await stageLocal(id, "rejected", expected), emailStatus: "skipped" };
      return request<RejectionResult>("", { action: "reject", application_id: id, expected_stage: expected });
    },
    remove: (id: string) => local() ? removeLocal(id) : request<{ emailStatus: "skipped"; cleanupPending: boolean }>("", { action: "delete", application_id: id }),
  };
}

export async function cvBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("Could not read your CV. Select the file again."));
    reader.readAsDataURL(file);
  });
}
