import { useState } from "react";
import type { BomPlacement } from "./types";

export const fieldLabels = {
  subsystemId: "Subsystem", revisionId: "Part or assembly", parentId: "Parent assembly",
  quantity: "Quantity per parent", unit: "Unit", ownerId: "Placement owner",
};
type Field = keyof typeof fieldLabels;
type Edits = Partial<Record<Field, { base: string; value: string }>>;

// Derive untouched fields directly from the latest row, keeping the original
// base only for edited fields. Never write over another member's edit implicitly.
export function usePlacementDraft(row: BomPlacement | undefined, defaultSubsystem: string, invalidate: () => void) {
  const [edits, setEdits] = useState<Edits>({});
  const saved = {
    subsystemId: row?.subsystemId ?? defaultSubsystem, revisionId: row?.revisionId ?? "",
    parentId: row?.parentId ?? "", ownerId: row?.ownerId ?? "",
    quantity: String(row?.quantity ?? 1), unit: row?.unit ?? "pcs",
  };
  const values = { ...saved };
  const conflicts: Field[] = [];
  for (const field of Object.keys(edits) as Field[]) {
    const edit = edits[field]!;
    values[field] = edit.value;
    if (row && edit.base !== saved[field] && edit.value !== saved[field]) conflicts.push(field);
  }

  function update(patch: Partial<typeof values>) {
    invalidate();
    setEdits(previous => {
      const next = { ...previous };
      for (const field of Object.keys(patch) as Field[]) {
        const value = patch[field]!;
        if (value === saved[field]) delete next[field];
        else next[field] = { base: saved[field], value };
      }
      return next;
    });
  }

  return { saved, values, update, conflicts };
}
