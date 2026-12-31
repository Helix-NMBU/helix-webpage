import { placementQuantities } from "../Bom/model";
import { localPlacementSupply } from "../Bom/supply/local-read";
import type { BomWorkspace } from "../Bom/types";
import type { ItemPart } from "./components";

/** Reads where parts stand. A part that is not in the car gives null. */
export function localParts(bom: BomWorkspace) {
  const supply = localPlacementSupply(bom);
  return (placementId?: string): ItemPart | null => {
    const placement = bom.placements.find(item => item.id === placementId);
    const revision = bom.revisions.find(item => item.id === placement?.revisionId);
    if (!placement || !revision) return null;
    const { committed = 0, received = 0 } = supply[placement.id] ?? {};
    return {
      placementId: placement.id, buildId: placement.buildId, number: revision.partNumber, revision: revision.revision, stage: bom.stages[placement.id] ?? "designed",
      required: placementQuantities(bom, placement.buildId).get(placement.id)!, committed, received,
    };
  };
}
