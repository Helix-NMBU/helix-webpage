// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { initialLocalWorkspace } from "../ProjectManagement/local-repository";
import { directoryFixture } from "./fixtures.test-support";
import { filterTasks, memberWork, taskFields, taskGroups } from "./profile-view";

describe("member profiles", () => {
  const work = initialLocalWorkspace();
  const directory = directoryFixture();
  const member = directory.members[1].id;
  const task = work.tasks.find((t) => t.kind === "task")!;
  const assigned = { ...task, assigneeIds: [member, directory.viewerId], creatorId: null };
  const created = { ...task, id: "created", creatorId: member, assigneeIds: [] };

  it("separates assigned and authored tasks, excluding milestones", () => {
    const scope = memberWork(
      directory,
      [
        assigned,
        created,
        { ...created, kind: "milestone" },
      ],
      member,
    );
    expect(scope.assigned).toEqual([assigned]);
    expect(scope.created).toEqual([created]);
    expect(scope.projects.map((p) => p.id)).toContain(assigned.projectId);
  });

  it("combines title, assignee and status filters and retains unknown creators when grouping", () => {
    const tasks = [assigned, created];
    const filters = new URLSearchParams({
      search: task.title.toUpperCase(),
      assignee: member,
      status: task.status,
    });
    expect(filterTasks(tasks, filters)).toEqual([assigned]);
    filters.set("search", "unmatched");
    expect(filterTasks(tasks, filters)).toEqual([]);
    const fields = taskFields(directory, tasks);
    expect(taskGroups(tasks, fields, "creator").map((g) => g.tasks)).toEqual([[created], [assigned]]);
    expect(taskGroups(tasks, fields, "constructor")[0].tasks).toEqual(tasks);
  });
});
