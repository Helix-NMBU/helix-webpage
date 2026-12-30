import type { SavedComponent } from "./component-storage";
import type { ComponentFiles } from "./files";

const key = "helix-member-local-component-files-v1";
const readAll = () => JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, ComponentFiles>;

/** CAD links from before the list of files start it, as the migration does. */
export function readLocalFiles({ id, concepts }: Pick<SavedComponent, "id" | "concepts">): ComponentFiles {
  const known = new Set(concepts.map(concept => concept.id));
  const { files, notNeeded } = readAll()[id] ?? {
    files: concepts.flatMap(concept => concept.link ? [{ id: concept.id, conceptId: concept.id, kind: "cad" as const, title: "CAD", url: concept.link }] : []), notNeeded: [],
  };
  return { files: files.filter(file => known.has(file.conceptId)), notNeeded: notNeeded.filter(item => known.has(item.conceptId)) };
}
export const saveLocalFiles = (componentId: string, files: ComponentFiles) => localStorage.setItem(key, JSON.stringify({ ...readAll(), [componentId]: files }));
export function removeLocalFiles(componentId: string) {
  const { [componentId]: _, ...rest } = readAll();
  localStorage.setItem(key, JSON.stringify(rest));
}
