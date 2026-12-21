import type { Binding, Allocation } from "./model";

type Record = {
  version: number;
  projectId: string;
  placementId: string;
  binding: Binding | null;
  allocations: (Omit<Allocation, "valid"> & { entryId: string | null })[];
};
export const supplyKey = (season: string) => "helix-local-bom-supply-v1:" + season;

export function localSupply(season: string): Record[] {
  const records: Record[] = JSON.parse(localStorage.getItem(supplyKey(season)) ?? "[]");
  // Older purchase allocations stored these values only on the binding.
  for (const record of records)
    for (const row of record.allocations) {
      row.receipts ??= [];
      if (row.lineId && record.binding) {
        row.revisionId ??= record.binding.revisionId;
        row.unit ??= record.binding.unit;
        row.entryId ??= record.binding.entryId;
      }
    }
  return records;
}
