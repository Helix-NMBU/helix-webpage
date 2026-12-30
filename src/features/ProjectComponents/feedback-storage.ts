import type { FeedbackComment } from "./feedback";

const key = "helix-member-local-component-feedback-v1";
type SavedFeedback = Record<string, FeedbackComment[]>;

export const readLocalFeedback = () => JSON.parse(localStorage.getItem(key) ?? "{}") as SavedFeedback;
export function saveLocalFeedback(componentId: string, comments: FeedbackComment[]) {
  localStorage.setItem(key, JSON.stringify({ ...readLocalFeedback(), [componentId]: comments }));
}
export const localOpenFeedback = (componentId: string) => (readLocalFeedback()[componentId] ?? []).filter(comment => !comment.resolved).length;
