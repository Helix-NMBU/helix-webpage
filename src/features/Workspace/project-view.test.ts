import { describe, expect, it } from "vitest";
import { directoryFixture } from "./fixtures.test-support";
import { acceptsProject, moduleProjects, projectGroupChanges, projectGroups, projectView, projectVisibility, visibleProjectParams, visibleProjects } from "./project-view";
import { milestonePositions, offscreenProject, timelinePointerDate, timelinePointerPosition, timelineRange, timelineTicks } from "./ProjectTimeline";

describe("project views", () => {
  it("removes private filters after access loss without discarding layout or public group state", () => {
    const data = directoryFixture();
    const params = new URLSearchParams({
      department: data.departments[0].id, lead: data.members[0].id,
      search: "private", view: "list", group: "status", collapsed: "done,private",
    });
    expect(visibleProjectParams(params, { ...data, projectAccess: false }).toString())
      .toBe("view=list&group=status&collapsed=done");
    expect(visibleProjectParams(params, { ...data, season: "new" }, projectVisibility(data)).toString())
      .toBe("view=list&group=status&collapsed=done");
    expect(visibleProjectParams(params, { ...data, projects: [] }, projectVisibility(data)).has("search")).toBe(false);
    expect(visibleProjectParams(params, data, projectVisibility(data)).get("search")).toBe("private");
  });

  it("checks collapsed team names and lead IDs against the current directory", () => {
    const data = directoryFixture();
    const team = data.departments[0];
    for (const [group, value] of [["department", team.name], ["lead", data.members[0].id]]) {
      const params = new URLSearchParams({ group, collapsed: `expired,${value}`, department: team.id, lead: "none" });
      const next = visibleProjectParams(params, data);
      expect(next.get("collapsed")).toBe(value);
      expect(next.get("department")).toBe(team.id);
      expect(next.get("lead")).toBe("none");
      expect(visibleProjectParams(params, { ...data, members: [], departments: [] }).has("collapsed")).toBe(false);
    }
  });

  it.each(["list", "board", "timeline"])("scopes %s before filters and counts shared projects once", view => {
    const data = directoryFixture();
    const shared = data.projects[0];
    data.projects = [
      { ...shared, moduleKeys: ["production", "business"] },
      { ...shared, moduleKeys: ["production", "business"] },
      { ...shared, id: "excluded", moduleKeys: [] },
      { ...shared, id: "included", name: "Business plan", category: "operations", moduleKeys: ["business"] },
      { ...shared, id: "other-season", season: "S26" },
    ];
    data.season = "S27";
    const business = moduleProjects(data, "business");
    const production = moduleProjects(data, "production");
    const options = projectView(new URLSearchParams({ view, group: "department", module: "business" }));
    expect(visibleProjects(business, options, "plan").map(p => p.id)).toEqual(["included"]);
    expect(visibleProjects(business, options, "")).toHaveLength(2);
    expect(visibleProjects(production, options, "plan")).toEqual([]);
    const cleared = visibleProjects(production, options, "");
    expect(cleared.map(p => p.id)).toEqual([shared.id]);
    const area = projectView(new URLSearchParams({ view, area: "production" }));
    expect(visibleProjects({ ...data, projects: business.projects }, area, "").map(p => p.id)).toEqual([shared.id]);
    expect(projectView(new URLSearchParams({ area: "unknown" })).area).toBe("all");
    const groups = projectGroups(cleared, production, options.group, undefined, view === "board");
    expect(groups.flatMap(group => group.projects.map(p => p.id))).toEqual([shared.id, shared.id]);
    expect(moduleProjects({ ...data, projectAccess: false }, "business").projects).toEqual([]);
    expect(data.projects).toHaveLength(5);
  });

  it("keeps the pointer guide at the project column edge when hovering the project area", () => {
    expect(timelinePointerPosition(100, 304)).toBe(304);
    expect(timelinePointerPosition(450, 304)).toBe(450);
  });
  it("maps the hover guide to the date under it, including when scrolled", () => {
    expect(timelinePointerDate("2026-10-01", "2026-11-01", 10, 100, 300, 50)).toBe("2026-10-06");
    expect(timelinePointerDate("2026-10-01", "2026-11-01", 10, 350, 300, 50)).toBe("2026-10-11");
    expect(timelinePointerDate("2026-10-01", "2026-11-01", 10, 900, 300, 50)).toBe("2026-10-31");
  });
  it("keeps every nearby milestone individually accessible in the same lane", () => {
    const milestones = [{ id: "a", title: "First", deadline: "2026-10-01", priority: "normal" as const }, { id: "b", title: "Second", deadline: "2026-10-02", priority: "normal" as const }, { id: "c", title: "Third", deadline: "2026-11-01", priority: "normal" as const }, { id: "d", title: "Undated", deadline: null, priority: "normal" as const }];
    const positions = milestonePositions(milestones, date => (Date.parse(date) - Date.parse("2026-10-01")) / 86400000 * 3);
    expect(positions.map(item => [item.milestone.id, item.position])).toEqual([["a", 0], ["b", 4], ["c", 93]]);
  });
  it("keeps milestones on the same date individually addressable in a compact stack", () => {
    const milestones = ["a", "b", "c"].map(id => ({ id, title: id, deadline: "2026-10-01", priority: "normal" as const }));
    expect(milestonePositions(milestones, () => 100).map(item => item.position)).toEqual([100, 104, 108]);
  });
  it("shows progressively more date ticks when zooming in", () => {
    const ticks = (pixelsPerDay: number) => timelineTicks("2026-10-01", "2026-11-01", pixelsPerDay);
    expect(ticks(18)).toHaveLength(31);
    expect(ticks(8).length).toBeGreaterThan(ticks(3).length);
    expect(ticks(3).every(date => date >= "2026-10-01" && date < "2026-11-01")).toBe(true);
  });
  it("identifies projects outside either edge without hiding overlapping or undated projects", () => {
    expect(offscreenProject(10, 20, 30, 100)).toBe("left");
    expect(offscreenProject(120, 150, 30, 100)).toBe("right");
    expect(offscreenProject(20, 50, 30, 100)).toBeNull();
    expect(offscreenProject(null, 20, 30, 100)).toBe("left");
    expect(offscreenProject(null, null, 30, 100)).toBeNull();
  });
  it("combines department, co-Lead, priority, completion and text filters", () => {
    const data = directoryFixture();
    const project = data.projects[0];
    project.leadIds = data.members.map(member => member.id); project.priority = "high"; project.done = project.total;
    const params = new URLSearchParams({ department: data.departments.find(item => project.departments.includes(item.name))!.id, lead: data.members[1].id, priority: "high", completion: "completed" });
    expect(visibleProjects(data, projectView(params), "chassis").map(item => item.id)).toEqual([project.id]);
    params.set("completion", "open");
    expect(visibleProjects(data, projectView(params), "chassis")).toEqual([]);
  });
  it("hides projects marked done even when they have no tasks, in all layouts", () => {
    const data = directoryFixture();
    const [closed, active] = data.projects;
    data.projects = [
      { ...closed, status: "done", total: 0, done: 0 },
      { ...active, status: "in_progress", total: 2, done: 1 },
    ];
    for (const view of ["list", "board", "timeline"]) {
      const params = new URLSearchParams({ view, completion: "open" });
      expect(visibleProjects(data, projectView(params), "").map(project => project.id)).toEqual([active.id]);
      params.set("completion", "completed");
      expect(visibleProjects(data, projectView(params), "").map(project => project.id)).toEqual([closed.id]);
    }
  });
  it("distinguishes undated, unassigned and empty projects and sorts missing dates last", () => {
    const data = directoryFixture();
    data.projects = data.projects.slice(0, 2);
    data.projects[0] = { ...data.projects[0], deadline: null, leadIds: [], total: 0, done: 0 };
    data.projects[1].deadline = "2026-11-01";
    expect(visibleProjects(data, projectView(new URLSearchParams()), "").map(item => item.id)).toEqual([data.projects[1].id, data.projects[0].id]);
    expect(visibleProjects(data, projectView(new URLSearchParams("lead=none&completion=empty")), "").map(item => item.id)).toEqual([data.projects[0].id]);
  });
  it("defaults to a compact list and groups the board by actual workflow status", () => {
    const data = directoryFixture();
    const [first, second] = data.projects;
    expect(projectView(new URLSearchParams()).columns).not.toContain("start");
    expect(projectView(new URLSearchParams("columns=start")).columns).toEqual(["start"]);
    const options = projectView(new URLSearchParams("view=board"));
    expect(options.group).toBe("status");
    const groups = projectGroups([{ ...first, status: "blocked" }, { ...second, status: "todo" }], data, options.group);
    expect(groups.map(group => [group.id, group.projects[0].id])).toEqual([["todo", second.id], ["blocked", first.id]]);
  });
  it("combines status and target filters without marking closed work overdue", () => {
    const data = directoryFixture();
    const project = data.projects[0];
    data.projects = [
      { ...project, id: "late", deadline: "2026-11-01", status: "blocked" },
      { ...project, id: "closed", deadline: "2026-11-01", status: "done" },
      { ...project, id: "today", deadline: "2026-11-02", status: "todo" },
      { ...project, id: "week", deadline: "2026-11-09", status: "blocked" },
      { ...project, id: "later", deadline: "2026-11-10" },
      { ...project, id: "undated", deadline: null },
    ];
    const ids = (params: string) => visibleProjects(data, projectView(new URLSearchParams(params)), "", "2026-11-02").map(item => item.id);
    expect(ids("due=overdue")).toEqual(["late"]);
    expect(ids("due=week")).toEqual(["today", "week"]);
    expect(ids("due=week&status=blocked")).toEqual(["week"]);
    expect(ids("due=none")).toEqual(["undated"]);
    expect(ids("direction=desc").slice(-1)).toEqual(["undated"]);
  });
  it("sorts task counts numerically and distinguishes zero progress from missing progress", () => {
    const data = directoryFixture();
    const project = data.projects[0];
    data.projects = [
      { ...project, id: "large", done: 1, total: 10 },
      { ...project, id: "small", done: 0, total: 2 },
      { ...project, id: "empty", done: 0, total: 0 },
    ];
    const ids = (params: string) => visibleProjects(data, projectView(new URLSearchParams(params)), "").map(item => item.id);
    expect(ids("sort=tasks")).toEqual(["empty", "small", "large"]);
    expect(ids("sort=tasks&direction=desc")).toEqual(["large", "small", "empty"]);
    expect(ids("sort=progress&direction=asc")).toEqual(["small", "large", "empty"]);
  });
  it("defaults to department grouping in the timeline and honors a saved grouping choice", () => {
    expect(projectView(new URLSearchParams()).group).toBe("none");
    const params = new URLSearchParams({ view: "timeline" });
    expect(projectView(params).group).toBe("department");
    params.set("group", "none");
    expect(projectView(params).group).toBe("none");
    params.set("group", "lead");
    expect(projectView(params).group).toBe("lead");
  });
  it("places a shared project in each participating department or Lead group", () => {
    const data = directoryFixture(); const project = data.projects[0]; project.leadIds = data.members.map(member => member.id);
    expect(projectGroups([project], data, "department").map(group => group.name).sort()).toEqual([...project.departments].sort());
    expect(projectGroups([project], data, "lead").map(group => group.name).sort()).toEqual(data.members.map(member => member.name).sort());
  });
  it("includes overdue and distant targets and milestones in the calendar domain", () => {
    const project = directoryFixture().projects[0]; project.deadline = "2027-08-31";
    project.milestones = [{ id: "past", title: "Past milestone", deadline: "2025-12-01", priority: "normal" }];
    const range = timelineRange([project], "2026-10-27");
    expect(range.start < "2025-12-01").toBe(true); expect(range.end > "2027-08-31").toBe(true);
    expect(range.months).toContain("2026-01-01"); expect(range.months).toContain("2027-09-01");
  });
  it("includes the project start in the calendar even before every milestone", () => {
    const project = { ...directoryFixture().projects[0], startDate:"2025-01-01", deadline:"2026-12-01" };
    expect(timelineRange([project], "2026-10-27").start < "2025-01-01").toBe(true);
  });
  it("keeps an undated project undated and uses a finite calendar window", () => {
    const project = { ...directoryFixture().projects[0], startDate: null, deadline: null, milestones: [] };
    const range = timelineRange([project], "2026-10-27");
    expect(range.start < "2024-01-01").toBe(true); expect(range.end > "2029-01-01").toBe(true);
    expect(range.months.length).toBeLessThan(80);
    expect(project.deadline).toBeNull();
    expect(projectView(new URLSearchParams("columns=&view=timeline")).columns).toEqual([]);
  });

  it("accepts No priority as a group, but not a missing lead or department", () => {
    expect(acceptsProject("none", "priority")).toBe(true);
    expect(projectGroupChanges("priority", "none")).toEqual({ priority: "none" });
    expect(acceptsProject("none", "lead")).toBe(false);
    expect(acceptsProject("none", "department")).toBe(false);
  });
});
