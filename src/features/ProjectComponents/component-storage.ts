import type { Stage } from "../Schedule/schedule";
import type { ComponentConcept, ComponentItem, ItemSupply, ProjectComponent } from "./components";

const key = "helix-member-local-components-v2";
type SavedItem = ComponentItem & Partial<Pick<ItemSupply, "supply" | "deliveryOn">> & { revisionId?: string; placementId?: string };
export type SavedConcept = Omit<ComponentConcept, "items"> & { items: SavedItem[]; stepId?: string | null };
export type SavedComponent = Pick<ProjectComponent, "id" | "subsystemId" | "readyAt" | "revision"> & {
  projectId: string; concepts: SavedConcept[]; entryId?: string; extraEntryId?: string; milestoneId?: string; choiceStepId?: string | null;
  confirmations?: { stage: Stage; memberId: string; at: string }[];
};
export const newConcept = (id: string, changes: Partial<SavedConcept> = {}): SavedConcept => ({ id, name: "", description: "", link: null, chosen: false, reason: "", items: [], ...changes });
export const chosenConcept = ({ concepts }: Pick<SavedComponent, "concepts">) => concepts.find(concept => concept.chosen);
/** What the chosen concept needs. */
export const chosenItems = (component: Pick<SavedComponent, "concepts">) => chosenConcept(component)?.items ?? [];

/** Data from before concepts has the list on the component itself. */
type Earlier = Omit<SavedComponent, "concepts"> & Partial<Pick<SavedConcept, "description" | "link" | "items">> & { concepts?: SavedConcept[] };
export const readLocalComponents = () => (JSON.parse(localStorage.getItem(key) ?? "[]") as Earlier[])
  .map(({ description = "", link = null, items = [], concepts = [newConcept(crypto.randomUUID(), { description, link, items, chosen: true })], ...component }): SavedComponent => ({ ...component, concepts }));
export const saveLocalComponents = (components: SavedComponent[]) => localStorage.setItem(key, JSON.stringify(components));
export const localComponentUsesSubsystem = (id: string) => readLocalComponents().some(item => item.subsystemId === id);
