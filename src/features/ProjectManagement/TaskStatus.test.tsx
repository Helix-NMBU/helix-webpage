// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialLocalWorkspace } from "./local-repository";
import { TaskStatusControl, TaskStatusIcon, type SaveTaskStatus } from "./TaskStatus";
import { STATUS_LABELS, type ProjectWorkspace, type Task, type TaskStatus } from "./types";
const notify = vi.hoisted(() => vi.fn());
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => notify }));

describe("task status menu", () => {
  let root: Root, container: HTMLDivElement;
  const save = vi.fn<SaveTaskStatus>();
  function Harness({ initial, workspace }: { initial: Task; workspace: ProjectWorkspace }) {
    const [task, setTask] = useState(initial);
    return (
      <TaskStatusControl
        task={task}
        workspace={workspace}
        busy={false}
        onSave={async (item, status, blockedReason) => {
          const result = await save(item, status, blockedReason);
          if (result) setTask({ ...item, status, blockedReason, revision: item.revision + 1 });
          return result;
        }}
      />
    );
  }
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    notify.mockReset();
    save.mockReset().mockResolvedValue(true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });
  async function open(status: TaskStatus = "todo", workspace = initialLocalWorkspace()) {
    const task = {
      ...workspace.tasks[1],
      status,
      blockedReason: status === "blocked" ? "Supplier confirmation needed" : "",
    };
    await act(async () => root.render(<Harness initial={task} workspace={workspace} />));
    return task;
  }
  async function menu() {
    await act(async () => container.querySelector<HTMLButtonElement>("button")!.click());
  }
  async function choose(label: string) {
    await act(async () =>
      document.querySelector<HTMLElement>(`[role="option"][aria-label="${label}"]`)!.click(),
    );
  }
  async function reason(value: string) {
    const field = document.querySelector<HTMLTextAreaElement>('[aria-label="Blocked reason"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
        field,
        value,
      );
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  async function submit() {
    await act(async () =>
      document
        .querySelector<HTMLFormElement>("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
    );
  }
  it("offers exactly the five workflow statuses with the current one checked", async () => {
    await open();
    await menu();
    expect(
      [...document.querySelectorAll('[role="option"]')].map((item) =>
        item.getAttribute("aria-label"),
      ),
    ).toEqual(["Backlog", "Todo", "In progress", "Done", "Blocked"]);
    expect(
      document.querySelector('[role="option"][aria-label="Todo"] .tabler-icon-check'),
    ).not.toBeNull();
    expect(document.querySelector('[role="option"][aria-label="Cancelled"]')).toBeNull();
  });
  it.each(["backlog", "todo", "in_progress", "done"] as const)(
    "changes a task to %s and clears a previous blocking reason",
    async (status) => {
      const task = await open("blocked");
      await menu();
      await choose(STATUS_LABELS[status]);
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ id: task.id, revision: 1 }),
        status,
        "",
      );
      expect(container.querySelector(`[data-task-status="${status}"]`)).not.toBeNull();
      expect(document.querySelector('[role="listbox"]')).toBeNull();
    },
  );
  it("requires a blocking reason and retains it after a failed save for retry", async () => {
    save.mockResolvedValueOnce(false);
    await open();
    await menu();
    await choose("Blocked");
    await submit();
    expect(save).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalled();
    await reason("  Waiting for material delivery  ");
    await submit();
    expect(save).toHaveBeenLastCalledWith(
      expect.anything(),
      "blocked",
      "Waiting for material delivery",
    );
    expect(
      document.querySelector<HTMLTextAreaElement>('[aria-label="Blocked reason"]')?.value,
    ).toBe("  Waiting for material delivery  ");
    await submit();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0].revision).toBe(1);
    expect(container.querySelector('[data-task-status="blocked"]')).not.toBeNull();
  });
  it("shows the latest saved reason and requires review before applying an inline draft to a new revision", async () => {
    const workspace = initialLocalWorkspace();
    const task = workspace.tasks.find(item => item.status === "blocked")!;
    const render = (current: Task) => act(async () => root.render(
      <TaskStatusControl task={current} workspace={workspace} busy={false} onSave={save} />,
    ));
    await render(task);
    await menu();
    await choose("Blocked");
    await reason("Waiting for the jig");
    save.mockResolvedValueOnce(false);
    await submit();
    const next = { ...task, revision: task.revision + 1, blockedReason: "Awaiting a new drawing" };
    await render(next);
    expect(document.querySelector('[data-slot="popover-content"]')?.textContent).toContain(next.blockedReason);
    expect(document.querySelector<HTMLTextAreaElement>('[aria-label="Blocked reason"]')?.value).toBe("Waiting for the jig");
    await submit();
    expect(save).toHaveBeenCalledOnce();
    await act(async () => document.querySelector<HTMLButtonElement>('[role="checkbox"]')!.click());
    await submit();
    expect(save).toHaveBeenLastCalledWith(next, "blocked", "Waiting for the jig");
    await menu();
    await choose("Blocked");
    expect(document.querySelector('[role="checkbox"]')).toBeNull();
    expect(document.querySelector<HTMLTextAreaElement>('[aria-label="Blocked reason"]')?.value).toBe(next.blockedReason);
  });
  it.each(["viewer", "season", "task", "permission"])("dismisses the inline reason when the %s changes", async change => {
    const workspace = initialLocalWorkspace();
    const task = workspace.tasks.find(item => item.status === "blocked")!;
    const render = (current: Task, data: ProjectWorkspace) => act(async () => root.render(
      <TaskStatusControl task={current} workspace={data} busy={false} onSave={save} />,
    ));
    await render(task, workspace);
    await menu();
    await choose("Blocked");
    await reason("Private draft");
    if (change === "viewer") await render(task, { ...workspace, viewerId: "new-viewer" });
    if (change === "season") await render({ ...task, season: "S28" }, { ...workspace, season: "S28" });
    if (change === "task") await render({ ...task, id: "new-task" }, workspace);
    if (change === "permission") {
      await render({ ...task, assigneeIds: [] }, { ...workspace, canManage: false, departments: [] });
      expect(container.querySelector<HTMLButtonElement>("button")?.disabled).toBe(true);
    }
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
  it("does not send another write when the current status is selected", async () => {
    await open("in_progress");
    await menu();
    await choose("In progress");
    expect(save).not.toHaveBeenCalled();
  });
  it("filters statuses through the search field", async () => {
    await open();
    await menu();
    const field = document.querySelector<HTMLInputElement>('[aria-label="Find task status"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        field,
        "back",
      );
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(
      [...document.querySelectorAll('[role="option"]')].map((item) =>
        item.getAttribute("aria-label"),
      ),
    ).toEqual(["Backlog"]);
    await choose("Backlog");
    expect(save).toHaveBeenCalledWith(expect.anything(), "backlog", "");
  });
  it("disables edits without management, area Lead or assignment permissions", async () => {
    const data = initialLocalWorkspace();
    data.canManage = false;
    data.taskLeadCategories = [];
    data.viewerId = "someone-else";
    await open("todo", data);
    expect(container.querySelector<HTMLButtonElement>("button")?.disabled).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });
  it("keeps the menu pending and prevents duplicate writes", async () => {
    let resolve!: (saved: boolean) => void;
    save.mockImplementation(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    );
    await open();
    await menu();
    await choose("Done");
    expect(container.querySelector<HTMLButtonElement>("button")?.disabled).toBe(true);
    await choose("Done");
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => resolve(true));
    expect(container.querySelector('[data-task-status="done"]')).not.toBeNull();
  });
  it("uses the requested icon families and Linear's ring with a half disc for In progress", async () => {
    await act(async () =>
      root.render(
        <>
          {(["backlog", "todo", "in_progress", "done", "blocked"] as const).map((status) => (
            <TaskStatusIcon key={status} status={status} />
          ))}
        </>,
      ),
    );
    const classes = ["circle-dotted", "circle", null, "circle-check", "circle-minus"];
    expect(
      [...container.querySelectorAll("svg")].map((icon, index) =>
        classes[index] ? icon.classList.contains(`tabler-icon-${classes[index]}`) : icon.dataset.taskStatus === "in_progress",
      ),
    ).toEqual(Array(5).fill(true));
    expect(
      container
        .querySelector('[data-task-status="in_progress"] path[fill="currentColor"]')
        ?.getAttribute("d"),
    ).toBe("M7 3a4 4 0 0 1 0 8Z");
  });
});
