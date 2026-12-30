import { BomError } from "../../src/features/Bom/model.js";
import { addItemsToBom, removeItemsFromBom } from "../../src/features/ProjectComponents/bom-transfer.js";
import {
  changesPlan, ComponentInputError, parseComponentChange, type ComponentChange, type MemberComponent, type ProjectComponents,
} from "../../src/features/ProjectComponents/components.js";
import type { ComponentFiles } from "../../src/features/ProjectComponents/files.js";
import type { LastYear } from "../../src/features/ProjectComponents/last-year.js";
import { nextStep } from "../../src/features/ProjectComponents/next-step.js";
import { canPlan, ScheduleError } from "../../src/features/Schedule/schedule.js";
import { withErrors } from "./bom-project-service.js";
import { lockBomWorkspace, readBomWorkspace, saveBomVersion, type BomDependencies } from "./bom-service.js";
import { projectBudgetError } from "./finance-project-budget-foundation.js";
import { MemberCvError } from "./member-cv-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";
import { findSchedule, withComponentSteps } from "./schedule-service.js";
import { projectError } from "./project-management-service.js";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const refusals: Record<string, [number, string]> = {
  component_forbidden: [403, "You cannot make this change to the component."],
  component_unavailable: [404, "This component or item was removed. Reload the components."],
  component_conflict: [409, "Someone else changed this component. Check the latest version and try again."],
  component_season_closed: [409, "This season is closed."],
  component_ready: [409, "The design is finished. Reopen it before changing it."],
  component_in_budget: [409, "This component is in the project budget. The project lead must remove it there first."],
  component_in_bom: [409, "This component is in the bill of materials. Remove it there first."],
  component_not_ready: [409, "Finish the design first."],
  component_concept_undecided: [409, "Choose a concept first."],
  component_concept_closed: [409, "A concept is already chosen. Reopen the choice first."],
  component_items_required: [400, "Add what the component needs before finishing the design."],
  component_prices_required: [400, "Add the missing prices before finishing the design."],
  component_exists: [409, "This component is already in the project."],
  component_subsystem: [400, "You cannot add this component. Reload the components."],
  component_limit: [400, "This list is full."],
  component_budget_missing: [409, "Create the project budget before adding components."],
  component_budget_closed: [409, "The budget is not open for editing."],
};

function fail(error: unknown): never {
  if (error instanceof ComponentInputError) throw new MemberCvError(400, error.message);
  if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
  if (error instanceof ScheduleError) throw new MemberCvError(error.status, error.message);
  const message = error instanceof Error ? error.message : "";
  const code = Object.keys(refusals).find(key => message.includes(key));
  if (code) throw new MemberCvError(...refusals[code]);
  if (/finance:PROJECT_|FINANCE\|invalid\|/.test(message)) {
    const refused = projectBudgetError(error);
    throw new MemberCvError(refused.status, refused.message);
  }
  return projectError(error);
}

const readComponents = async (db: CvDatabase, actor: WorkspaceIdentity, projectId: string) => (await db.query<{ components: ProjectComponents | null }>(
  "select project_management.read_project_components($1::uuid,$2,$3,$4::uuid) as components", [actor.userId, actor.googleSub, actor.email, projectId])).rows[0]?.components;

/** Reads the same records as the page of a component, so both name the same next step. */
async function withNextSteps(db: CvDatabase, actor: WorkspaceIdentity, own: Omit<MemberComponent, "next">[]): Promise<MemberComponent[]> {
  const [schedule, projects, records] = await Promise.all([
    findSchedule(db, actor),
    Promise.all([...new Set(own.map(item => item.projectId))].map(id => readComponents(db, actor, id))),
    db.query<{ id: string; lastYear: LastYear | null; files: ComponentFiles | null }>(`select id,project_management.read_component_last_year($1::uuid,$2,$3,id) as "lastYear",
      project_management.read_component_files($1::uuid,$2,$3,id) as files from unnest($4::uuid[]) id`, [actor.userId, actor.googleSub, actor.email, own.map(item => item.id)]),
  ]);
  return own.map(item => {
    const project = projects.find(entry => entry?.projectId === item.projectId);
    const component = project?.components.find(entry => entry.id === item.id), scheduled = schedule?.components.find(entry => entry.id === item.id);
    const { lastYear, files } = records.rows.find(entry => entry.id === item.id) ?? {};
    const next = schedule && project && component && scheduled && lastYear && files && canPlan(schedule, scheduled)
      ? nextStep({ component, scheduled, steps: schedule.steps, lastYear, files, hasBuild: project.builds.length > 0 }) : null;
    return { ...item, next };
  });
}

