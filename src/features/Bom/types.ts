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
}

export type BomChange = { season: string; expectedVersion: number } & (
  | { action: "create_build"; build: BomBuild }
  | { action: "add_revision"; subsystemId: string; revision: BomRevision }
  | { action: "place_revision"; placement: BomPlacement }
  | { action: "edit_placement"; placement: BomPlacement }
  | { action: "remove_placement"; id: string }
);
