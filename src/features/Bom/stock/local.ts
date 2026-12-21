import { ProjectRequestError } from "../../ProjectManagement/repository";
import { loadLocalBom } from "../local-repository";
import { BomError } from "../model";
import { checkRunHistory } from "../testing/model";
import { localTestEvents } from "../testing/storage";
import { localStockReceipts } from "../supply/local";
import { stockMovement, stockView, type StockChange, type StockMovement } from "./model";
import { localStockMovements, stockKey } from "./storage";

export { localStockMovements };

export function localStockRequest(buildId: string, change?: StockChange) {
  return navigator.locks.request("helix-local-bom", async () => {
    try {
      const { workspace: bom } = await loadLocalBom();
      const movements = localStockMovements(bom.season, buildId);
      const receipts = localStockReceipts(bom);
      const view = stockView(bom, buildId, movements, receipts);
      if (change === undefined) return view;
      const row = stockMovement(bom, view, change);
      if (row.action === "install" || row.action === "remove") {
        const runs = localTestEvents(bom.season, buildId).flatMap(e => e.action === "record" ? [e.at] : []);
        checkRunHistory(row, runs.sort().pop());
      }
      for (const build of bom.builds) {
        if (build.id === buildId) continue;
        for (const other of localStockMovements(bom.season, build.id)) {
          if (row.id === other.id || (row.receiptId && row.receiptId === other.receiptId))
            throw new BomError("Inventory or placement changed. Reload before saving.", 409);
          if (row.serial && row.serial.toLowerCase() === other.serial?.toLowerCase())
            throw new BomError("This serial number is already in use.");
        }
      }
      const next: StockMovement[] = [...movements, row];
      localStorage.setItem(stockKey(bom.season, buildId), JSON.stringify(next));
      return stockView(bom, buildId, next, receipts);
    } catch (error) {
      if (error instanceof BomError) throw new ProjectRequestError(error.message, error.status);
      throw error;
    }
  });
}
