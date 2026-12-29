import {
  driveFileTitle, driveFolderLink, driveLink, type DriveFileAction, type DriveFiles,
} from "../../src/features/ProjectManagement/drive-files.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";
import { MemberCvError } from "./member-cv-error.js";
import { projectError } from "./project-management-service.js";

const uuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

function parseChange(body: unknown): DriveFileAction {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  try {
    if (input.action === "attachFile" && typeof input.title === "string" && typeof input.url === "string")
      return { action: "attachFile", title: driveFileTitle(input.title), url: driveLink(input.url).url };
    if (input.action === "removeFile" && uuid(input.fileId)) return { action: "removeFile", fileId: input.fileId };
    if (input.action === "setFolder" && (input.url === null || typeof input.url === "string") &&
        (input.expectedUrl === null || typeof input.expectedUrl === "string"))
      return { action: "setFolder", url: input.url === null ? null : driveFolderLink(input.url), expectedUrl: input.expectedUrl };
  } catch (error) {
    throw new MemberCvError(400, error instanceof Error ? error.message : "Check the file details.");
  }
  throw new MemberCvError(400, "Check the file details.");
}

/** Reads the Drive links on a project or task, after applying one change when a body is given. */
export function createDriveFilesService(deps: { db: CvDatabase; authenticate(token: string): Promise<WorkspaceIdentity> }) {
  return async (token: string, target: { projectId?: unknown; taskId?: unknown }, body?: unknown): Promise<DriveFiles> => {
    try {
      const actor = await deps.authenticate(token);
      const { projectId, taskId } = target;
      if ((projectId === undefined) === (taskId === undefined) || !uuid(projectId ?? taskId))
        throw new MemberCvError(400, "Choose a valid project or task.");
      const scope = [actor.userId, actor.googleSub, actor.email, projectId ?? null, taskId ?? null];
      if (body !== undefined)
        await deps.db.query("select project_management.change_drive_files($1::uuid,$2,$3,$4::uuid,$5::uuid,$6::jsonb)",
          [...scope, JSON.stringify(parseChange(body))]);
      const result = (await deps.db.query<{ files: DriveFiles | null }>(
        "select project_management.read_drive_files($1::uuid,$2,$3,$4::uuid,$5::uuid) as files", scope)).rows[0]?.files;
      if (!result) throw new MemberCvError(403, "You do not have access to these files.");
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("drive_files_forbidden")) throw new MemberCvError(403, "You do not have access to these files.");
      if (message.includes("drive_file_unavailable")) throw new MemberCvError(404, "This file was already removed.");
      if (message.includes("drive_folder_conflict")) throw new MemberCvError(409, "Someone else changed the Drive folder. Check it before saving again.");
      if (message.includes("drive_files_project_link") || message.includes("drive_files_task_link"))
        throw new MemberCvError(409, "This file is already attached.");
      return projectError(error);
    }
  };
}
