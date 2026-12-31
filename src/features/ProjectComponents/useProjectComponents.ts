import { useMemo } from "react";
import { useSharedRecord } from "../MemberPlatform/useSharedRecord";
import { ComponentInputError, type ComponentChange, type ComponentsRepository, type ProjectComponents } from "./components";
import { componentsRepository } from "./components-repository";

/** Give the caller a key from its project, so one project never shows another's components. */
export function useProjectComponents(projectId: string, repository: ComponentsRepository = componentsRepository) {
  return useSharedRecord<ProjectComponents, ComponentChange>(useMemo(() => ({
    // Another repository is a preview with its own data.
    ...repository === componentsRepository ? { keep: `components-${projectId}` } : {},
    id: "components-load", loadError: "Could not load subsystems", saveError: "Could not save the subsystem",
    load: () => repository.load(projectId), change: change => repository.change(projectId, change),
    isInputError: error => error instanceof ComponentInputError,
  }), [repository, projectId]));
}
