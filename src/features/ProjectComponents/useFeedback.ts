import { useMemo } from "react";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import { FeedbackInputError, type ComponentFeedback, type FeedbackChange } from "./feedback";
import { feedbackRepository } from "./feedback-repository";

/** Give the caller a key from its component, so one component never shows another's feedback. */
export function useFeedback(componentId: string) {
  return useSharedRecord<ComponentFeedback, FeedbackChange>(useMemo(() => ({
    id: "feedback-load", loadError: "Could not load feedback", saveError: "Could not save the comment",
    load: () => feedbackRepository.load(componentId), change: change => feedbackRepository.change(componentId, change),
    isInputError: error => error instanceof FeedbackInputError,
  }), [componentId]));
}
