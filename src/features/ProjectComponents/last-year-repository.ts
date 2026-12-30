import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { projectRequest } from "./components-repository";
import type { LastYear, LastYearRepository } from "./last-year";

const remote: LastYearRepository = {
  load: componentId => projectRequest<LastYear>({ view: "component-last-year", componentId }),
  change: (componentId, change) => projectRequest<LastYear>({ view: "component-last-year", componentId }, change),
};
const repository = async () => isLocalMemberMode() ? (await import("./local-last-year")).localLastYear : remote;

export const lastYearRepository: LastYearRepository = {
  load: async componentId => (await repository()).load(componentId),
  change: async (componentId, change) => (await repository()).change(componentId, change),
};
