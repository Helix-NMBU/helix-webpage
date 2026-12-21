import type { BomWorkspace } from "./types";

type Records = Pick<BomWorkspace, "builds" | "placements" | "revisions" | "version">;
const key = "helix-local-bom-v1";

function records(): Record<string, Records> {
  return JSON.parse(localStorage.getItem(key) ?? "{}");
}

export function localBomUsesSubsystem(id: string) {
  return Object.values(records()).some(data => data.placements.some(row => row.subsystemId === id));
}

export function readLocalBom(season: string): Records {
  return records()[season] ?? { version: 0, builds: [], placements: [], revisions: [] };
}

export function saveLocalBom({ season, builds, placements, revisions, version }: BomWorkspace) {
  localStorage.setItem(key, JSON.stringify({ ...records(), [season]: { version, builds, placements, revisions } }));
}
