import type { LastYear } from "./last-year";

const key = "helix-member-local-component-last-year-v1";
type SavedNotes = Pick<LastYear, "notes" | "link" | "revision">;

const read = () => JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, SavedNotes>;
export const localNotes = (componentId: string): SavedNotes => read()[componentId] ?? { notes: "", link: null, revision: 0 };
export function saveLocalNotes(componentId: string, notes?: SavedNotes) {
  const { [componentId]: _, ...others } = read();
  localStorage.setItem(key, JSON.stringify(notes ? { ...others, [componentId]: notes } : others));
}
