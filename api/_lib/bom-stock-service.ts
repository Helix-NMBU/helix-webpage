import { BomError } from "../../src/features/Bom/model.js";
import { checkRunHistory } from "../../src/features/Bom/testing/model.js";
import { stockId, stockMovement, stockView, type StockReceipt } from "../../src/features/Bom/stock/model.js";
import { MemberCvError } from "./member-cv-error.js";
import { lockBomWorkspace, readBomWorkspace, type BomDependencies } from "./bom-service.js";
import { readStockMovements } from "./bom-stock-storage.js";

export { readStockMovements };

export function createStockService(deps: BomDependencies) {
  return async (token: string, build: unknown, body?: unknown) => {
    try {
      const actor = await deps.authenticate(token);
      const buildId = stockId(build);
      return await deps.transaction(async db => {
        if (body !== undefined) await lockBomWorkspace(db, actor);
        const bom = await readBomWorkspace(db, actor);
        const { season } = bom;
        if (body && typeof body === "object" && "action" in body && body.action === "accept" && "receiptId" in body) {
          // Take the same project lock as Finance without requiring purchasing
          // privileges. Recheck the receipt view after any concurrent void.
          const key = [season, buildId, stockId(body.receiptId)];
          await db.query(`select pg_advisory_xact_lock(hashtextextended('project-budget:'||a.project_id::text,0))
            from project_management.bom_receipts r join project_management.bom_supply a on a.id=r.allocation_id
            join project_management.bom_placements p on p.id=a.placement_id
            where a.season_code=$1 and p.build_id=$2 and r.id=$3`, key);
          await db.query(`select 1 from project_management.bom_receipts r
            join project_management.bom_supply a on a.id=r.allocation_id
            join project_management.bom_placements p on p.id=a.placement_id
            join finance.purchase_lines l on l.id=a.line_id join finance.purchases h on h.id=l.purchase_id
            where a.season_code=$1 and p.build_id=$2 and r.id=$3 for share of l,h`, key);
        }
        const movements = await readStockMovements(db, season, buildId);
        const { rows } = await db.query<StockReceipt>(`
          select r.id,r.placement_id as "placementId",r.revision_id as "revisionId",r.unit,r.quantity::float8 as quantity,
            to_char(r.received_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "receivedAt"
          from project_management.bom_stock_receipts r join project_management.bom_placements p on p.id=r.placement_id
          where r.season_code=$1 and p.build_id=$2 order by r.received_at,r.id`, [season, buildId]);
        const view = stockView(bom, buildId, movements, rows);
        if (body === undefined) return view;
        const m = stockMovement(bom, view, body);
        if (m.action === "install" || m.action === "remove") {
          const last = await db.query<{ at: string }>(`
            select to_char(run_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "at"
            from project_management.bom_test_events where season_code=$1 and build_id=$2 and run_at is not null
            order by run_at desc limit 1`, [season, buildId]);
          checkRunHistory(m, last.rows[0]?.at);
        }
        await db.query(`insert into project_management.bom_stock_movements
          (season_code,build_id,position,id,action,occurred_at,placement_id,revision_id,unit,quantity,
            receipt_id,batch_id,component_id,serial,location,recorded_by,subsystem_id,subsystem_name)
          values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [season, buildId, movements.length + 1, m.id, m.action, m.at, m.placementId, m.revisionId, m.unit,
            m.quantity, m.receiptId, m.batchId, m.componentId, m.serial, m.location, actor.userId, m.subsystemId, m.subsystemName]);
        return stockView(bom, buildId, [...movements, m], rows);
      });
    } catch (error) {
      if (error instanceof BomError) throw new MemberCvError(error.status, error.message);
      if (error && typeof error === "object" && "code" in error) {
        if (error.code === "23505" && "constraint" in error && error.constraint === "bom_component_serial")
          throw new MemberCvError(400, "This serial number is already in use.");
        if (["23503", "23505", "40001"].includes(String(error.code)))
          throw new MemberCvError(409, "Inventory or placement changed. Reload before saving.");
      }
      throw error;
    }
  };
}
