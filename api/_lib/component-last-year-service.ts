import { ComponentInputError } from "../../src/features/ProjectComponents/components.js";
import { parseLastYearChange, type LastYear } from "../../src/features/ProjectComponents/last-year.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";
import { projectError } from "./project-management-service.js";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const refusals: Record<string, [number, string]> = {
  last_year_forbidden: [403, "Only the owners and project leads can edit this."],
  last_year_closed: [409, "This season is closed."],
  last_year_conflict: [409, "Somebody else changed this. Check the latest version."],
};

/** Reads last year's approach to a component, after saving the notes when a body is given. */
export function createLastYearService(deps: { db: CvDatabase; authenticate(token: string): Promise<WorkspaceIdentity> }) {
  return async (token: string, componentId: unknown, body?: unknown): Promise<LastYear> => {
    try {
      const actor = await deps.authenticate(token);
      if (typeof componentId !== "string" || !UUID.test(componentId)) throw new MemberCvError(400, "Choose a valid component.");
      const scope = [actor.userId, actor.googleSub, actor.email, componentId];
      if (body !== undefined) await deps.db.query("select project_management.change_component_last_year($1::uuid,$2,$3,$4::uuid,$5::jsonb)", [...scope, JSON.stringify(parseLastYearChange(body))]);
      const lastYear = (await deps.db.query<{ last_year: LastYear | null }>(
        "select project_management.read_component_last_year($1::uuid,$2,$3,$4::uuid) as last_year", scope)).rows[0]?.last_year;
      if (!lastYear) throw new MemberCvError(403, "You do not have access to this component.");
      return lastYear;
    } catch (error) {
      if (error instanceof ComponentInputError) throw new MemberCvError(400, error.message);
      const message = error instanceof Error ? error.message : "";
      const code = Object.keys(refusals).find(key => message.includes(key));
      if (code) throw new MemberCvError(...refusals[code]);
      return projectError(error);
    }
  };
}
