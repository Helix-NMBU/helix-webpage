// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { boardAssignmentMutation, boardPropertyMutation, TaskBoard } from "./TaskBoard";
import { PortalContainerContext } from "@libs/components/ui/portal-container";
import { dragBoardCard } from "@libs/components/ui/board-transfer.test-support";
import { initialLocalWorkspace } from "./local-repository";
import type { ProjectWorkspace } from "./types";
const notify = vi.hoisted(() => vi.fn());
vi.mock("../MemberPlatform/MemberNotifications", () => ({
  useNotify: () => notify,
}));
describe("shared task board", () => {
  let root: Root, container: HTMLDivElement;
  const onOpen = vi.fn(),
    onSave = vi.fn().mockResolvedValue(true),
    onSaveAssignees = vi.fn().mockResolvedValue(true),
    onSaveProperties = vi.fn().mockResolvedValue(true);
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    onOpen.mockClear();
    onSave.mockReset().mockResolvedValue(true);
    onSaveAssignees.mockReset().mockResolvedValue(true);
    onSaveProperties.mockReset().mockResolvedValue(true);
    notify.mockReset();
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });
  async function render(
    data = initialLocalWorkspace(),
    columns: ("milestone" | "assignee" | "deadline" | "priority")[] = [
      "milestone",
      "assignee",
      "deadline",
      "priority",
    ],
    busy = false,
    kind: "task" | "milestone" = "task",
  ) {
    await act(async () =>
      root.render(
        <MemoryRouter><TooltipProvider>
          <PortalContainerContext.Provider value={document.body}>
            <TaskBoard
              tasks={data.tasks}
              kind={kind}
              workspace={data}
              busy={busy}
              columns={columns}
              onOpen={onOpen}
              onStatusChange={onSave}
              onSaveAssignees={onSaveAssignees}
              onSaveProperties={onSaveProperties}
            />
          </PortalContainerContext.Provider>
        </TooltipProvider></MemoryRouter>,
      ),
    );
  }
  it("keeps board columns fixed in width", async () => {
    await render();
    for (const column of container.querySelectorAll('section[aria-label$=" column"]')) {
      expect(column.className).toContain("w-[22rem]");
      expect(column.className).toContain("flex-none");
    }
  });
  it("assigns an unassigned task from its card and leaves a failed selection open", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(item => item.kind === "task")!;
    task.assigneeIds = [];
    await render(data);
    await act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="Assign ${task.title}"]`)!.click());
    await act(async () => document.querySelector<HTMLButtonElement>(`[aria-label="Assign ${data.members[0].name}"]`)!.click());
    onSaveAssignees.mockResolvedValueOnce(false);
    const save = () => [...document.querySelectorAll<HTMLButtonElement>('[data-slot="popover-content"] button')].find(button => button.textContent === "Save assignees")!;
    await act(async () => save().click());
    expect(onSaveAssignees).toHaveBeenCalledWith(task, [data.members[0].id]);
    expect(save()).toBeTruthy();
    await act(async () => save().click());
    expect(onSaveAssignees).toHaveBeenCalledTimes(2);
    expect(onOpen).not.toHaveBeenCalled();
  });
  it("keeps assignment choices through a conflict and shows current saved avatars after dismissal", async () => {
    const data = initialLocalWorkspace();
    const [first, second] = data.members;
    const task = { ...data.tasks.find(item => item.kind === "task")!, assigneeIds: [first.id] };
    await render({ ...data, tasks: [task] });
    const trigger = () => container.querySelector<HTMLButtonElement>(`[aria-label="Assign ${task.title}"]`)!;
    const save = () => [...document.querySelectorAll<HTMLButtonElement>('[data-slot="popover-content"] button')]
      .find(button => button.textContent === "Save assignees")!;
    await act(async () => trigger().click());
    await act(async () => document.querySelector<HTMLButtonElement>(`[aria-label="Assign ${second.name}"]`)!.click());
    onSaveAssignees.mockResolvedValueOnce(false);
    await act(async () => save().click());
    const latest: typeof task = {
      ...task, revision: task.revision + 1, assigneeIds: [second.id],
      status: task.status === "blocked" ? "todo" : "blocked",
    };
    await render({ ...data, tasks: [latest] });
    expect(document.querySelector('[data-slot="popover-content"]')?.textContent).toContain("Assigned to " + second.name);
    expect(document.querySelector(`[aria-label="Assign ${first.name}"]`)?.getAttribute("aria-checked")).toBe("true");
    expect(save().disabled).toBe(true);
    expect(onSaveAssignees).toHaveBeenCalledOnce();
    const review = document.querySelector<HTMLButtonElement>('[role="checkbox"]:not([aria-label])')!;
    expect(document.activeElement).toBe(review);
    await act(async () => review.click());
    await act(async () => save().click());
    expect(onSaveAssignees).toHaveBeenLastCalledWith(latest, [first.id, second.id]);
    expect(trigger().querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Assigned to " + second.name);
    await render({ ...data, tasks: [{ ...latest, revision: latest.revision + 1, assigneeIds: [first.id] }] });
    expect(trigger().querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Assigned to " + first.name);
    await act(async () => trigger().click());
    expect(save().disabled).toBe(false);
    await act(async () => document.querySelector<HTMLButtonElement>(`[aria-label="Assign ${second.name}"]`)!.click());
    await render({ ...data, canManage: false, departments: [], tasks: [task] });
    expect(document.querySelector('[aria-label="Task assignees"]')).toBeNull();
    expect(trigger()).toBeNull();
    await render({ ...data, tasks: [latest] });
    expect(document.querySelector('[aria-label="Task assignees"]')).toBeNull();
    await act(async () => trigger().click());
    expect(document.querySelector(`[aria-label="Assign ${first.name}"]`)?.getAttribute("aria-checked")).toBe("false");
  });
  it("shows a non-interactive unassigned indicator without management permission", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(item => item.kind === "task")!;
    task.assigneeIds = [];
    data.canManage = false;
    data.viewerId = "not-a-lead";
    await render(data);
    const card = container.querySelector(`[role="article"][aria-label="${task.title}"]`)!;
    expect(card.querySelector('[role="img"][aria-label="Unassigned"]')).not.toBeNull();
    expect(card.querySelector(`[aria-label="Assign ${task.title}"]`)).toBeNull();
  });
  it("offers an action to organize an unassigned legacy task before saving", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(item => item.kind === "task")!;
    task.assigneeIds = [];
    task.milestoneId = null;
    await render(data);
    await act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="Assign ${task.title}"]`)!.click());
    await act(async () => document.querySelector<HTMLButtonElement>(`[aria-label="Assign ${data.members[0].name}"]`)!.click());
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>('[data-slot="popover-content"] button')].find(button => button.textContent === "Save assignees")!.click());
    expect(onSaveAssignees).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith("Organize this task first", expect.any(String), expect.objectContaining({ action: expect.objectContaining({ label: "Open task" }) }));
    notify.mock.calls[notify.mock.calls.length - 1][2].action.onClick();
    expect(onOpen).toHaveBeenCalledWith(task);
  });
  it("uses the correct mutation and revision for tasks and milestones", () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(item => item.kind === "task")!;
    const milestone = data.tasks.find(item => item.kind === "milestone")!;
    expect(boardAssignmentMutation(task, ["member"])).toMatchObject({ action: "save_task", id: task.id, expectedRevision: task.revision, task: { assigneeIds: ["member"] } });
    expect(boardAssignmentMutation(milestone, ["member"])).toEqual({ action: "update_milestone", id: milestone.id, expectedRevision: milestone.revision, changes: { assigneeIds: ["member"] } });
    expect(boardPropertyMutation(task, { priority: "high", milestoneId: "another" })).toMatchObject({ action: "save_task", expectedRevision: task.revision, task: { priority: "high", milestoneId: "another" } });
    expect(boardPropertyMutation(milestone, { deadline: "2026-12-01" })).toEqual({ action: "update_milestone", id: milestone.id, expectedRevision: milestone.revision, changes: { deadline: "2026-12-01" } });
    expect(() => boardPropertyMutation(milestone, { milestoneId: "another" })).toThrow();
  });
  it("allows editing assignees already present on a task", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(item => item.kind === "task" && item.assigneeIds.length > 0)!;
    await render(data);
    await act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="Assign ${task.title}"]`)!.click());
    expect(document.querySelector('[aria-label="Task assignees"]')).not.toBeNull();
  });
  it("provides editable priority and deadline controls and a milestone link for managers", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(item => item.kind === "task")!;
    await render(data);
    const card = container.querySelector(`[role="article"][aria-label="${task.title}"]`)!;
    expect(card.querySelector(`[aria-label="Change priority for ${task.title}"]`)).not.toBeNull();
    expect(card.querySelector(`[aria-label="Change target date for ${task.title}"]`)).not.toBeNull();
    expect(card.querySelector(`[aria-label="Change milestone for ${task.title}"]`)).toBeNull();
    expect(card.querySelector('a[aria-label^="Open milestone "]')).not.toBeNull();
  });
  it("assigns milestone leads through the same board control", async () => {
    const data = initialLocalWorkspace();
    const milestone = data.tasks.find(item => item.kind === "milestone")!;
    milestone.assigneeIds = [];
    await render(data, ["assignee"], false, "milestone");
    await act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="Assign leads to ${milestone.title}"]`)!.click());
    await act(async () => document.querySelector<HTMLButtonElement>(`[aria-label="Assign ${data.members[0].name} as lead"]`)!.click());
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>('[data-slot="popover-content"] button')].find(button => button.textContent === "Save leads")!.click());
    expect(onSaveAssignees).toHaveBeenCalledWith(milestone, [data.members[0].id]);
  });
  async function dropTask(title: string, status: string) {
    const card = container.querySelector(`[role="article"][aria-label="${title}"]`)!;
    const target = container.querySelector(`[aria-label="${status} column"]`)!;
    await dragBoardCard(card, target);
  }
  async function fillReason(value: string) {
    const field = document.querySelector<HTMLTextAreaElement>(
      '[aria-label="Blocked reason"]',
    )!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  async function submitReason() {
    await act(async () =>
      document
        .querySelector("form")!
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
  }
  it("changes a dragged task through the existing save and clears its previous blocking reason", async () => {
    const data = initialLocalWorkspace();
    await render(data);
    const task = data.tasks.find((task) => task.status === "blocked")!;
    expect(
      container
        .querySelector(`[role="article"][aria-label="${task.title}"]`)
        ?.hasAttribute("data-movable"),
    ).toBe(true);
    await dropTask(task.title, "In progress");
    expect(onSave).toHaveBeenCalledWith(task, "in_progress", "");
    expect(onOpen).not.toHaveBeenCalled();
  });
  it("requires a blocked reason, retains it after failure and saves only after confirmation", async () => {
    const data = initialLocalWorkspace();
    await render(data);
    const task = data.tasks.find(
      (task) => task.kind === "task" && task.status === "todo",
    )!;
    onSave.mockResolvedValueOnce(false);
    await dropTask(task.title, "Blocked");
    expect(onSave).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Move task to Blocked",
    );
    expect(
      container.querySelector(
        `[aria-label="Todo column"] [role="article"][aria-label="${task.title}"]`,
      ),
    ).not.toBeNull();
    await fillReason("  ");
    await submitReason();
    expect(onSave).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalled();
    await fillReason("  Waiting for material approval  ");
    await submitReason();
    expect(onSave).toHaveBeenLastCalledWith(
      task,
      "blocked",
      "Waiting for material approval",
    );
    expect(
      document.querySelector<HTMLTextAreaElement>(
        '[aria-label="Blocked reason"]',
      )?.value,
    ).toBe("  Waiting for material approval  ");
    await submitReason();
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("preserves the reason after an authorized reload and requires review for each changed revision", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(item => item.kind === "task" && item.status === "todo")!;
    await render(data);
    await dropTask(task.title, "Blocked");
    await fillReason("Waiting for corrected drawing");
    onSave.mockResolvedValueOnce(false);
    await submitReason();
    const latest = { ...task, revision: 2, title: "Newer task" };
    await render({ ...data, tasks: [latest] });
    expect(document.querySelector<HTMLTextAreaElement>('[aria-label="Blocked reason"]')?.value).toBe("Waiting for corrected drawing");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Newer task");
    await submitReason();
    expect(onSave).toHaveBeenCalledOnce();
    const confirm = () => act(async () => document.querySelector<HTMLButtonElement>('[role="dialog"] [role="checkbox"]')!.click());
    await confirm();
    const newest = { ...latest, revision: 3 };
    await render({ ...data, tasks: [newest] });
    await submitReason();
    expect(onSave).toHaveBeenCalledOnce();
    await confirm();
    await submitReason();
    expect(onSave).toHaveBeenLastCalledWith(newest, "blocked", "Waiting for corrected drawing");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("discards a pending blocked move when the task leaves the authorized board", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(item => item.kind === "task" && item.status === "todo")!;
    await render(data);
    await dropTask(task.title, "Blocked");
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    await render({ ...data, tasks: data.tasks.filter(item => item.id !== task.id) });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).not.toContain(task.title);
    await render(data);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });
  it("cancels a blocked drop without changing the task", async () => {
    const data = initialLocalWorkspace();
    await render(data);
    const task = data.tasks.find(
      (task) => task.kind === "task" && task.status === "todo",
    )!;
    await dropTask(task.title, "Blocked");
    await act(async () =>
      [
        ...document.querySelectorAll<HTMLButtonElement>(
          '[role="dialog"] button',
        ),
      ]
        .find((button) => button.textContent === "Cancel")!
        .click(),
    );
    expect(onSave).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("ignores external drops, same-column moves and drops into legacy Cancelled", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find(
      (task) => task.kind === "task" && task.status === "todo",
    )!;
    data.tasks.find(
      (task) => task.kind === "task" && task.status === "done",
    )!.status = "cancelled";
    await render(data);
    await act(async () => {
      container.querySelector('[aria-label="Done column"]')!.dispatchEvent(
        new Event("drop", { bubbles: true, cancelable: true }),
      );
    });
    await dropTask(task.title, "Todo");
    await dropTask(task.title, "Cancelled");
    expect(onSave).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("prevents duplicate drops while saving and suppresses clicks after a drag", async () => {
    let finish!: (value: boolean) => void;
    onSave.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          finish = resolve;
        }),
    );
    const data = initialLocalWorkspace();
    await render(data);
    const task = data.tasks.find(
      (task) => task.kind === "task" && task.status === "todo",
    )!;
    await dropTask(task.title, "Done");
    await dropTask(task.title, "In progress");
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () =>
      [
        ...container.querySelectorAll<HTMLButtonElement>(
          '[role="article"] button',
        ),
      ]
        .find((button) => button.textContent === task.title)!
        .click(),
    );
    expect(onOpen).not.toHaveBeenCalled();
    await act(async () => finish(false));
    expect(
      container.querySelector(
        `[aria-label="Todo column"] [role="article"][aria-label="${task.title}"]`,
      ),
    ).not.toBeNull();
  });
  it("does not start drags for readers or while loading", async () => {
    const data = initialLocalWorkspace();
    const task = data.tasks.find((task) => task.kind === "task")!;
    data.canManage = false;
    data.taskLeadCategories = [];
    data.viewerId = "reader";
    await render(data);
    expect(
      container
        .querySelector(`[role="article"][aria-label="${task.title}"]`)
        ?.hasAttribute("data-movable"),
    ).toBe(false);
    await dropTask(task.title, "Backlog");
    expect(onSave).not.toHaveBeenCalled();
    data.canManage = true;
    await render(data, [], true);
    await dropTask(task.title, "Backlog");
    expect(onSave).not.toHaveBeenCalled();
  });
  it("keeps the reason when an unexpected save throws", async () => {
    const data = initialLocalWorkspace();
    await render(data);
    const task = data.tasks.find(
      (task) => task.kind === "task" && task.status === "todo",
    )!;
    onSave.mockRejectedValueOnce(new Error("Connection lost"));
    await dropTask(task.title, "Blocked");
    await fillReason("Supplier is delayed");
    await submitReason();
    expect(
      document.querySelector<HTMLTextAreaElement>(
        '[aria-label="Blocked reason"]',
      )?.value,
    ).toBe("Supplier is delayed");
    expect(notify).toHaveBeenCalledWith(
      "Could not change status",
      "Connection lost",
      expect.objectContaining({ variant: "error" }),
    );
  });
  it("shows five status columns, empty columns and task cards without milestone cards", async () => {
    const data = initialLocalWorkspace();
    await render(data);
    expect(container.querySelectorAll('[aria-label$=" column"]')).toHaveLength(
      5,
    );
    expect(container.querySelectorAll('[role="article"]')).toHaveLength(
      data.tasks.filter((task) => task.kind === "task").length,
    );
    for (const task of data.tasks.filter((task) => task.kind === "milestone"))
      expect(
        container.querySelector(`[role="article"][aria-label="${task.title}"]`),
      ).toBeNull();
    expect(
      container.querySelector('[aria-label="Backlog cards"]')?.textContent,
    ).toContain("No tasks");
    expect(container.querySelector('a[href*="?milestone="]')).not.toBeNull();
  });
  it("shows milestone cards with linked task progress and their own editable status", async () => {
    const data = initialLocalWorkspace();
    const milestone = data.tasks.find(
      (item) => item.kind === "milestone" && item.category === "production",
    )!;
    const child = data.tasks.find(
      (item) => item.kind === "task" && item.milestoneId === milestone.id,
    )!;
    child.status = "done";
    // A malformed cross-project link must not inflate this milestone's count.
    data.tasks.push({
      ...child,
      id: "foreign-task",
      projectId: "another-project",
    });
    const linked = data.tasks.filter(
      (item) =>
        item.kind === "task" &&
        item.milestoneId === milestone.id &&
        item.projectId === milestone.projectId &&
        item.status !== "cancelled",
    );
    await render(data, ["assignee", "deadline"], false, "milestone");
    const card = container.querySelector(
      `[role="article"][aria-label="${milestone.title}"]`,
    )!;
    expect(
      container.querySelector('[aria-label="Milestone board"]'),
    ).not.toBeNull();
    expect(container.querySelectorAll('[role="article"]')).toHaveLength(
      data.tasks.filter((item) => item.kind === "milestone").length,
    );
    expect(
      container.querySelector(`[role="article"][aria-label="${child.title}"]`),
    ).toBeNull();
    const progress = card.querySelector('[role="progressbar"]')!;
    expect(progress.textContent).toBe(
      `${linked.filter((item) => item.status === "done").length}/${linked.length}`,
    );
    expect(progress.getAttribute("aria-valuetext")).toContain(
      `${linked.length} tasks complete`,
    );
    const empty = data.tasks.find(
      (item) =>
        item.kind === "milestone" &&
        !data.tasks.some(
          (child) => child.kind === "task" && child.milestoneId === item.id,
        ),
    )!;
    expect(
      container.querySelector(
        `[role="article"][aria-label="${empty.title}"] [role="progressbar"]`,
      )?.textContent,
    ).toBe("0/0");
    await dropTask(milestone.title, "In progress");
    expect(onSave).toHaveBeenCalledWith(milestone, "in_progress", "");
  });
  it("shows selected priority and milestone badges instead of a project badge", async () => {
    const data = initialLocalWorkspace();
    await render(data, ["priority", "milestone"]);
    const child = data.tasks.find(
      (item) => item.kind === "task" && item.milestoneId,
    )!;
    const card = container.querySelector(
      `[role="article"][aria-label="${child.title}"]`,
    )!;
    expect(card.querySelector("a")?.getAttribute("href")).toContain(
      `?milestone=${child.milestoneId}`,
    );
    expect(card.querySelector('a[aria-label^="Open milestone "]')?.textContent).toContain(
      data.tasks.find((item) => item.id === child.milestoneId)!.title,
    );
    expect(card.querySelector('[aria-label$=" priority"]')).not.toBeNull();
    expect(
      container.querySelector(
        'a[href="/projects/00000000-0000-4000-8000-000000000100"]',
      ),
    ).toBeNull();
  });
  it("opens a card independently from status controls and honors display properties", async () => {
    const data = initialLocalWorkspace();
    await render(data, []);
    const task = data.tasks.find((task) => task.kind === "task")!;
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector('[aria-label$=" priority"]')).toBeNull();
    expect(container.querySelector('[aria-label^="Assigned to"]')).toBeNull();
    const button = [
      ...container.querySelectorAll<HTMLButtonElement>(
        '[role="article"] button',
      ),
    ].find((button) => button.textContent === task.title)!;
    await act(async () => button.click());
    expect(onOpen).toHaveBeenCalledWith(task);
    expect(onSave).not.toHaveBeenCalled();
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          `[aria-label="Change status for ${task.title}"]`,
        )!
        .click(),
    );
    expect(onOpen).toHaveBeenCalledTimes(1);
    await act(async () =>
      document
        .querySelector<HTMLElement>('[role="option"][aria-label="Backlog"]')!
        .click(),
    );
    expect(onSave).toHaveBeenCalledWith(task, "backlog", "");
  });
  it("keeps status updates disabled for readers and preserves legacy cancelled cards", async () => {
    const data: ProjectWorkspace = initialLocalWorkspace();
    data.canManage = false;
    data.taskLeadCategories = [];
    data.viewerId = "reader";
    data.tasks.find((task) => task.kind === "task")!.status = "cancelled";
    await render(data);
    expect(container.querySelectorAll('[aria-label$=" column"]')).toHaveLength(
      6,
    );
    expect(
      [
        ...container.querySelectorAll<HTMLButtonElement>(
          '[aria-label^="Change status for"]',
        ),
      ].every((button) => button.disabled),
    ).toBe(true);
  });
});
