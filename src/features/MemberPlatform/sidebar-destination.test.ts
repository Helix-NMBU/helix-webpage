// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { directoryFixture } from "../Workspace/fixtures.test-support";
import { sidebarDestination } from "./sidebar-destination";

describe("sidebar destination", () => {
  beforeEach(() => vi.stubEnv("VITE_MEMBER_PLATFORM", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("keeps selected work paths and validates module scope again after a change", () => {
    const directory = directoryFixture();
    const project = directory.projects[0];
    const source = "/production/projects?group=department&view=board#review";
    const detail = `/projects/${project.id}`;
    expect(sidebarDestination(detail, source, directory)).toMatchObject({
      activeUrl: "/production/projects", breadcrumb: { href: source },
    });
    expect(sidebarDestination(detail, "/business/projects", directory).activeUrl).toBe("/projects");
    expect(sidebarDestination(detail, source, { ...directory, projectAccess: false }).activeUrl).toBe("/projects");
    expect(sidebarDestination(detail, source, { ...directory, season: "S99" }).activeUrl).toBe("/projects");
  });

  it("keeps permitted team tasks under Teams without matching the catalogue as a team", () => {
    const directory = directoryFixture();
    const href = "/departments/mechanical-and-production/tasks?view=board#review";
    expect(sidebarDestination("/tasks/record", href, directory)).toMatchObject({ activeUrl: "/departments", breadcrumb: { href } });
    expect(sidebarDestination("/tasks/record", href, { ...directory, departments: [] }).activeUrl).toBe("/tasks");
    const catalog = "/departments/management/vehicle-systems";
    expect(sidebarDestination(catalog, undefined, directory).activeUrl).toBe(catalog);
    expect(sidebarDestination("/members/example/projects", null).activeUrl).toBe("/members");
    expect(sidebarDestination("/finance/budgets/finance", null).activeUrl).toBe("/finance/budgets");
  });

  it.each([null, {}, "//example.test/tasks", "/business/../tasks", "/projects", "/settings", "/production/tasks%2Fother"])(
    "rejects unknown or unrelated task origins %s", from => {
      expect(sidebarDestination("/tasks/item", from, directoryFixture())).toEqual({
        activeUrl: "/tasks", breadcrumb: { href: "/tasks", label: "My tasks" },
      });
    },
  );
});
