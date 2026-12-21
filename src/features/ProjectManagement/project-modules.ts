import type { ProjectModuleKey, TaskCategory } from "./types";

// Loopback fixtures mirror the database resolver. Only stored associations override an area.
export type ModuleOverrides = Partial<Record<ProjectModuleKey, "include" | "exclude">>;
export function localModuleKeys(category: TaskCategory, overrides: ModuleOverrides = {}): ProjectModuleKey[] {
  const keys: ProjectModuleKey[] = ["production", "business"];
  return keys.filter(key => {
    if (overrides[key]) return overrides[key] === "include";
    return key === "production" ? category === "production"
      : category === "marketing" || category === "partnership-deliverables";
  });
}

// Editors may pass a complete Project in place of a ProjectInput.
export function serializeMemberChange(change: object): string {
  return JSON.stringify(change, (key, value: unknown) => key === "moduleKeys" ? undefined : value);
}
