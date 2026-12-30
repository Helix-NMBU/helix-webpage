/** Where feedback was given. These are the phases of the season that end with a presentation. */
export const FEEDBACK_EVENTS = { concept: "Concept Event", design: "Design Event" } as const;
export type FeedbackEvent = keyof typeof FEEDBACK_EVENTS;
export interface FeedbackComment {
  id: string;
  /** Null when it is about the whole component, or when its concept was removed. */
  conceptId: string | null;
  authorId: string;
  authorName: string;
  body: string;
  event: FeedbackEvent | null;
  createdAt: string;
  /** Checked off by an owner or project lead. The name is missing when the member was removed. */
  resolved: { at: string; name: string | null; answer: string } | null;
}
/** "manage" for the owners and project leads, and "view" for Viewers and closed seasons. */
export type FeedbackAccess = "manage" | "comment" | "view";
export interface ComponentFeedback { viewerId: string; access: FeedbackAccess; comments: FeedbackComment[] }
export type FeedbackChange =
  | { action: "post"; conceptId: string | null; body: string }
  | { action: "setEvent"; commentId: string; event: FeedbackEvent | null }
  | { action: "resolve"; commentId: string; answer: string }
  | { action: "reopen"; commentId: string }
  /** Only for the author, while the comment is open. */
  | { action: "delete"; commentId: string };
export interface FeedbackRepository {
  load(componentId: string): Promise<ComponentFeedback>;
  change(componentId: string, change: FeedbackChange): Promise<ComponentFeedback>;
}
/** What a comment can be about. */
export interface FeedbackConcept { id: string; name: string; chosen: boolean }

export const FEEDBACK_LIMIT = 4000;
export const ANSWER_LIMIT = 1000;

export class FeedbackInputError extends Error {}
const refuse = (message: string): never => { throw new FeedbackInputError(message); };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const id = (value: unknown): string => typeof value === "string" && UUID.test(value) ? value.toLowerCase() : refuse("Check the comment.");
const isEvent = (value: unknown): value is FeedbackEvent => value === "concept" || value === "design";

export function parseFeedbackChange(body: unknown): FeedbackChange {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  switch (input.action) {
    case "post": {
      const text = typeof input.body === "string" ? input.body.trim() : "";
      if (!text || text.length > FEEDBACK_LIMIT) return refuse("Enter a comment of up to 4,000 characters.");
      return { action: input.action, conceptId: input.conceptId === null ? null : id(input.conceptId), body: text };
    }
    case "setEvent": return { action: input.action, commentId: id(input.commentId), event: input.event === null || isEvent(input.event) ? input.event : refuse("Check the comment.") };
    case "resolve": {
      const answer = typeof input.answer === "string" ? input.answer.trim() : refuse("Check the comment.");
      return { action: input.action, commentId: id(input.commentId), answer: answer.length > ANSWER_LIMIT ? refuse("Shorten the answer to 1,000 characters.") : answer };
    }
    case "reopen": case "delete": return { action: input.action, commentId: id(input.commentId) };
    default: return refuse("Check the comment.");
  }
}

/** The event that is held on a date. The database follows the same rule. */
export const eventOn = (date: string, phases: { id: string; endDate: string | null }[] = []): FeedbackEvent | null =>
  phases.flatMap(({ id, endDate }) => isEvent(id) && endDate === date ? [id] : [])[0] ?? null;

export const isOpen = ({ resolved }: Pick<FeedbackComment, "resolved">) => !resolved;
/** Open comments to consider before choosing a concept: about that concept, or about the whole component. */
export const openAbout = (comments: FeedbackComment[], conceptId: string) => comments.filter(comment => isOpen(comment) && (comment.conceptId === null || comment.conceptId === conceptId)).length;
