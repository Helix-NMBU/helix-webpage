// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { directoryFixture } from "../Workspace/fixtures.test-support";
import { sidebarDestination } from "./sidebar-destination";

describe("sidebar destination", () => {
  beforeEach(() => vi.stubEnv("VITE_MEMBER_PLATFORM", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("keeps selected work paths and validates module scope again after a change", () => {
    const directory = directoryFixture();
    const project = directory.projects[0] = { ...directory.projects[0], moduleKeys: ["business"] };
    const source = "/business/projects?group=department&view=board#review";
    const detail = `/projects/${project.id}`;
    expect(sidebarDestination(detail, source, directory)).toMatchObject({
      activeUrl: "/business/projects", breadcrumb: { href: source },
    });
    expect(sidebarDestination(detail, "/production/projects", directory).activeUrl).toBe("/projects");
    expect(sidebarDestination(detail, source, { ...directory, projectAccess: false }).activeUrl).toBe("/projects");
    expect(sidebarDestination(detail, source, { ...directory, season: "S99" }).activeUrl).toBe("/projects");
  });

  it("restores authorized BOM origins for both details, including the exact source placement", () => {
    const directory = directoryFixture();
    directory.season = directory.projects[0].season;
    const href = "/production/systems?view=list&build=car&placement=part";
    const project = "/projects/" + directory.projects[0].id;
    for (const path of [project, "/tasks/example"]) {
      expect(sidebarDestination(path, href, directory)).toEqual({
        activeUrl: "/production/systems", breadcrumb: { href, label: "Systems" },
      });
      expect(sidebarDestination(path, href, { ...directory, departments: [], canManageProjects: false }).activeUrl)
        .not.toBe("/production/systems");
    }
    expect(sidebarDestination(project, href, { ...directory, season: "S99" }).activeUrl).toBe("/projects");
  });

  it("restores only authorized Finance and partner task origins", () => {
    const directory = directoryFixture();
    const project = directory.projects[0];
    project.departments = ["Finance"];
    const detail = "/projects/" + project.id;
    const from = "/finance/tasks?view=board#work";
    expect(sidebarDestination(detail, from, directory, true).breadcrumb?.href).toBe(from);
    expect(sidebarDestination(detail, from, directory, false).activeUrl).toBe("/projects");
    project.departments = ["Management"];
    expect(sidebarDestination(detail, from, directory, true).activeUrl).toBe("/projects");
    directory.projects = [{ ...project, moduleKeys: ["business"], category: "marketing" }];
    const partner = "/business/partner-deliverables";
    expect(sidebarDestination(detail, partner, directory).activeUrl).toBe("/projects");
    directory.projects[0].category = "partnership-deliverables";
    expect(sidebarDestination(detail, partner, directory).activeUrl).toBe(partner);
    directory.projects = [{ ...directory.projects[0], moduleKeys: [] }];
    expect(sidebarDestination(detail, partner, directory).activeUrl).toBe("/projects");
  });

  it("keeps permitted team tasks under Teams and the catalogue under Systems", () => {
    const directory = directoryFixture();
    const href = "/departments/mechanical-and-production/tasks?view=board#review";
    expect(sidebarDestination("/tasks/record", href, directory)).toMatchObject({ activeUrl: "/departments", breadcrumb: { href } });
    expect(sidebarDestination("/tasks/record", href, { ...directory, departments: [] }).activeUrl).toBe("/tasks");
    const catalog = "/departments/management/vehicle-systems";
    expect(sidebarDestination(catalog, undefined, directory)).toEqual({
      activeUrl: "/production/systems", breadcrumb: { href: "/production/systems", label: "Systems" },
    });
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
