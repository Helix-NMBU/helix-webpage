import { BomError } from "../../src/features/Bom/model.js";
import { buildWeights, checkBuild, updateWeight, withWeight, type Weight } from "../../src/features/Bom/weight/model.js";
import { lockBomWorkspace, readBomWorkspace, type BomDependencies } from "./bom-service.js";
import { MemberCvError } from "./member-cv-error.js";

export function createBomWeightServices(deps: BomDependencies) {
  async function run(token: string, buildId: unknown, change?: { body: unknown }) {
    const identity = await deps.authenticate(token);
    try {
      return await deps.transaction(async db => {
        await lockBomWorkspace(db, identity);
        const data = await readBomWorkspace(db, identity);
        checkBuild(data, buildId);
        const { rows } = await db.query<{ weight: Weight }>(`
          select jsonb_build_object('revisionId', revision_id, 'unit', unit, 'targetMg', target_mg,
            'measuredMg', measured_mg, 'version', version) as weight
          from project_management.bom_weights where season_code=$1 and build_id=$2`, [data.season, buildId]);
        const current = buildWeights(data, buildId, rows.map(row => row.weight));
        if (!change) return current;
        const next = updateWeight(data, current, change.body);
        // Keep cleared rows versioned so an older editor cannot restore a deleted value.
        await db.query(`insert into project_management.bom_weights
          (season_code,build_id,revision_id,unit,target_mg,measured_mg,version)
          values ($1,$2,$3,$4,$5,$6,$7)
          on conflict (build_id,revision_id,unit) do update set
            target_mg=excluded.target_mg, measured_mg=excluded.measured_mg, version=excluded.version`,
        [data.season, buildId, next.revisionId, next.unit, next.targetMg, next.measuredMg, next.version]);
        return withWeight(current, next);
      });
    } catch (error) {
      if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
      throw error;
    }
  }
  return {
    load: (token: string, buildId: unknown) => run(token, buildId),
    save: (token: string, buildId: unknown, body: unknown) => run(token, buildId, { body }),
  };
}
