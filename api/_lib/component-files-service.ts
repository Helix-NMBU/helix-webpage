import { FilesInputError, parseFilesChange, type ComponentFiles } from "../../src/features/ProjectComponents/files.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";
import { projectError } from "./project-management-service.js";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const refusals: Record<string, [number, string]> = {
  component_files_forbidden: [403, "You cannot change the files of this subsystem."],
  component_files_season_closed: [409, "This season is closed."],
  component_files_unavailable: [404, "This file or concept was removed. Reload the page."],
  component_files_concept_closed: [409, "A concept is already chosen. Reopen the choice first."],
  component_files_present: [409, "Someone added a file here. Remove it first."],
  component_files_limit: [400, "This list is full."],
  // The database's own name for a repeated link.
  component_files_link: [409, "This file is already attached."],
};

/** Reads the files of a component, after applying one change when a body is given. */
export function createComponentFilesService(deps: { db: CvDatabase; authenticate(token: string): Promise<WorkspaceIdentity> }) {
  return async (token: string, componentId: unknown, body?: unknown): Promise<ComponentFiles> => {
    try {
      const actor = await deps.authenticate(token);
      if (typeof componentId !== "string" || !UUID.test(componentId)) throw new MemberCvError(400, "Choose a valid component.");
      const scope = [actor.userId, actor.googleSub, actor.email, componentId];
      if (body !== undefined) await deps.db.query("select project_management.change_component_files($1::uuid,$2,$3,$4::uuid,$5::jsonb)", [...scope, JSON.stringify(parseFilesChange(body))]);
      const files = (await deps.db.query<{ files: ComponentFiles | null }>(
        "select project_management.read_component_files($1::uuid,$2,$3,$4::uuid) as files", scope)).rows[0]?.files;
      if (!files) throw new MemberCvError(403, "You do not have access to these files.");
      return files;
    } catch (error) {
      if (error instanceof FilesInputError) throw new MemberCvError(400, error.message);
      const message = error instanceof Error ? error.message : "";
      const code = Object.keys(refusals).find(key => message.includes(key));
      if (code) throw new MemberCvError(...refusals[code]);
      return projectError(error);
    }
  };
}
