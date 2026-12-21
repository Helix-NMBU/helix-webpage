import { stockRepository } from "../repository";
import { useBuildHistory, type HistoryProps } from "../useBuildHistory";
import type { StockView } from "./model";

export type InventoryProps = HistoryProps;

const inventory = {
  repository: stockRepository,
  recorded: (view: StockView, id: string) => view.movements.some(m => m.id === id),
  saveError: "Could not save inventory",
  loadError: "Could not load inventory",
};

export function useInventory(props: InventoryProps) {
  return useBuildHistory(props, inventory);
}
