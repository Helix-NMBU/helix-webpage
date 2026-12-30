import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { projectRequest } from "./components-repository";
import type { ComponentFiles, ComponentFilesRepository } from "./files";

const remote: ComponentFilesRepository = {
  load: componentId => projectRequest<ComponentFiles>({ view: "component-files", componentId }),
  change: (componentId, change) => projectRequest<ComponentFiles>({ view: "component-files", componentId }, change),
};
const repository = async () => isLocalMemberMode() ? (await import("./local-files")).localFiles : remote;

export const filesRepository: ComponentFilesRepository = {
  load: async componentId => (await repository()).load(componentId),
  change: async (componentId, change) => (await repository()).change(componentId, change),
};
