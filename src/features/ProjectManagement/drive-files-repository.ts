import { memberSessionToken } from "../MemberCV/session";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import type { DriveFiles, DriveFilesRepository, DriveFileTarget } from "./drive-files";
import { ProjectRequestError } from "./repository";

const owner = { current: null as string | null };
async function call(target: DriveFileTarget, body?: unknown): Promise<DriveFiles> {
  const token = await memberSessionToken(owner);
  const response = await fetch(`/api/projects?${new URLSearchParams({ view: "drive-files", ...target })}`, {
    method: body ? "POST" : "GET", cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ProjectRequestError(typeof data.error === "string" ? data.error : "Please try again.", response.status);
  return data as DriveFiles;
}
const remote: DriveFilesRepository = { load: target => call(target), change: call };
const repository = async () => isLocalMemberMode() ? (await import("./local-drive-files")).localDriveFiles : remote;

export const driveFiles: DriveFilesRepository = {
  load: async target => (await repository()).load(target),
  change: async (target, action) => (await repository()).change(target, action),
};
