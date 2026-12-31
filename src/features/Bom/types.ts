/** The car of a season. There is one, and it comes with the season. */
export interface BomBuild {
  id: string;
  name: string;
}

/** The part number identifies the design. A new revision gets its own immutable ID. */
export interface BomRevision {
  id: string;
  kind: "assembly" | "part";
  partNumber: string;
  revision: string;
  name: string;
  source: "make" | "buy";
  drawingUrl: string | null;
}

export interface BomPlacement {
  id: string;
  buildId: string;
  subsystemId: string;
  parentId: string | null;
  revisionId: string;
  quantity: number;
  unit: string;
  ownerId: string | null;
}

export const PART_STAGES = ["designed", "ordered", "in_production", "done"] as const;
/** How far a part has come. It is separate from the design. */
export type PartStage = (typeof PART_STAGES)[number];

export interface BomSubsystem {
  id: string;
  name: string;
  code: string;
  systemId: string;
  systemName: string;
  archived: boolean;
  owners: { memberId: string | null; name: string }[];
}

export interface BomWorkspace {
  season: string;
  closed: boolean;
  version: number;
  viewerId: string;
  canManage: boolean;
  editableSubsystemIds: string[];
  members: { id: string; name: string }[];
  subsystems: BomSubsystem[];
  builds: BomBuild[];
  revisions: BomRevision[];
  placements: BomPlacement[];
  /** By placement. Only the ones that have moved on from "designed" are listed. */
  stages: Record<string, PartStage>;
}

export type BomChange = { season: string; expectedVersion: number } & (
  | { action: "add_revision"; subsystemId: string; revision: BomRevision }
  | { action: "place_revision"; placement: BomPlacement }
  | { action: "edit_placement"; placement: BomPlacement }
  | { action: "remove_placement"; id: string }
  | { action: "set_stage"; id: string; stage: PartStage }
);
