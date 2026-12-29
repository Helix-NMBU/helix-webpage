import { useMemo } from "react";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import { ComponentInputError, type ComponentChange, type ComponentsRepository, type ProjectComponents } from "./components";
import { componentsRepository } from "./components-repository";

/** Give the caller a key from its project, so one project never shows another's components. */
export function useProjectComponents(projectId: string, repository: ComponentsRepository = componentsRepository) {
  return useSharedRecord<ProjectComponents, ComponentChange>(useMemo(() => ({
    id: "components-load", loadError: "Could not load components", saveError: "Could not save the component",
    load: () => repository.load(projectId), change: change => repository.change(projectId, change),
    isInputError: error => error instanceof ComponentInputError,
  }), [repository, projectId]));
}
