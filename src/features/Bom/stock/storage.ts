import type { StockMovement } from "./model";

export const stockKey = (season: string, buildId: string) => "helix-local-bom-stock-v1:" + season + ":" + buildId;

export function localStockMovements(season: string, buildId: string): StockMovement[] {
  return JSON.parse(localStorage.getItem(stockKey(season, buildId)) ?? "[]");
}
