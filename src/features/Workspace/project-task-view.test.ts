import { moduleTaskWorkspace, moduleTeams, cleanModuleFilters } from "./module-task-scope";
import { directoryFixture } from "./fixtures.test-support";
import { osloDate } from "../ProjectManagement/model";
import type { Task } from "../ProjectManagement/types";
import { describe, expect, it } from "vitest";
import { initialLocalWorkspace } from "../ProjectManagement/local-repository";
import { projectTaskView, visibleProjectTasks } from "./project-task-view";
const options = (query = "") => projectTaskView(new URLSearchParams(query));
describe("project task filters", () => {
  it("uses List by default and restores Board without losing filter preferences", () => {
    expect(options().view).toBe("list");
    expect(options("view=board&status=blocked&priority=high")).toMatchObject({
      view: "board",
      status: "blocked",
      priority: "high",
    });
    expect(options("view=invalid&status=invalid")).toMatchObject({
      view: "list",
      status: "all",
    });
  });
  it("restores ungrouped lists and ignores the removed cancelled toggle", () => {
    expect(options().group).toBe("status");
    expect(options("group=none").group).toBe("none");
    expect(options("group=unknown").group).toBe("status");
    const data = initialLocalWorkspace();
    const task = data.tasks.find((item) => item.kind === "task")!;
    task.status = "cancelled";
    expect(
      visibleProjectTasks(data.tasks, options("cancelled=hide"), ""),
    ).toContain(task);
    expect(options("cancelled=hide")).not.toHaveProperty("cancelled");
  });
  it("combines task-only status, assignee, priority and search filters", () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find((task) => task.status === "blocked")!;
    expect(
      visibleProjectTasks(
        data.tasks,
        options(
          `status=blocked&assignee=${task.assigneeIds[0]}&priority=${task.priority}`,
        ),
        task.title,
      ),
    ).toEqual([task]);
    expect(
      visibleProjectTasks(
        data.tasks,
        options("status=blocked&assignee=none"),
        "",
      ),
    ).toEqual([]);
    expect(
      visibleProjectTasks(data.tasks, options(), "").every(
        (task) => task.kind === "task",
      ),
    ).toBe(true);
  });
  it("applies the same filters to milestone records only when explicitly requested", () => {
    const data = initialLocalWorkspace();
    const milestone = data.tasks.find((task) => task.kind === "milestone")!;
    const query = options(
      `view=board&status=${milestone.status}&priority=${milestone.priority}`,
    );
    expect(
      visibleProjectTasks(data.tasks, query, milestone.title, "milestone"),
    ).toEqual([milestone]);
    expect(visibleProjectTasks(data.tasks, query, milestone.title)).toEqual([]);
  });
  it("retains completion visibility and orders cards within status by priority", () => {
    const data = initialLocalWorkspace();
    const result = visibleProjectTasks(
      data.tasks,
      options("completed=hide&cancelled=hide&sort=priority"),
      "",
    );
    expect(result.every((task) => task.status !== "done")).toBe(true);
    const ranks = result.map((task) =>
      ["urgent", "high", "normal", "low", "none"].indexOf(task.priority),
    );
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
});

describe("module task scope", () => {
  it("requires both snapshots to agree on Finance projects and partner deliverables", () => {
    const data = initialLocalWorkspace();
    const directory = directoryFixture();
    const project = data.projects.find(item => item.category === "partnership-deliverables")!;
    const row = directory.projects.find(item => item.id === project.id)!;
    const tasks = (key: "deliverables" | "finance") =>
      moduleTaskWorkspace(directory, data, key)!.tasks.filter(item => item.kind === "task");
    const partner = data.tasks.find(item => item.projectId === project.id && item.kind === "task")!;
    expect(tasks("deliverables")).toEqual([partner]);
    directory.projects = [{ ...row, moduleKeys: [] }];
    expect(tasks("deliverables")).toEqual([]);
    directory.projects[0].departments = ["Finance"];
    expect(tasks("finance")).toEqual([]);
    project.departments = ["Finance"];
    expect(tasks("finance")).toEqual([partner]);
    directory.projects[0].departments = ["Management"];
    expect(tasks("finance")).toEqual([]);
  });

  it("uses both current authorizations, counts shared tasks once, and never counts milestones", () => {
    const data = initialLocalWorkspace();
    const directory = directoryFixture();
    const shared = data.tasks.find(item => item.partnerName && item.kind === "task")!;
    data.tasks.push({ ...shared });
    const row = directory.projects.find(project => project.id === shared.projectId)!;
    const crossListed = { ...row, moduleKeys: ["production", "business"] as const };
    directory.projects = [crossListed];
    expect(moduleTaskWorkspace(directory, data, "production")?.tasks).toEqual([]);
    data.projects = [crossListed];
    for (const moduleKey of ["production", "business"] as const) {
      const scope = moduleTaskWorkspace(directory, data, moduleKey)!;
      expect(scope.tasks).toHaveLength(2);
      expect(visibleProjectTasks(scope.tasks, options(), "", "task", scope)).toEqual([shared]);
    }
    const scoped = moduleTaskWorkspace(directory, { ...data, tasks: [] }, "business")!;
    expect(scoped.projects).toHaveLength(1);
    expect(scoped.tasks).toEqual([]);
    expect(moduleTaskWorkspace({ ...directory, projectAccess: false }, data, "business")).toBeNull();
    expect(moduleTaskWorkspace({ ...directory, viewerId: "new" }, data, "business")).toBeNull();
    expect(moduleTaskWorkspace({ ...directory, season: "S28" }, data, "business")).toBeNull();
    expect(moduleTaskWorkspace({ ...directory, projects: [] }, data, "business")?.tasks).toEqual([]);
  });

  it("combines team and project membership with multi-person assignments and removes stale filter IDs", () => {
    const scope = moduleTaskWorkspace(directoryFixture(), initialLocalWorkspace(), "production")!;
    const task = scope.tasks.find(item => item.kind === "task")!;
    task.assigneeIds = scope.members.map(member => member.id);
    for (const team of moduleTeams(scope)) {
      for (const assignee of task.assigneeIds) {
        const query = options(`team=${team.id}&project=${task.projectId}&assignee=${assignee}&status=${task.status}&priority=${task.priority}`);
        expect(visibleProjectTasks(scope.tasks, query, task.title, "task", scope)).toEqual([task]);
      }
    }
    const cleared = cleanModuleFilters(scope, new URLSearchParams("project=old&team=old&assignee=old&view=board"));
    expect(cleared.toString()).toBe("view=board");
    task.assigneeIds = [];
    expect(visibleProjectTasks(scope.tasks, options("assignee=none"), "", "task", scope)).toEqual([task]);
  });

  it("scopes the Production type filter to real tasks and keeps projects, owners and sort order across layouts", () => {
    const scope = moduleTaskWorkspace(directoryFixture(), initialLocalWorkspace(), "production")!;
    const base = scope.tasks.find(item => item.kind === "task")!;
    const fabrication: Task = { ...base, title: "Make bracket", taskType: "manufacturing", status: "todo" };
    const jig = { ...fabrication, id: "jig", title: "Build jig" };
    const legacy = { ...base, id: "legacy", taskType: undefined };
    const tasks: Task[] = [
      fabrication, legacy, jig,
      { ...jig, id: "other", projectId: "outside" },
      { ...jig, id: "colleague", assigneeIds: [] },
      { ...jig, id: "milestone", kind: "milestone" },
      { ...jig, id: "reminder", followUpDealId: "follow-up" },
    ];
    for (const view of ["list", "board"]) {
      const params = new URLSearchParams({ view, type: "manufacturing", sort: "title", project: base.projectId!, assignee: base.assigneeIds[0] });
      expect(visibleProjectTasks(tasks, projectTaskView(params, true), "", "task", scope)).toEqual([jig, fabrication]);
      expect(projectTaskView(params).taskType).toBe("all");
      params.set("type", "general");
      expect(visibleProjectTasks(tasks, projectTaskView(params, true), "", "task", scope)).toEqual([legacy]);
      params.set("type", "unknown");
      expect(projectTaskView(params, true).taskType).toBe("all");
    }
  });

  it("uses seven Oslo calendar dates including today across the daylight saving boundary", () => {
    const scope = moduleTaskWorkspace(directoryFixture(), initialLocalWorkspace(), "production")!;
    const today = osloDate(new Date("2026-03-28T23:15:00Z"));
    expect(today).toBe("2026-03-29");
    const base = scope.tasks.find(item => item.kind === "task")!;
    const tasks: Task[] = ["2026-03-28", today, "2026-04-04", "2026-04-05", null].map((deadline, index) =>
      ({ ...base, id: String(index), deadline, status: "todo" as const }));
    tasks.push({ ...tasks[0], id: "closed", status: "done" });
    const visible = (deadline: string) => visibleProjectTasks(tasks, options("deadline=" + deadline), "", "task", scope, today).map(item => item.id);
    expect(visible("overdue")).toEqual(["0"]);
    expect(visible("week")).toEqual(["1", "2"]);
    expect(visible("none")).toEqual(["4"]);
  });
});
