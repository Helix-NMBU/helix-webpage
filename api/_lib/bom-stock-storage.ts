import type { StockMovement } from "../../src/features/Bom/stock/model.js";
import type { CvDatabase } from "./member-cv-service.js";

export async function readStockMovements(db: CvDatabase, season: string, buildId: string) {
  const { rows } = await db.query<StockMovement>(`
    select id,action,to_char(occurred_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "at",
      subsystem_id as "subsystemId",subsystem_name as "subsystemName",
      placement_id as "placementId",revision_id as "revisionId",unit,quantity::float8 as quantity,
      receipt_id as "receiptId",batch_id as "batchId",component_id as "componentId",serial,location
    from project_management.bom_stock_movements where season_code=$1 and build_id=$2 order by position`,
    [season, buildId]);
  return rows;
}
