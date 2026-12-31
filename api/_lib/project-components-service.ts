import { BomError } from "../../src/features/Bom/model.js";
import { addItemsToBom, movingParts, removeItemsFromBom } from "../../src/features/ProjectComponents/bom-transfer.js";
import {
  changesPlan, ComponentInputError, itemsToPlace, parseComponentChange, type MemberComponent, type ProjectComponents,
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
  component_forbidden: [403, "You cannot make this change to the subsystem."],
  component_unavailable: [404, "This subsystem or item was removed. Reload the subsystems."],
  component_conflict: [409, "Someone else changed this subsystem. Check the latest version and try again."],
  component_season_closed: [409, "This season is closed."],
  component_ready: [409, "The design is finished. Reopen it before changing it."],
  component_in_budget: [409, "This subsystem is in the project budget. The project lead must remove it there first."],
  component_in_bom: [409, "Reopen the design before deleting this."],
  component_car_missing: [409, "This season has no car yet. Try again."],
  component_not_ready: [409, "Finish the design first."],
  component_concept_undecided: [409, "Choose a concept first."],
  component_concept_closed: [409, "A concept is already chosen. Reopen the choice first."],
  component_items_required: [400, "Add what the subsystem needs before finishing the design."],
  component_prices_required: [400, "Add the missing prices before finishing the design."],
  component_exists: [409, "This subsystem is already in the project."],
  component_subsystem: [400, "You cannot add this subsystem. Reload the subsystems."],
  component_limit: [400, "This list is full."],
  component_budget_missing: [409, "Create the project budget before adding subsystems."],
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
      ? nextStep({ component, scheduled, steps: schedule.steps, lastYear, files }) : null;
    return { ...item, next };
  });
}

async function findComponent(db: CvDatabase, actor: WorkspaceIdentity, projectId: string, componentId: string) {
  const component = (await readComponents(db, actor, projectId))?.components.find(item => item.id === componentId);
  if (!component) throw new Error("component_unavailable");
  return component;
}
async function raiseProjectLinks(db: CvDatabase, season: string, projectId: string) {
  await db.query(`insert into project_management.bom_project_versions(season_code,project_id,version) values($1,$2,1)
    on conflict(season_code,project_id) do update set version=bom_project_versions.version+1`, [season, projectId]);
}
/** The parts of a finished design join the car. Runs after the change that decides who may do it, under the same lock. */
async function placeParts(db: CvDatabase, actor: WorkspaceIdentity, projectId: string, componentId: string) {
  const component = await findComponent(db, actor, projectId, componentId);
  const itemIds = itemsToPlace(component).map(item => item.id);
  if (!itemIds.length) return;
  const before = await readBomWorkspace(db, actor);
  const { season, builds: [car] } = before;
  if (!car) throw new Error("component_car_missing");
  const { bom, revisions, placements, items } = addItemsToBom(movingParts(before, component.subsystemId), component, car.id, itemIds);
  await db.query(`insert into project_management.bom_revisions(season_code,id,kind,part_number,revision,name,source,drawing_url)
    select $1,r.id,r.kind,r."partNumber",r.revision,r.name,r.source,r."drawingUrl" from jsonb_to_recordset($2::jsonb)
      as r(id uuid,kind text,"partNumber" text,revision text,name text,source text,"drawingUrl" text)`, [season, JSON.stringify(revisions)]);
  await db.query(`insert into project_management.bom_placements(season_code,id,build_id,subsystem_id,revision_id,quantity,unit,owner_id)
    select $1,p.id,p."buildId",p."subsystemId",p."revisionId",p.quantity,p.unit,p."ownerId" from jsonb_to_recordset($2::jsonb)
      as p(id uuid,"buildId" uuid,"subsystemId" uuid,"revisionId" uuid,quantity integer,unit text,"ownerId" uuid)`, [season, JSON.stringify(placements)]);
  await db.query(`update project_management.project_component_items i set revision_id=c."revisionId",placement_id=c."placementId"
    from jsonb_to_recordset($1::jsonb) as c("itemId" uuid,"revisionId" uuid,"placementId" uuid) where i.id=c."itemId"`, [JSON.stringify(items)]);
  // The order status is kept while a design is open again.
  await db.query("select project_management.follow_item_supply($1::uuid[])", [itemIds]);
  // Purchases are tied to a part through its project.
  await db.query("insert into project_management.bom_project_links(season_code,project_id,placement_id) select $1,$2,unnest($3::uuid[])",
    [season, projectId, placements.map(placement => placement.id)]);
  await saveBomVersion(db, bom);
  await raiseProjectLinks(db, season, projectId);
}
/** The parts leave the car while the design is changed, and keep their numbers. The change that follows checks who may do it. */
async function takeParts(db: CvDatabase, actor: WorkspaceIdentity, projectId: string, componentId: string) {
  const component = await findComponent(db, actor, projectId, componentId);
  if (!component.items.some(item => item.part)) return;
  const before = await readBomWorkspace(db, actor);
  const { bom, placementIds } = removeItemsFromBom(movingParts(before, component.subsystemId), component);
  await db.query("delete from project_management.bom_project_links where season_code=$1 and project_id=$2 and placement_id=any($3::uuid[])", [before.season, projectId, placementIds]);
  await db.query("delete from project_management.bom_placements where season_code=$1 and id=any($2::uuid[])", [before.season, placementIds]);
  await saveBomVersion(db, bom);
  await raiseProjectLinks(db, before.season, projectId);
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
          if (change.action === "setSupply") {
            await withErrors(() => deps.transaction(async db => {
              await lockBomWorkspace(db, actor);
              await db.query("select project_management.set_item_supply($1::uuid,$2,$3,$4::uuid,$5::jsonb)", [...scope, JSON.stringify(change)]);
              // A possible extra joins the car now, and so do parts from designs that were finished before this was automatic.
              await placeParts(db, actor, projectId, change.componentId);
            }));
          } else if (changesPlan(change)) {
            await withErrors(() => deps.transaction(async db => {
              // The database checks access and the revision. The lock is the one that every change to the steps and parts uses.
              await lockBomWorkspace(db, actor);
              if (change.action === "setReady" && !change.ready) await takeParts(db, actor, projectId, change.componentId);
              await withComponentSteps(db, actor, change.componentId, () =>
                db.query("select project_management.change_project_component($1::uuid,$2,$3,$4::uuid,$5::jsonb)", [...scope, JSON.stringify(change)]));
              if (change.action === "setReady" && change.ready) await placeParts(db, actor, projectId, change.componentId);
            }));
          } else {
            const routine = change.action === "addToBudget" ? "add_components_to_budget" : "change_project_component";
            await deps.db.query(`select project_management.${routine}($1::uuid,$2,$3,$4::uuid,$5::jsonb)`, [...scope, JSON.stringify(change)]);
          }
        }
        const components = await readComponents(deps.db, actor, projectId);
        if (!components) throw new MemberCvError(403, "You do not have access to these subsystems.");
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
