import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { projectRequest } from "./components-repository";
import type { ComponentFeedback, FeedbackRepository } from "./feedback";

const remote: FeedbackRepository = {
  load: componentId => projectRequest<ComponentFeedback>({ view: "component-feedback", componentId }),
  change: (componentId, change) => projectRequest<ComponentFeedback>({ view: "component-feedback", componentId }, change),
};
const repository = async () => isLocalMemberMode() ? (await import("./local-feedback")).localFeedback : remote;

export const feedbackRepository: FeedbackRepository = {
  load: async componentId => (await repository()).load(componentId),
  change: async (componentId, change) => (await repository()).change(componentId, change),
};
