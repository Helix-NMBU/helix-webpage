import type { ComponentItem, ProjectComponent } from "./components";

const key = "helix-member-local-components-v2";
type SavedItem = ComponentItem & { revisionId?: string; placementId?: string };
export type SavedComponent = Omit<ProjectComponent, "budget" | "name" | "owners" | "items"> & { projectId: string; items: SavedItem[]; entryId?: string; extraEntryId?: string; milestoneId?: string };

export const readLocalComponents = () => JSON.parse(localStorage.getItem(key) ?? "[]") as SavedComponent[];
export const saveLocalComponents = (components: SavedComponent[]) => localStorage.setItem(key, JSON.stringify(components));
export const localComponentUsesSubsystem = (id: string) => readLocalComponents().some(item => item.subsystemId === id);
