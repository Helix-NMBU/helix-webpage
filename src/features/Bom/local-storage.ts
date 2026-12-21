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

type ProjectLinks = Record<string, { linkVersion: number; placementIds: string[]; byTask?: Record<string, string[]> }>;
const linksKey = (season: string) => "helix-local-bom-projects-v1:" + season;

export function readLocalProjectLinks(season: string): ProjectLinks {
  return JSON.parse(localStorage.getItem(linksKey(season)) ?? "{}");
}

export function saveLocalProjectLinks(season: string, links: ProjectLinks) {
  localStorage.setItem(linksKey(season), JSON.stringify(links));
}
