import { placementQuantities } from "./model";
import type { BomPlacement, BomRevision, BomSubsystem, BomWorkspace } from "./types";

export type PlacementNode = {
  placement: BomPlacement;
  revision: BomRevision;
  subsystem: BomSubsystem;
  quantity: number;
  children: PlacementNode[];
};

type Branch = { subsystem: BomSubsystem; roots: PlacementNode[]; count: number };
type System = { name: string; branches: Map<string, Branch>; count: number };
type Demand = { revision: BomRevision; unit: string; quantity: number; uses: PlacementNode[] };

export function summarizeBuild(data: BomWorkspace, buildId: string) {
  // The same traversal used by writes validates parent relationships and safe totals.
  const quantities = placementQuantities(data, buildId);
  const revisions = new Map(data.revisions.map(item => [item.id, item]));
  const subsystems = new Map(data.subsystems.map(item => [item.id, item]));
  const nodes = new Map<string, PlacementNode>();
  const systems = new Map<string, System>();
  const totals = new Map<string, Demand>();
  for (const placement of data.placements) {
    if (placement.buildId !== buildId) continue;
    const subsystem = subsystems.get(placement.subsystemId);
    if (!subsystem) throw new Error("Missing vehicle subsystem.");
    nodes.set(placement.id, {
      placement, subsystem, revision: revisions.get(placement.revisionId)!,
      quantity: quantities.get(placement.id)!, children: [],
    });
  }

  const sorted = [...nodes.values()].sort((a, b) => a.subsystem.systemName.localeCompare(b.subsystem.systemName)
    || a.subsystem.name.localeCompare(b.subsystem.name) || a.revision.partNumber.localeCompare(b.revision.partNumber)
    || a.revision.revision.localeCompare(b.revision.revision) || a.placement.id.localeCompare(b.placement.id));
  for (const node of sorted) {
    const { subsystem, placement, revision, quantity } = node;
    const system: System = systems.get(subsystem.systemId) ?? { name: subsystem.systemName, branches: new Map(), count: 0 };
    const branch: Branch = system.branches.get(subsystem.id) ?? { subsystem, roots: [], count: 0 };
    system.count++;
    branch.count++;
    systems.set(subsystem.systemId, system);
    system.branches.set(subsystem.id, branch);
    if (placement.parentId) nodes.get(placement.parentId)!.children.push(node);
    else branch.roots.push(node);

    const key = revision.id + ":" + placement.unit;
    const demand: Demand = totals.get(key) ?? { revision, unit: placement.unit, quantity: 0, uses: [] };
    demand.quantity += quantity;
    demand.uses.push(node);
    totals.set(key, demand);
  }

  function location(node: PlacementNode) {
    const names: string[] = [];
    let parentId = node.placement.parentId;
    while (parentId) {
      const parent = nodes.get(parentId)!;
      names.push(parent.revision.name);
      parentId = parent.placement.parentId;
    }
    return [node.subsystem.systemName, node.subsystem.name, ...names.reverse()].join(" / ");
  }

  return {
    systems, location, totals: [...totals.values()].sort((a, b) => a.revision.partNumber.localeCompare(b.revision.partNumber)
      || a.revision.revision.localeCompare(b.revision.revision) || a.unit.localeCompare(b.unit)),
  };
}

export type BuildSummary = ReturnType<typeof summarizeBuild>;
