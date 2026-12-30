import { driveFileTitle, driveLink } from "../ProjectManagement/drive-files.js";
import type { ComponentItem } from "./components.js";

/** What a concept hands in, in the order it is shown. Bought parts need no drawings or production files. */
export const COMPONENT_FILE_ROWS = [
  { kind: "cad", label: "CAD", madeOnly: false },
  { kind: "drawing", label: "Drawings", madeOnly: true },
  { kind: "production", label: "Production files", hint: "DXF, STL, G-code", madeOnly: true },
  { kind: "report", label: "Design report", madeOnly: false },
] as const;
export type ComponentFileKind = typeof COMPONENT_FILE_ROWS[number]["kind"];
export interface ComponentFile { id: string; conceptId: string; kind: ComponentFileKind; title: string; url: string }
export interface ComponentFiles { files: ComponentFile[]; notNeeded: { conceptId: string; kind: ComponentFileKind }[] }
export type ComponentFilesChange = { conceptId: string } & (
  | { action: "attachFile"; kind: ComponentFileKind; title: string; url: string }
  | { action: "removeFile"; fileId: string }
  | { action: "setNeeded"; kind: ComponentFileKind; needed: boolean });
export interface ComponentFilesRepository {
  load(componentId: string): Promise<ComponentFiles>;
  change(componentId: string, change: ComponentFilesChange): Promise<ComponentFiles>;
}
export const MAX_COMPONENT_FILES = 100;

export class FilesInputError extends Error {}
const refuse = (message: string): never => { throw new FilesInputError(message); };

/** The list for one concept. A row that no longer applies stays while it has files, so none of them is out of sight. */
export function fileRows(conceptId: string, items: Pick<ComponentItem, "source">[], { files, notNeeded }: ComponentFiles) {
  const makes = !items.length || items.some(item => item.source === "make");
  return COMPONENT_FILE_ROWS.map(row => {
    const linked = files.filter(file => file.conceptId === conceptId && file.kind === row.kind);
    const skipped = !linked.length && notNeeded.some(item => item.conceptId === conceptId && item.kind === row.kind);
    return { ...row, files: linked, notNeeded: skipped, complete: linked.length > 0 || skipped };
  }).filter(row => makes || !row.madeOnly || row.files.length > 0);
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function parseFilesChange(body: unknown): ComponentFilesChange {
  const { action, conceptId, fileId, kind: named, title, url, needed } = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const kind = COMPONENT_FILE_ROWS.find(row => row.kind === named)?.kind;
  if (typeof conceptId !== "string" || !UUID.test(conceptId)) return refuse("Check the file details.");
  if (action === "removeFile" && typeof fileId === "string" && UUID.test(fileId)) return { action, conceptId, fileId };
  if (action === "setNeeded" && kind && typeof needed === "boolean") return { action, conceptId, kind, needed };
  if (action === "attachFile" && kind && typeof title === "string" && typeof url === "string") {
    try { return { action, conceptId, kind, title: driveFileTitle(title), url: driveLink(url).url }; }
    catch (error) { return refuse(error instanceof Error ? error.message : "Check the file details."); }
  }
  return refuse("Check the file details.");
}
