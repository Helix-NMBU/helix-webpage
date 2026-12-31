import { ComponentInputError, secureLink, type ComponentItem } from "./components.js";
import type { FeedbackEvent } from "./feedback.js";
import type { ComponentFile } from "./files.js";

/** The chosen design from the latest earlier season that Helix has. */
export interface PreviousDesign {
  season: string;
  /** Empty when it was the only concept. */
  concept: string;
  description: string;
  reason: string;
  owners: string[];
  items: ComponentItem[];
  files: Omit<ComponentFile, "conceptId">[];
  /** About this design or the whole component. The answer is empty when nobody wrote one. */
  comments: { id: string; body: string; event: FeedbackEvent | null; answer: string }[];
}
/** What the owners should know before they design a component again. */
export interface LastYear {
  canEdit: boolean;
  /** Written by the owners, also about seasons before Helix had components. */
  notes: string;
  link: string | null;
  /** 0 until somebody writes something. */
  revision: number;
  previous: PreviousDesign | null;
}
export type LastYearChange = Pick<LastYear, "notes" | "link"> & { expectedRevision: number };
export interface LastYearRepository {
  load(componentId: string): Promise<LastYear>;
  change(componentId: string, change: LastYearChange): Promise<LastYear>;
}

export const NOTES_LIMIT = 4000;

export function parseLastYearChange(body: unknown): LastYearChange {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const { expectedRevision } = input;
  if (typeof input.notes !== "string" || typeof expectedRevision !== "number" || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new ComponentInputError("Check the subsystem details.");
  const notes = input.notes.trim();
  if (notes.length > NOTES_LIMIT) throw new ComponentInputError("Shorten the notes to 4,000 characters.");
  return { notes, link: secureLink(input.link), expectedRevision };
}

type Compared = Pick<ComponentItem, "description" | "quantity" | "unitOre">;
const sameItem = (item: Compared) => item.description.trim().replace(/\s+/g, " ").toLowerCase();
/** What became of each earlier item, and which ones are new. Items are the same when their names are. */
export function compareItems<Before extends Compared, Now extends Compared>(before: Before[], now: Now[]) {
  const left = [...now];
  const kept = before.map(item => {
    const at = left.findIndex(candidate => sameItem(candidate) === sameItem(item));
    const current = at < 0 ? null : left.splice(at, 1)[0];
    return { item, current, changed: !!current && (current.quantity !== item.quantity || current.unitOre !== item.unitOre) };
  });
  return { kept, added: left };
}
