import { readLocalComponents, saveLocalComponents } from "../ProjectComponents/component-storage";
import type { BomWorkspace, PartStage } from "./types";

type Records = Pick<BomWorkspace, "builds" | "placements" | "revisions" | "stages" | "version">;
const key = "helix-local-bom-v1";
const LOCAL_CAR = "00000000-0000-4000-8000-0000000000ca";

function records(): Record<string, Partial<Records>> {
  return JSON.parse(localStorage.getItem(key) ?? "{}");
}

export const localBomSeasons = () => Object.keys(records());

export function localBomUsesSubsystem(id: string) {
  return Object.values(records()).some(data => data.placements?.some(row => row.subsystemId === id));
}

export function readLocalBom(season: string): Records {
  const { version = 0, builds = [{ id: LOCAL_CAR, name: `${season} car` }], placements = [], revisions = [], stages = {} } = records()[season] ?? {};
  return { version, builds, placements, revisions, stages };
}

const suppliesFrom = { designed: "order", ordered: "ordered", in_production: "ordered", done: "have" } as const;
/** The order status of a bought item follows the status of its part, like the trigger in the database. */
function followPartStages(before: Records, after: Records) {
  const stageIn = ({ placements, stages }: Records, id: string): PartStage | null => placements.some(row => row.id === id) ? stages[id] ?? "designed" : null;
  saveLocalComponents(readLocalComponents().map(component => ({ ...component, concepts: component.concepts.map(concept => ({ ...concept, items: concept.items.map(item => {
    const old = item.placementId && stageIn(before, item.placementId), stage = item.placementId && stageIn(after, item.placementId);
    if (!old || !stage || old === stage || item.source !== "buy" || stage === "designed" && (item.supply ?? "unchecked") === "unchecked") return item;
    const supply = suppliesFrom[stage];
    return { ...item, supply, deliveryOn: supply === "ordered" ? item.deliveryOn : null };
  }) })) })));
}

export function saveLocalBom({ season, builds, placements, revisions, stages, version }: Records & Pick<BomWorkspace, "season">) {
  const before = readLocalBom(season);
  localStorage.setItem(key, JSON.stringify({ ...records(), [season]: { version, builds, placements, revisions, stages } }));
  followPartStages(before, { version, builds, placements, revisions, stages });
}

type ProjectLinks = Record<string, { linkVersion: number; placementIds: string[]; byTask?: Record<string, string[]> }>;
const linksKey = (season: string) => "helix-local-bom-projects-v1:" + season;

export function readLocalProjectLinks(season: string): ProjectLinks {
  return JSON.parse(localStorage.getItem(linksKey(season)) ?? "{}");
}

export function saveLocalProjectLinks(season: string, links: ProjectLinks) {
  localStorage.setItem(linksKey(season), JSON.stringify(links));
}