type BomComponentChange = Extract<ComponentChange, { action: "addToBom" | "removeFromBom" }>;
/** Moves the parts, their project links and the component in one transaction, under the same lock as every other change to them. */
async function changeBom(db: CvDatabase, actor: WorkspaceIdentity, projectId: string, change: BomComponentChange) {
  await lockBomWorkspace(db, actor);
  const scope = await readComponents(db, actor, projectId);
  if (!scope || scope.access === "view") throw new Error("component_forbidden");
  if (scope.closed) throw new Error("component_season_closed");
  const component = scope.components.find(item => item.id === change.componentId);
  if (!component) throw new Error("component_unavailable");
  if (component.revision !== change.expectedRevision) throw new Error("component_conflict");
  const before = await readBomWorkspace(db, actor);
  const { season } = before;
  if (change.action === "addToBom") {
    if (!component.readyAt) throw new Error("component_not_ready");
    const { bom, revisions, placements, items } = addItemsToBom(before, component, change.buildId, change.itemIds);
    await db.query(`insert into project_management.bom_revisions(season_code,id,kind,part_number,revision,name,source,drawing_url)
      select $1,r.id,r.kind,r."partNumber",r.revision,r.name,r.source,r."drawingUrl" from jsonb_to_recordset($2::jsonb)
        as r(id uuid,kind text,"partNumber" text,revision text,name text,source text,"drawingUrl" text)`, [season, JSON.stringify(revisions)]);
    await db.query(`insert into project_management.bom_placements(season_code,id,build_id,subsystem_id,revision_id,quantity,unit,owner_id)
      select $1,p.id,p."buildId",p."subsystemId",p."revisionId",p.quantity,p.unit,p."ownerId" from jsonb_to_recordset($2::jsonb)
        as p(id uuid,"buildId" uuid,"subsystemId" uuid,"revisionId" uuid,quantity integer,unit text,"ownerId" uuid)`, [season, JSON.stringify(placements)]);
    await db.query(`update project_management.project_component_items i set revision_id=c."revisionId",placement_id=c."placementId"
      from jsonb_to_recordset($1::jsonb) as c("itemId" uuid,"revisionId" uuid,"placementId" uuid) where i.id=c."itemId"`, [JSON.stringify(items)]);
    // Purchases are tied to a part through its project.
    await db.query("insert into project_management.bom_project_links(season_code,project_id,placement_id) select $1,$2,unnest($3::uuid[])",
      [season, projectId, placements.map(placement => placement.id)]);
    await saveBomVersion(db, bom);
  } else {
    const { bom, placementIds } = removeItemsFromBom(before, component);
    await db.query("delete from project_management.bom_project_links where season_code=$1 and project_id=$2 and placement_id=any($3::uuid[])", [season, projectId, placementIds]);
    await db.query("delete from project_management.bom_placements where season_code=$1 and id=any($2::uuid[])", [season, placementIds]);
    await saveBomVersion(db, bom);
  }
  await db.query(`insert into project_management.bom_project_versions(season_code,project_id,version) values($1,$2,1)
    on conflict(season_code,project_id) do update set version=bom_project_versions.version+1`, [season, projectId]);
  await db.query("update project_management.project_components set revision=revision+1 where id=$1", [component.id]);
}

export function createProjectComponentsService(deps: BomDependencies) {
  return {
    /** Reads a project's components, after applying one change when a body is given. */
    async project(token: string, projectId: unknown, body?: unknown): Promise<ProjectComponents> {
      try {
        const actor = await deps.authenticate(token);
        if (typeof projectId !== "string" || !UUID.test(projectId)) throw new MemberCvError(400, "Choose a valid project.");
        const scope = [actor.userId, actor.googleSub, actor.email, projectId];
        if (body !== undefined) {
          const change = parseComponentChange(body);
          if (change.action === "addToBom" || change.action === "removeFromBom") {
            await withErrors(() => deps.transaction(db => changeBom(db, actor, projectId, change)));
          } else if (changesPlan(change)) {
            await withErrors(() => deps.transaction(async db => {
              // The database checks access and the revision, and takes the lock that every change to the steps uses.
              await db.query("select pg_advisory_xact_lock(72704,12)");
              await withComponentSteps(db, actor, change.componentId, () =>
                db.query("select project_management.change_project_component($1::uuid,$2,$3,$4::uuid,$5::jsonb)", [...scope, JSON.stringify(change)]));
            }));
          } else {
            const routine = change.action === "addToBudget" ? "add_components_to_budget" : "change_project_component";
            await deps.db.query(`select project_management.${routine}($1::uuid,$2,$3,$4::uuid,$5::jsonb)`, [...scope, JSON.stringify(change)]);
          }
        }
        const components = await readComponents(deps.db, actor, projectId);
        if (!components) throw new MemberCvError(403, "You do not have access to these components.");
        return components;
      } catch (error) { return fail(error); }
    },
    /** Components the member owns this season. */
    async mine(token: string): Promise<MemberComponent[]> {
      try {
        const actor = await deps.authenticate(token);
        const own = (await deps.db.query<{ components: Omit<MemberComponent, "next">[] }>(
          "select project_management.read_member_components($1::uuid,$2,$3) as components", [actor.userId, actor.googleSub, actor.email])).rows[0].components;
        return own.length ? await withNextSteps(deps.db, actor, own) : [];
      } catch (error) { return fail(error); }
    },
  };
}
