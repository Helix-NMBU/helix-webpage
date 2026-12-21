import type { Binding, Allocation } from "./model";

type Record = {
  version: number;
  projectId: string;
  placementId: string;
  binding: Binding | null;
  allocations: Omit<Allocation, "valid">[];
};
export const supplyKey = (season: string) => "helix-local-bom-supply-v1:" + season;

export function localSupply(season: string): Record[] {
  return JSON.parse(localStorage.getItem(supplyKey(season)) ?? "[]");
}
