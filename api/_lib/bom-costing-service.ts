import { costId, costReport, requireBuild, type Change, type CostView, type Report, type Summary } from "../../src/features/Bom/costing/model.js";
import { BomError } from "../../src/features/Bom/model.js";
import { lockBomWorkspace, readBomWorkspace, type BomDependencies } from "./bom-service.js";
import { MemberCvError } from "./member-cv-error.js";

export function createCostingService(deps: BomDependencies) {
  return async (token: string, build: unknown, selected?: unknown, body?: unknown): Promise<CostView> => {
    try {
      const identity = await deps.authenticate(token);
      const buildId = costId(build);
      const reportId = selected === undefined ? undefined : costId(selected);
      if (body !== undefined && (!reportId || !body || typeof body !== "object")) throw new BomError("Choose a report.");
      return await deps.transaction(async db => {
        // Share the BOM write lock so a freeze sees exactly the quantities reviewed.
        await lockBomWorkspace(db, identity);
        const data = await readBomWorkspace(db, identity);
        requireBuild(data, buildId);
        const scope = [data.season, buildId];
        const { rows: reports } = await db.query<Summary>(`select id,document->>'event' as event,
          document->>'rules' as rules,document->>'frozenAt' as "frozenAt"
          from project_management.bom_cost_reports where season_code=$1 and build_id=$2 order by event,rules,id`, scope);
        const id = reportId ?? reports[0]?.id;
        if (!id) return { bomVersion: data.version, reports, report: null };
        const { rows } = await db.query<{document: Report}>(`select document from project_management.bom_cost_reports
          where season_code=$1 and build_id=$2 and id=$3`, [...scope,id]);
        const existing = rows[0]?.document ?? null;
        const report = await costReport(data, buildId, id, existing, body as Change | undefined);
        if (!report) throw new MemberCvError(404, "Choose a report.");
        if (body !== undefined) {
          const json = JSON.stringify(report);
          if (Buffer.byteLength(json) > 3500000) throw new MemberCvError(413, "This report is too large.");
          await db.query(existing
            ? "update project_management.bom_cost_reports set document=$4 where season_code=$1 and build_id=$2 and id=$3"
            : "insert into project_management.bom_cost_reports(season_code,build_id,id,document) values ($1,$2,$3,$4)",
          [...scope,id,json]);
          const { event, rules, frozenAt } = report;
          return { bomVersion: data.version, reports: [...reports.filter(item => item.id !== id), { id, event, rules, frozenAt }], report };
        }
        return { bomVersion: data.version, reports, report };
      });
    } catch (error) {
      if (error instanceof MemberCvError) throw error;
      if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
      if (error && typeof error === "object" && "code" in error && error.code === "23505")
        throw new MemberCvError(409, "The build or report changed. Reload before saving.");
      throw new MemberCvError(503, "Please try again.");
    }
  };
}
