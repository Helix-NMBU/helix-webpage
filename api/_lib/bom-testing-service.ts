import { BomError } from "../../src/features/Bom/model.js";
import { testEvent, testingId, testView, type FollowUp, type TestEvent } from "../../src/features/Bom/testing/model.js";
import { MemberCvError } from "./member-cv-error.js";
import { lockBomWorkspace, readBomWorkspace, type BomDependencies } from "./bom-service.js";
import { readStockMovements } from "./bom-stock-storage.js";

export function createTestingService(deps: BomDependencies) {
  return async (token: string, build: unknown, body?: unknown) => {
    try {
      const actor = await deps.authenticate(token);
      const buildId = testingId(build);
      return await deps.transaction(async db => {
        if (body !== undefined) await lockBomWorkspace(db, actor);
        const bom = await readBomWorkspace(db, actor);
        const { season } = bom;
        const { rows: events } = await db.query<TestEvent>(`
          select id,action,to_char(run_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "at",
            setup,result,feedback,metres::float8 as metres,to_jsonb(fitted) as fitted,run_id as "runId",
            component_id as "componentId",description,task_id as "taskId",issue_id as "issueId"
          from project_management.bom_test_events where season_code=$1 and build_id=$2 order by position`,
          [season, buildId]);
        const movements = await readStockMovements(db, season, buildId);
        if (bom.canManage && body && typeof body === "object" && "action" in body && body.action === "report" &&
            "taskId" in body && body.taskId !== null) {
          await db.query(`select t.id from project_management.tasks t
            join project_management.projects p on p.id=t.project_id and p.season=t.season
            where t.id=$1 and t.season=$2 and project_management.can_access_task($3,t.id) for share of p,t`,
            [testingId(body.taskId), season, actor.userId]);
        }
        const { rows: tasks } = await db.query<FollowUp>(`
          select t.id,t.title,t.revision,p.name as project,p.id as "projectId" from project_management.tasks t
          join project_management.projects p on p.id=t.project_id and p.season=t.season
          where t.season=$1 and t.kind='task' and not project_management.is_suggested(t.id) and project_management.can_access_task($2,t.id)
            and project_management.can_access_project($2,p.departments)
          order by lower(p.name),lower(t.title),t.id`, [season, actor.userId]);
        const view = testView(bom, buildId, movements, events, tasks);
        if (body === undefined) return view;
        const event = testEvent(bom, view, movements, body);
        const run = event.action === "record" ? event : null;
        const issue = event.action === "report" ? event : null;
        await db.query(`insert into project_management.bom_test_events
          (season_code,build_id,position,id,action,run_at,setup,result,feedback,metres,fitted,
            run_id,component_id,description,task_id,issue_id,recorded_by)
          values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
          [season, buildId, events.length + 1, event.id, event.action, run?.at ?? null, run?.setup ?? null,
            run?.result ?? null, run?.feedback ?? null, "metres" in event ? event.metres : null, run?.fitted ?? null,
            "runId" in event ? event.runId : null, issue?.componentId ?? null, issue?.description ?? null,
            issue?.taskId ?? null, event.action === "resolve" ? event.issueId : null, actor.userId]);
        return testView(bom, buildId, movements, [...events, event], tasks);
      });
    } catch (error) {
      if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
      if (error && typeof error === "object" && "code" in error && ["23503", "23505", "40001"].includes(String(error.code))) {
        throw new MemberCvError(409, "Test history or inventory changed. Reload before saving.");
      }
      throw error;
    }
  };
}
