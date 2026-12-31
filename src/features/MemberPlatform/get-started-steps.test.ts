import { describe, expect, it } from "vitest";
import type { WorkspaceDirectory } from "../Workspace/types";
import { resolveFeatureToggles } from "./feature-toggles";
import { tourSteps, tourPosition, tourReturnPath } from "./get-started-steps";
import { platformText } from "./MemberLanguage";

const directory: WorkspaceDirectory = {
  viewerId: "a", canAdmin: false, canManageProjects: false, projectAccess: false,
  members: [], projects: [], departments: [],
};

describe("Get started", () => {
  it("does not advertise unavailable modules or disabled tools", () => {
    const steps = tourSteps({ inbox: false, calendar: false, feedback: false }, directory);
    expect(steps.map(s => s.id)).toEqual(["home", "members", "account", "guide"]);
    expect(JSON.stringify(steps)).not.toMatch(/Google|Calendar|Inbox|Gmail|feedback|Report a bug|tasks|projects|Parts/i);
  });

  it.each([
    "/%63alendar", "/MAIL/", "/members/record/projects",
    "/calendar?date=2026-12-21", "/mail/#thread", "/tasks?view=board", "/tasks/record",
    "/projects", "/projects/record?tab=tasks#work", "/production/tasks", "/business/projects",
    "/departments/team/tasks", "/departments/team/projects", "/production/bom?build=car&placement=part", "/production/systems?view=list",
  ])("restores %s only while the corresponding step is available", href => {
    const before = tourSteps(resolveFeatureToggles({}), { ...directory, projectAccess: true, canManageProjects: true });
    const after = tourSteps(resolveFeatureToggles({ calendar: false, inbox: false }), directory);
    expect(tourReturnPath(href, before)).toBe(href);
    expect(tourReturnPath(href, after)).toBe("/");
  });

  it("checks build and project access independently", () => {
    const steps = tourSteps(resolveFeatureToggles({}), { ...directory, projectAccess: true });
    expect(tourReturnPath("/production/bom?build=car", steps)).toBe("/");
    expect(tourReturnPath("/tasks?view=board", steps)).toBe("/tasks?view=board");
    expect(tourReturnPath("/user-guide?q=calendar#language", steps)).toBe("/user-guide?q=calendar#language");
  });

  it("keeps progress by ID when access changes and includes new steps before Finish", () => {
    const steps = tourSteps(resolveFeatureToggles({ inbox: false }), directory);
    const flags = { home: true, inbox: true, account: true } as const;
    expect(tourPosition(steps, flags, "inbox")).toMatchObject({ done: 2, index: 1, resume: 1 });
    expect(tourPosition(steps, flags, "guide").next).toBe(1);
    expect(tourPosition(steps, { ...flags, calendar: true, members: true, feedback: true }, "guide").next).toBeNull();
  });

  it("uses translated instructions in Bokmål for every available step", () => {
    const steps = tourSteps(resolveFeatureToggles({}), { ...directory, projectAccess: true, canManageProjects: true });
    expect(steps).toHaveLength(10);
    for (const { title, detail } of steps) {
      expect(platformText("nb", title)).not.toBe(title);
      expect(platformText("nb", detail)).not.toBe(detail);
    }
  });
});
