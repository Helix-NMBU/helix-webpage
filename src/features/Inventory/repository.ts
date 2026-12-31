import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { projectRequest } from "../ProjectComponents/components-repository";
import type { Inventory, InventoryRepository } from "./inventory";

const remote: InventoryRepository = {
  load: () => projectRequest<Inventory>({ view: "inventory" }),
  change: change => projectRequest<Inventory>({ view: "inventory" }, change),
};
const repository = async () => isLocalMemberMode() ? (await import("./local-inventory")).localInventory : remote;

export const inventoryRepository: InventoryRepository = {
  load: async () => (await repository()).load(),
  change: async change => (await repository()).change(change),
};
