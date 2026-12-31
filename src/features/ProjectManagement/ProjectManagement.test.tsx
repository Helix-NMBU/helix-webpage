// @vitest-environment happy-dom
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overviewColumns, OVERVIEW_PROJECT_COLUMNS } from "./OverviewColumnMenu";
import { FeedbackToaster, MemberErrors } from "../MemberPlatform/MemberNotifications";
import { MemberThemeProvider } from "../MemberPlatform/MemberTheme";
import ProjectManagement from "./ProjectManagement";
import TaskDetailPage from "./TaskDetail";
import { ORGANIZATION_DEPARTMENTS } from "./types";
import { initialLocalWorkspace } from "./local-repository";
import { createProjectRepository, ProjectRequestError } from "./repository";
import { addDays, formatDate, osloDate } from "./model";
import { clearMemberSessionState } from "../MemberPlatform/member-session-state";
import { CvRequestError } from "../MemberCV/repository";

function departmentWorkspace(leadDepartments: string[] = []) {
  const workspace = initialLocalWorkspace();
  return { ...workspace, canManage: false, taskLeadCategories: [], projects: workspace.projects.map(project => ({ ...project, leadIds: [] as string[] })), departments: workspace.departments.map(department => ({ ...department, leadId: leadDepartments.includes(department.name) ? workspace.viewerId : null, memberIds: leadDepartments.includes(department.name) ? [...new Set([...department.memberIds, workspace.viewerId])] : department.memberIds })) };
}



describe("project management interface", () => {
  it("preserves progress for older column selections and allows it to be hidden independently", () => {
    expect(overviewColumns(new URLSearchParams("overviewProjectColumns=status"), "overviewProjectColumns", OVERVIEW_PROJECT_COLUMNS)).toEqual(["status", "progress"]);
    expect(overviewColumns(new URLSearchParams("overviewProjectColumns=status,!progress"), "overviewProjectColumns", OVERVIEW_PROJECT_COLUMNS)).toEqual(["status"]);
    expect(overviewColumns(new URLSearchParams("overviewProjectColumns=progress"), "overviewProjectColumns", OVERVIEW_PROJECT_COLUMNS)).toEqual(["progress"]);
  });
  let root: Root, container: HTMLDivElement;
  const load = vi.fn(), mutate = vi.fn();
  const comments = { comments: vi.fn(), changeComment: vi.fn() };
  beforeEach(() => {
    clearMemberSessionState();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div"); document.body.append(container); root = createRoot(container);
    load.mockReset().mockResolvedValue(initialLocalWorkspace());
    mutate.mockReset().mockResolvedValue(initialLocalWorkspace());
    comments.comments.mockReset().mockResolvedValue([]);
    comments.changeComment.mockReset().mockResolvedValue(undefined);
  });
  afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
  async function changeStatus(title: string, label: string) {
    await act(async()=>document.querySelector<HTMLButtonElement>(`[aria-label="Change status for ${title}"]`)!.click());
    await act(async()=>[...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option=>option.getAttribute('aria-label')===label)!.click());
  }
  async function open(section = "overview", personal = false, query = "") {
    const router = createMemoryRouter([{ path: personal ? "/tasks" : "/season-overview", element: <MemberThemeProvider><MemberErrors><TooltipProvider><ProjectManagement personal={personal} repository={{ load, mutate }} /><FeedbackToaster /></TooltipProvider></MemberErrors></MemberThemeProvider> }, { path: "/project-management/:section", element: <MemberThemeProvider><MemberErrors><ProjectManagement repository={{ load, mutate }} /><FeedbackToaster /></MemberErrors></MemberThemeProvider> }, { path: "/tasks/:taskId", element: <MemberThemeProvider><MemberErrors><TooltipProvider><TaskDetailPage repository={{ load, mutate }} comments={comments} /></TooltipProvider><FeedbackToaster /></MemberErrors></MemberThemeProvider> }], { initialEntries: [personal ? `/tasks${query}` : section === "overview" ? `/season-overview${query}` : `/project-management/${section}${query}`] });
    await act(async () => root.render(<RouterProvider key={`${section}-${personal}`} router={router} />));
    return router;
  }
  const button = (title: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find(element => element.textContent === title)!;
  async function click(title: string) { await act(async () => button(title).click()); }
  async function editTask() { await act(async () => container.querySelector<HTMLButtonElement>('h1 button')!.click()); }
  async function fill(id: string, value: string) {
    const element = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement;
    const prototype = element.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    await act(async () => { Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(element, value); element.dispatchEvent(new Event("input", { bubbles: true })); });
  }
  it("shows only the signed-in member's assignments in My tasks", async () => {
    await open("overview", true);
    expect(container.querySelector("h1")?.textContent).toBe("My tasks");
    expect(container.textContent).toContain("Confirm material delivery");
    expect(container.textContent).not.toContain("Assemble suspension mounts");
    expect(container.textContent).not.toContain("Department progress");
    expect(button("New task")).toBeDefined();
    expect(button("New project")).toBeUndefined();
    expect(container.querySelector('tbody[aria-label="Completed"]')).not.toBeNull();
    expect(container.textContent).not.toContain("Task completion");
  });
  it.each(["list", "board"])("keeps creation guidance out of the populated personal %s for an assignee", async view => {
    load.mockResolvedValue(departmentWorkspace());
    await open("overview", true, "?view=" + view);
    expect(button("New task")).toBeDefined();
    expect(container.textContent).not.toContain("Ask your department lead");
    expect(mutate).not.toHaveBeenCalled();
  });
  it("offers no task creation to a Viewer", async () => {
    const workspace = departmentWorkspace();
    load.mockResolvedValue({ ...workspace, departments: workspace.departments.map(item => ({ ...item, viewerIds: [workspace.viewerId] })) });
    await open("overview", true);
    expect(button("New task")).toBeUndefined();
  });
  it("lets a Member add a task only for themselves", async () => {
    const workspace = departmentWorkspace();
    load.mockResolvedValue(workspace);
    await open("overview", true);
    await click("New task");
    expect(document.getElementById("new-task-assignee")!.closest("button")!.disabled).toBe(true);
    await act(async () => document.querySelector<HTMLElement>('[aria-label="More details"]')!.click());
    expect(document.getElementById("new-task-kind")).toBeNull();
    await fill("new-task-title", "Measure the uprights");
    await click("Create task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", expectedRevision: 0, task: expect.objectContaining({
      title: "Measure the uprights", kind: "task", projectId: workspace.projects[0].id, assigneeIds: [workspace.viewerId],
    }) }));
  });
  it("lets a project Lead assign tasks in their project without department Lead access", async () => {
    const workspace = departmentWorkspace();
    workspace.projects[0].leadIds = [workspace.viewerId];
    load.mockResolvedValue(workspace);
    await open(workspace.projects[0].category);
    await click("New task");
    expect(document.getElementById("new-task-assignee")!.closest("button")!.disabled).toBe(false);
    await act(async () => document.querySelector<HTMLElement>('[aria-label="More details"]')!.click());
    expect(document.getElementById("new-task-kind")).not.toBeNull();
  });
  it("lets a project Lead add tasks only for themselves from My tasks", async () => {
    const workspace = departmentWorkspace();
    workspace.projects[0].leadIds = [workspace.viewerId];
    load.mockResolvedValue(workspace);
    await open("overview", true, `?project=${workspace.projects[0].id}`);
    await click("New task");
    expect(document.getElementById("new-task-assignee")!.closest("button")!.disabled).toBe(true);
    await act(async () => document.querySelector<HTMLElement>('[aria-label="More details"]')!.click());
    expect(document.getElementById("new-task-type")).not.toBeNull();
    expect(document.getElementById("new-task-kind")).toBeNull();
    await fill("new-task-title", "Check the uprights");
    await click("Create task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", task: expect.objectContaining({ kind: "task", assigneeIds: [workspace.viewerId] }) }));
  });
  it("lets an assignee edit the description but no other details", async () => {
    load.mockResolvedValue(departmentWorkspace());
    await open("production");
    await click("Confirm material delivery"); await editTask();
    expect((document.getElementById("task-title") as HTMLInputElement).disabled).toBe(true);
    expect(document.getElementById("task-deadline")!.closest("fieldset")!.disabled).toBe(true);
    await fill("task-description", "Ask for a tracking number");
    await click("Save task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "set_status", status: "blocked", description: "Ask for a tracking number" }));
  });
  it("posts task comments, and keeps the text when posting fails", async () => {
    const workspace = departmentWorkspace();
    load.mockResolvedValue(workspace);
    await open("production");
    await click("Confirm material delivery");
    const task = workspace.tasks.find(item => item.title === "Confirm material delivery")!;
    const input = () => container.querySelector<HTMLTextAreaElement>('[aria-label="Add a comment"]')!;
    input().id = "comment";
    comments.changeComment.mockRejectedValueOnce(new Error("Offline"));
    await fill("comment", "The supplier replied");
    const post = () => act(async () => input().form!.requestSubmit());
    await post();
    expect(input().value).toBe("The supplier replied");
    comments.comments.mockResolvedValue([{ id: "1", authorId: workspace.viewerId, body: "The supplier replied", createdAt: "2026-12-01T10:00:00Z" }]);
    await post();
    expect(comments.changeComment).toHaveBeenLastCalledWith(task.id, { action: "postComment", body: "The supplier replied" });
    expect(input().value).toBe("");
    expect(container.querySelector('section[aria-label="Comments"] article')?.textContent).toContain("The supplier replied");
  });
  it("shows comments read-only to a Viewer", async () => {
    const workspace = departmentWorkspace();
    load.mockResolvedValue({ ...workspace, departments: workspace.departments.map(item => ({ ...item, viewerIds: [workspace.viewerId] })) });
    comments.comments.mockResolvedValue([{ id: "1", authorId: workspace.viewerId, body: "Earlier comment", createdAt: "2026-12-01T10:00:00Z" }]);
    await open("production");
    await click("Confirm material delivery");
    expect(container.textContent).toContain("Earlier comment");
    expect(container.querySelector('[aria-label="Add a comment"]')).toBeNull();
    expect(container.querySelector('[aria-label^="Delete comment"]')).toBeNull();
  });
  it("offers only projects the member can add tasks to and ignores an unauthorized project filter", async () => {
    const workspace = departmentWorkspace(["Business & Marketing"]);
    workspace.departments = workspace.departments.map(item => item.name === "Mechanical & Production" ? { ...item, viewerIds: [workspace.viewerId] } : item);
    load.mockResolvedValue(workspace);
    await open("overview", true, "?view=board&project=" + workspace.projects[0].id);
    await click("New task");
    await act(async () => document.getElementById("new-task-project")!.click());
    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(options.map(item => item.textContent)).not.toContain("Chassis & assembly");
    await act(async () => options.find(item => item.textContent === "Marketing")!.click());
    await fill("new-task-title", "Follow up with the media team");
    await click("Create task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", task: expect.objectContaining({
      projectId: workspace.projects[1].id, category: "marketing", assigneeIds: [workspace.viewerId], deadline: null,
    }) }));
  });
  it("follows the project filter and resets milestone and partner fields on cross-area changes", async () => {
    const workspace = initialLocalWorkspace();
    await open("overview", true, "?project=" + workspace.projects[2].id);
    await click("New task");
    await fill("new-task-partner", "Old partner");
    await fill("new-task-title", "Check shipment");
    await act(async () => document.getElementById("new-task-project")!.click());
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent === "Chassis & assembly")!.click());
    expect(document.getElementById("new-task-partner")).toBeNull();
    await click("Create task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ task: expect.objectContaining({
      title: "Check shipment", category: "production", partnerName: "", projectId: workspace.projects[0].id,
      milestoneId: workspace.tasks.find(item => item.title === "Chassis ready for assembly")!.id,
    }) }));
  });
  it("keeps an unsent task when the composer closes, and discards it on Cancel", async () => {
    const workspace = initialLocalWorkspace();
    const title = () => (document.getElementById("new-task-title") as HTMLTextAreaElement).value;
    const openProject = async (index: number) => {
      await act(async () => root.render(null));
      await open("overview", true, "?project=" + workspace.projects[index].id);
    };
    const close = () => act(async () => document.querySelector<HTMLButtonElement>('[role="dialog"] [data-slot="dialog-close"]')!.click());
    await openProject(0);
    await click("New task"); await fill("new-task-title", "Order brake discs"); await fill("new-task-description", "Two sets");
    await close();
    expect(document.getElementById("new-task-title")).toBeNull();
    // Another project has its own draft.
    await openProject(1);
    await click("New task"); expect(title()).toBe(""); await close();
    await openProject(0);
    await click("New task");
    expect(title()).toBe("Order brake discs");
    expect((document.getElementById("new-task-description") as HTMLTextAreaElement).value).toBe("Two sets");
    await click("Cancel"); await click("New task");
    expect(title()).toBe("");
    // A failed save keeps the draft; a successful one removes it.
    await fill("new-task-title", "Order pads");
    mutate.mockRejectedValueOnce(new ProjectRequestError("Offline", 503));
    await click("Create task"); await close(); await click("New task");
    expect(title()).toBe("Order pads");
    await click("Create task"); await click("New task");
    expect(title()).toBe("");
  });
  it("filters Production and its timeline to production work", async () => {
    await open("production");
    expect(container.textContent).toContain("Confirm material delivery");
    expect(container.textContent).not.toContain("Publish workshop update");
    await act(async () => { button("Timeline").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })); });
    expect(container.textContent).toContain("Scheduled dates come from task deadlines");
    expect(container.textContent).toContain("Chassis ready for assembly");
    expect(container.querySelector('[aria-label="Chassis ready for assembly: 1 of 3 tasks complete, 33%"]')?.getAttribute("aria-valuenow")).toBe("33");
  });
  it("creates a task through the repository and closes the editor on success", async () => {
    await open("marketing"); await click("New task"); await fill("new-task-title", "Publish sponsor interview"); await fill("new-task-description", "Share the approved partner interview with the team.");
    await click("Create task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", expectedRevision: 0, task: expect.objectContaining({ title: "Publish sponsor interview", description: "Share the approved partner interview with the team.", category: "marketing" }) }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("prepares an editable follow-up and only saves the reviewed project task", async () => {
    await open("marketing");
    await click("New task");
    await click("From email");
    await fill("email-excerpt", "call me +47 12345678 about the event");
    await fill("email-sender", "Seal");
    await click("Use in draft");
    expect(mutate).not.toHaveBeenCalled();
    expect(document.getElementById("new-task-title")).toHaveProperty("value", "Call Seal");
    expect(document.getElementById("new-task-description")).toHaveProperty("value", "Email from Seal\ncall me +47 12345678 about the event");
    await fill("new-task-title", "Call Seal about the event");
    await click("Create task");
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({
      action: "save_task", expectedRevision: 0, task: expect.objectContaining({
        title: "Call Seal about the event", description: expect.stringContaining("+47 12345678"),
        projectId: initialLocalWorkspace().projects[1].id, category: "marketing", deadline: null, assigneeIds: [],
      }),
    }));
  });
  it("discards a cancelled excerpt and never offers email import for milestones", async () => {
    await open("marketing");
    await click("New task");
    await click("From email");
    await fill("email-excerpt", "private context");
    const dialog = document.getElementById("email-excerpt")!.closest('[role="dialog"]')!;
    await act(async () => [...dialog.querySelectorAll("button")].find(item => item.textContent === "Cancel")!.click());
    await click("From email");
    expect(document.getElementById("email-excerpt")).toHaveProperty("value", "");
    expect(mutate).not.toHaveBeenCalled();
    await open("production");
    await click("New milestone");
    expect(button("From email")).toBeUndefined();
  });
  it("creates a task with its visible description, status, priority and blocked reason",async()=>{
    await open("marketing");await click("New task");await fill("new-task-title","Prepare launch assets");await fill("new-task-description","Use the approved partner photographs.");
    await act(async()=>document.getElementById("new-task-status")!.click());
    await act(async()=>[...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option=>option.textContent==="Blocked")!.click());
    await fill("new-task-blocked","Waiting for partner approval.");
    await act(async()=>document.getElementById("new-task-priority")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })));
    await act(async()=>[...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(option=>option.textContent==="High")!.click());
    await click("Create task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({action:"save_task",task:expect.objectContaining({title:"Prepare launch assets",description:"Use the approved partner photographs.",status:"blocked",priority:"high",blockedReason:"Waiting for partner approval."})}));
  });
  it("creates a task with several assignees through the avatar picker", async () => {
    await open("marketing"); await click("New task"); await fill("new-task-title", "Shared campaign");
    await act(async () => document.getElementById("new-task-assignee")!.click());
    for (const name of ["Alex Example", "Sam Example"]) await act(async () => document.querySelector<HTMLButtonElement>(`[aria-label="Assign ${name}"]`)!.click());
    expect(document.querySelector('[aria-label="Assign Alex Example"]')?.getAttribute("aria-checked")).toBe("true");
    expect(document.querySelector('[aria-label="Assign Sam Example"]')?.getAttribute("aria-checked")).toBe("true");
    await click("Done"); await click("Create task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", task: expect.objectContaining({ assigneeIds: initialLocalWorkspace().members.map(member => member.id) }) }));
  });
  it("includes a shared task when the viewer is its second assignee and shows all assignment avatars", async () => {
    const workspace = initialLocalWorkspace();
    const secondMember = workspace.members[1];
    const shared = { ...workspace.tasks[0], assigneeIds: workspace.members.map(member => member.id), title: "Shared design review", status: "todo" as const };
    load.mockResolvedValue({ ...workspace, viewerId: secondMember.id, canManage: false, taskLeadCategories: [], tasks: [shared] });
    await open("overview", true);
    expect(container.textContent).toContain("Shared design review");
    expect(container.querySelector('[aria-label="Assigned to Alex Example, Sam Example"]')).not.toBeNull();
    await changeStatus("Shared design review", "Done");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "set_status", id: shared.id, status: "done" }));
  });
  it("describes every assignee to screen readers in read-only task details", async () => {
    await open("overview", true);
    await click("Deliver partner team photographs");
    expect(container.querySelector('[aria-label="Task properties"] [aria-label="Assigned to Alex Example, Sam Example"]')).not.toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("edits task widget priority with the current task revision", async () => {
    const workspace = initialLocalWorkspace();
    const task = workspace.tasks.find(item => item.title === "Deliver partner team photographs")!;
    await open("overview", true);
    await click(task.title);
    const trigger = document.querySelector<HTMLButtonElement>('[aria-label="Task priority"]')!;
    await act(async () => trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
    const option = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(item => item.textContent === "Urgent")!;
    await act(async () => option.click());
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", id: task.id, expectedRevision: task.revision, task: expect.objectContaining({ priority: "urgent" }) }));
  });
  it("shows the task project and milestone as a hierarchy without the old header buttons", async () => {
    await open("production");
    await click("Confirm material delivery");
    const details = container.querySelector('[aria-label="Task properties"]')!;
    expect(details.querySelector('[aria-label="Toggle Project"]')).not.toBeNull();
    expect(details.querySelector('a[href^="/projects/"]')?.textContent).toBe("Chassis & assembly");
    expect(details.querySelector('[aria-label="Change milestone for Confirm material delivery"]')).not.toBeNull();
    expect(button("Edit task")).toBeUndefined();
    expect(button("Delete task")).toBeUndefined();
    expect([...container.querySelectorAll("a")].some(link => link.textContent === "Back")).toBe(false);
  });
  it("removes one co-assignee without clearing the other member", async () => {
    await open("partnership-deliverables");
    await click("Deliver partner team photographs"); await editTask();
    await act(async () => document.getElementById("task-assignee")!.click());
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Assign Sam Example"]')!.click());
    expect(document.querySelector('[aria-label="Assign Alex Example"]')?.getAttribute("aria-checked")).toBe("true");
    await click("Done"); await click("Save task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ task: expect.objectContaining({ assigneeIds: [initialLocalWorkspace().viewerId] }) }));
  });
  it("retains unsaved input after a revision conflict", async () => {
    mutate.mockRejectedValue(new ProjectRequestError("This task changed. Reload before saving.", 409));
    await open("production"); await click("Confirm material delivery"); await editTask(); await fill("task-title", "My unsaved edit"); await click("Save task");
    expect((document.getElementById("task-title") as HTMLInputElement).value).toBe("My unsaved edit");
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.body.textContent).toContain("Could not save task");
    expect(document.body.textContent).toContain("Reload task");
  });
  it("keeps edited fields, refreshes untouched fields and waits for review of the new task revision", async () => {
    await open("production"); await click("Confirm material delivery"); await editTask();
    await fill("task-title", "Keep my draft");
    mutate.mockRejectedValueOnce(new ProjectRequestError("Changed", 409));
    await click("Save task");
    const latest = initialLocalWorkspace();
    const task = latest.tasks.find(item => item.title === "Confirm material delivery")!;
    Object.assign(task, { revision: 3, title: "Supplier changed", taskType: "manufacturing", description: "Updated instructions" });
    load.mockResolvedValueOnce(latest);
    await click("Reload saved version");
    expect((document.getElementById("task-title") as HTMLInputElement).value).toBe("Keep my draft");
    expect((document.getElementById("task-description") as HTMLTextAreaElement).value).toBe("Updated instructions");
    expect(document.getElementById("task-type")?.textContent).toContain("Manufacturing");
    expect(document.querySelector('[role="dialog"] dl')?.textContent).toContain("Supplier changed");
    expect(button("Save task").disabled).toBe(true);
    expect(mutate).toHaveBeenCalledOnce();
    await act(async () => document.querySelector<HTMLButtonElement>('[role="dialog"] [role="checkbox"]')!.click());
    await click("Save task");
    expect(mutate).toHaveBeenCalledTimes(2);
    expect(mutate).toHaveBeenLastCalledWith(expect.objectContaining({
      expectedRevision: 3, task: expect.objectContaining({
        title: "Keep my draft", taskType: "manufacturing", description: "Updated instructions",
      }),
    }));
  });
  it("discards editor input when the conflict reload removes access", async () => {
    await open("production"); await click("Confirm material delivery"); await editTask();
    await fill("task-title", "Restricted draft");
    mutate.mockRejectedValueOnce(new ProjectRequestError("Changed", 409));
    await click("Save task");
    load.mockRejectedValueOnce(new ProjectRequestError("Denied", 403));
    await click("Reload saved version");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.textContent).toContain("Task access required");
    expect(container.textContent).not.toContain("Confirm material delivery");
    expect(mutate).toHaveBeenCalledOnce();
  });
  it("ignores a pending list refresh after navigating to a task", async () => {
    await open("production");
    let finish!: (data: ReturnType<typeof initialLocalWorkspace>) => void;
    load.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await click("Refresh"); await click("Confirm material delivery"); await editTask(); await click("Save task");
    await act(async () => finish(initialLocalWorkspace()));
    expect(container.querySelector("h1")?.textContent).toBe("Confirm material delivery");
    expect(container.querySelector("section")?.getAttribute("aria-busy")).toBe("false");
  });
  it.each(["refresh", "save"])("clears stale workspace and offers sign-in when token acquisition rejects during %s", async action => {
    const token = vi.fn().mockResolvedValueOnce("member-token");
    if (action === "save") token.mockResolvedValueOnce("member-token");
    token.mockRejectedValue(new CvRequestError("Your session has ended.", 401));
    const request = vi.fn().mockImplementation(async () => new Response(JSON.stringify(initialLocalWorkspace())));
    const repository = createProjectRepository(token, request);
    load.mockImplementation(repository.load); mutate.mockImplementation(repository.mutate);
    await open("production");
    if (action === "save") { await click("Confirm material delivery"); await editTask(); await click("Save task"); }
    else await click("Refresh");
    expect(container.querySelector("h1")).toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => new Promise<void>(resolve => setTimeout(resolve, 0)));
    expect(container.querySelector('[data-sonner-toaster]')?.textContent).toContain("Sign in");
    expect(request).toHaveBeenCalledTimes(action === "save" ? 2 : 1);
  });
  it("uses shared notifications and recovery when access cannot load", async () => {
    load.mockRejectedValue(new ProjectRequestError("Project access is required.", 403));
    await open();
    expect(container.querySelector("h1")).toBeNull();
    // The shared toaster publishes on the next turn after the denied response.
    await act(async () => new Promise<void>(resolve => setTimeout(resolve, 0)));
    expect(container.querySelector("[data-sonner-toaster]")?.textContent).toContain("Project access unavailable");
    expect(button("Try again")).toBeDefined();
  });
  it("limits an assignee's editor to status updates", async () => {
    load.mockResolvedValue(departmentWorkspace());
    await open("production");
    expect(button("New task")).toBeUndefined();
    await click("Confirm material delivery"); await editTask();
    expect((document.getElementById("task-title") as HTMLInputElement).disabled || document.getElementById("task-title")!.closest("fieldset")?.disabled).toBe(true);
    expect(document.getElementById("task-status")?.getAttribute("disabled")).toBeNull();
    await click("Save task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "set_status", status: "blocked" }));
  });
  it("keeps creation out of Overview and restricts creation to the Lead’s departments", async () => {
    await open();
    expect(button("New task")).toBeUndefined();
    load.mockResolvedValue(departmentWorkspace(["Business & Marketing"]));
    await open("production");
    expect(button("New task")).toBeUndefined();
    await open("marketing");
    await click("New task");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Marketing");
    expect(document.getElementById("task-category")).toBeNull();
  });
  it("completes a personal task through status-only mutation and moves it to Completed", async () => {
    const workspace = initialLocalWorkspace();
    const task = workspace.tasks.find(item => item.title === "Confirm material delivery")!;
    mutate.mockResolvedValue({ ...workspace, tasks: workspace.tasks.map(item => item.id === task.id ? { ...item, status: "done", revision: 2 } : item) });
    await open("overview", true);
    await changeStatus(task.title, "Done");
    expect(mutate).toHaveBeenCalledWith({ action: "set_status", id: task.id, expectedRevision: 1, status: "done", blockedReason: "" });
    expect(container.querySelector('tbody[aria-label="Completed"]')?.textContent).toContain(task.title);
    expect(container.querySelector('tbody[aria-label="Overdue"]')).toBeNull();
  });
  it("reopens a completed personal task", async () => {
    const task = initialLocalWorkspace().tasks[0];
    await open("overview", true);
    await changeStatus(task.title, "Todo");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "set_status", status: "todo", id: task.id }));
  });
  it("keeps assignment in the project subfolder even when a Department Lead opens My tasks", async () => {
    await open("overview", true);
    await click("Confirm material delivery"); await editTask();
    expect(document.getElementById("task-assignee")?.hasAttribute("disabled")).toBe(true);
    await click("Save task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "set_status" }));
  });
  it("lets a scoped Lead without project-management permission update another member's status in Overview", async () => {
    const workspace = initialLocalWorkspace();
    workspace.tasks = workspace.tasks.map(task => task.title === "Chassis ready for assembly" ? { ...task, deadline: addDays(osloDate(), 5), assigneeIds: [workspace.members[1].id] } : task);
    load.mockResolvedValue({ ...workspace, canManage: false, taskLeadCategories: ["production"] });
    await open("overview");
    await click("Chassis ready for assembly");
    expect(document.getElementById("task-assignee")?.hasAttribute("disabled")).toBe(true);
    expect(document.getElementById("task-status")?.hasAttribute("disabled")).toBe(false);
    await click("Save task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "set_status", status: "todo" }));
  });
  it("switches My tasks to Board while retaining filters, properties and task-only assignment scope", async () => {
    const router = await open("overview", true, "?status=blocked&columns=milestone&group=due");
    const layout = (name: string) => container.querySelector<HTMLButtonElement>(`[aria-label="Task layout"] [aria-label="${name}"]`)!;
    expect(layout("List").getAttribute("aria-pressed")).toBe("true");
    await act(async () => layout("Board").click());
    expect(layout("Board").getAttribute("aria-pressed")).toBe("true");
    await act(async()=>container.querySelector<HTMLButtonElement>('[aria-label="Task filters and view"]')!.click());
    expect(new URLSearchParams(router.state.location.search).get("view")).toBe("board");
    const board = container.querySelector('[aria-label="Task board"]')!;
    expect(board.querySelectorAll('[role="article"]')).toHaveLength(1);
    expect(board.querySelector('[aria-label="Blocked column"]')?.textContent).toContain("Confirm material delivery");
    expect(board.querySelector('a[href*="?milestone="]')).not.toBeNull();
    expect(board.querySelector('[aria-label^="Assigned to"]')).toBeNull();
    expect(document.querySelector<HTMLButtonElement>('#personal-group')?.disabled).toBe(true);
    await act(async () => layout("List").click());
    expect(container.querySelector('tbody[aria-label="Overdue"]')).not.toBeNull();
    expect(new URLSearchParams(router.state.location.search).get("group")).toBe("due");
  });
  it("excludes assigned milestones from personal task rows", async () => {
    const workspace = initialLocalWorkspace();
    workspace.tasks = workspace.tasks.map(task => task.kind === "milestone" ? { ...task, assigneeIds: [workspace.viewerId] } : task);
    load.mockResolvedValue(workspace);
    await open("overview", true);
    for (const milestone of workspace.tasks.filter(task => task.kind === "milestone")) {
      expect(button(milestone.title)).toBeUndefined();
      expect(container.querySelector(`[aria-label="Change status for ${milestone.title}"]`)).toBeNull();
    }
    expect(button("Confirm material delivery")).toBeDefined();
  });
  it("toggles connected milestone properties and preserves preferences through task navigation", async () => {
    const router = await open("overview", true);
    expect([...container.querySelectorAll("th")].map(item => item.textContent)).not.toContain("Milestone");
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Task filters and view"]')!.click());
    const property = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Task display properties"] button')].find(item => item.textContent === "Milestone")!;
    expect(property.textContent).toBe("Milestone");
    await act(async () => property.click());
    expect(property.getAttribute("aria-pressed")).toBe("true");
    expect([...container.querySelectorAll("th")].map(item => item.textContent)).toContain("Milestone");
    expect(container.querySelector('td a[aria-label^="Open milestone "]')?.textContent).toContain("Chassis ready for assembly");
    expect(container.querySelector('td a[href*="?milestone="]')).not.toBeNull();
    expect(new URLSearchParams(router.state.location.search).get("columns")).toContain("milestone");
    await act(async()=>router.navigate(router.state.location.pathname+router.state.location.search));
    expect([...container.querySelectorAll("th")].map(item => item.textContent)).toContain("Milestone");
    await click("Confirm material delivery");
    await act(async () => router.navigate(-1));
    expect([...container.querySelectorAll("th")].map(item => item.textContent)).toContain("Milestone");
  });
  it("clears personal filters separately from display settings", async () => {
    const router = await open("overview", true, "?status=blocked&group=status&columns=milestone");
    expect(container.querySelector('tbody[aria-label="Blocked"]')).not.toBeNull();
    expect(button("Complete chassis design review")).toBeUndefined();
    expect([...container.querySelectorAll("th")].map(item => item.textContent)).toEqual(["Task", "Milestone"]);
    await click("Clear filters");
    expect(router.state.location.search).toBe("?group=status&columns=milestone");
    expect(button("Complete chassis design review")).toBeDefined();
    expect([...container.querySelectorAll("th")].map(item => item.textContent)).toContain("Milestone");
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Task filters and view"]')!.click());
    await click("Reset view");
    expect(router.state.location.search).toBe("");
    expect(container.querySelector('tbody[aria-label="Completed"]')).not.toBeNull();
    expect([...container.querySelectorAll("th")].map(item => item.textContent)).not.toContain("Milestone");
  });
  it("can hide completed work through the personal view settings", async () => {
    await open("overview", true);
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Task filters and view"]')!.click());
    await act(async () => document.getElementById("view-completed")!.click());
    expect(container.querySelector('tbody[aria-label="Completed"]')).toBeNull();
    expect(container.querySelector('tbody[aria-label="Upcoming"]')).not.toBeNull();
  });
  it("keeps task modal input on failure and can create several tasks in the same folder", async () => {
    await open("marketing"); await click("New task");
    await act(async () => document.getElementById("create-another-task")!.click());
    await fill("new-task-title", "First update"); await click("Create task");
    expect((document.getElementById("new-task-title") as HTMLTextAreaElement).value).toBe("");
    const first = mutate.mock.calls[0][0];
    await fill("new-task-title", "Second update");
    mutate.mockRejectedValueOnce(new ProjectRequestError("Try again later.", 503));
    await click("Create task");
    expect((document.getElementById("new-task-title") as HTMLTextAreaElement).value).toBe("Second update");
    const failedId = mutate.mock.calls[1][0].id;
    await click("Create task");
    expect(mutate.mock.calls[2][0]).toMatchObject({ id: failedId, task: { category: "marketing", title: "Second update" } });
    expect(first.id).not.toBe(failedId);
  });
  it("shows observed progress and project completion in Overview", async () => {
    await open();
    expect(container.querySelector('[aria-label="Task progress over time"]')).not.toBeNull();
    const totals = container.querySelector('[aria-label^="Progress on"]')!;
    expect(totals.textContent).toBe("Scoped5Started4Completed1");
    expect(container.querySelector('[aria-label="Chassis & assembly: 1 of 3 tasks complete, 33%"]')).not.toBeNull();
    expect(container.querySelector("[data-scope-area]")).not.toBeNull();
    expect(container.querySelector('[data-progress-start]')?.getAttribute('data-progress-start')).toBe('2026-08-01');
    expect(container.querySelector('[data-progress-end]')?.getAttribute('data-progress-end')).toBe('2027-07-31');
    expect(container.querySelector("[data-progress-deadline]")?.getAttribute("data-progress-deadline")).toBe("2027-07-31");
    const productionDate = container.querySelector('[data-event-label="production-start"] time')!;
    expect(productionDate.getAttribute("datetime")).toBe("2027-01-04");
    expect(productionDate.compareDocumentPosition(totals) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button("Refresh")).toBeUndefined();
    expect(container.textContent).not.toContain("Completion by department");
    expect(container.textContent).not.toContain("View progress data");
    expect(container.querySelector('.tabler-icon-cube')).not.toBeNull();
    expect(container.querySelector('table[aria-label="Season projects"] button')?.textContent).toBe("Chassis & assembly");
  });
  it("uses the season deadline regardless of project and task deadlines", async () => {
    const workspace = initialLocalWorkspace();
    const latest = addDays(osloDate(), 45);
    workspace.projects = workspace.projects.map((project, index) => ({ ...project, deadline: index === 0 ? latest : index === 1 ? null : addDays(osloDate(), 5) }));
    workspace.tasks = workspace.tasks.map(task => ({ ...task, deadline: addDays(osloDate(), 80) }));
    load.mockResolvedValue(workspace);
    await open();
    expect(container.querySelector("[data-progress-deadline]")?.getAttribute("data-progress-deadline")).toBe("2027-07-31");
  });
  it("keeps the season deadline when projects have no deadlines", async () => {
    const workspace = initialLocalWorkspace();
    workspace.projects = workspace.projects.map(project => ({ ...project, deadline: null }));
    load.mockResolvedValue(workspace);
    await open();
    expect(container.querySelector("[data-progress-deadline]")?.getAttribute("data-progress-deadline")).toBe("2027-07-31");
  });
  it("reloads the workspace when entering Overview from another work area", async () => {
    const router = await open("production");
    const next = initialLocalWorkspace();
    next.projects[0].name = "Updated project";
    load.mockResolvedValueOnce(next);
    await act(async () => router.navigate("/season-overview"));
    expect(load).toHaveBeenCalledTimes(2);
    expect([...container.querySelectorAll<HTMLButtonElement>('table[aria-label="Season projects"] button')].some(item => item.textContent === "Updated project")).toBe(true);
  });
  it("updates Overview progress when returning after a task completion", async () => {
    const next = initialLocalWorkspace();
    next.tasks = next.tasks.map(task => task.title === "Confirm material delivery" ? { ...task, status: "done" as const } : task);
    mutate.mockResolvedValueOnce(next);
    const router = await open("production"); await click("Confirm material delivery"); await editTask();
    await act(async () => document.getElementById("task-status")!.click());
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(option => option.textContent === "Done")!.click());
    await click("Save task");
    load.mockResolvedValueOnce(next);
    await act(async () => router.navigate("/season-overview"));
    expect(container.querySelector('[aria-label="Chassis & assembly: 2 of 3 tasks complete, 67%"]')).not.toBeNull();
    expect(container.querySelector('[aria-label^="Progress on"]')?.textContent).toBe("Scoped5Started4Completed2");
    expect(load).toHaveBeenCalledTimes(3);
  });
  it("hides project editing controls from members without management access", async () => {
    load.mockResolvedValue(departmentWorkspace());
    await open();
    expect(container.querySelector('[aria-label="Create project"]')).toBeNull();
    expect(container.querySelector('[aria-label^="Edit project"]')).toBeNull();
    expect(container.querySelector('table[aria-label="Season projects"] button')?.textContent).toBe("Chassis & assembly");
  });
  it("places Upcoming Milestones directly after the overview widgets", async () => {
    await open();
    expect(container.textContent).not.toContain("Projects in S27");
    expect(container.textContent).not.toContain("Department progress");
    expect(container.textContent).not.toContain("Latest open task or milestone deadline");
    expect(container.querySelector('[data-project-progress]')?.nextElementSibling?.textContent).toMatch(/^Upcoming Milestones/);
  });
  it("always sorts the work list by earliest deadline with undated work last", async () => {
    const workspace = initialLocalWorkspace();
    const late = workspace.tasks.find(task => task.title === "Chassis ready for assembly")!;
    const early = workspace.tasks.find(task => task.title === "Confirm material delivery")!;
    const undated = { ...workspace.tasks.find(task => task.title === "Assemble suspension mounts")!, deadline: null };
    load.mockResolvedValue({ ...workspace, tasks: [late, undated, early] });
    await open("production");
    const tables = container.querySelectorAll("table");
    const table = tables[tables.length - 1];
    expect([...table.querySelectorAll("tbody tr")].map(row => row.querySelector("button")?.textContent)).toEqual([early.title, late.title, undated.title]);
    expect(table.querySelector('[aria-sort="ascending"]')?.textContent).toBe("Target date");
  });
  it("shows milestone completion from every linked active task, including children outside the date window", async () => {
    const workspace = initialLocalWorkspace();
    workspace.tasks = workspace.tasks.map(task => task.title === "Assemble suspension mounts" ? { ...task, status: "cancelled" as const } : task.kind === "milestone" ? { ...task, deadline: addDays(osloDate(), 5), assigneeIds: workspace.members.map(member => member.id) } : task);
    load.mockResolvedValue(workspace);
    await open();
    const row = button("Chassis ready for assembly").closest("tr")!;
    expect(row.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("50");
    expect(row.querySelector('[aria-label="1 of 2 tasks complete"]')?.textContent).toBe("1 / 2");
    expect(row.querySelectorAll('[role="progressbar"] circle')).toHaveLength(2);
    expect(row.querySelector('[aria-label="Leads: Alex Example, Sam Example"]')).not.toBeNull();
    expect(row.querySelector('.tabler-icon-diamonds')).not.toBeNull();
  });
  it("limits Upcoming Milestones to open goals due today through day 30", async () => {
    const workspace = initialLocalWorkspace();
    const goal = workspace.tasks.find(task => task.kind === "milestone")!;
    const today = osloDate();
    load.mockResolvedValue({ ...workspace, tasks: [
      { ...goal, id: "day31", title: "Beyond window", deadline: addDays(today, 31) },
      { ...goal, id: "day30", title: "Due in 30 days", deadline: addDays(today, 30) },
      { ...goal, id: "today", title: "Due today", deadline: today },
      { ...goal, id: "past", title: "Overdue milestone", deadline: addDays(today, -1) },
      { ...goal, id: "undated", title: "Undated milestone", deadline: null },
      { ...goal, id: "done", title: "Completed milestone", deadline: addDays(today, 1), status: "done" },
      { ...goal, id: "cancelled", title: "Cancelled milestone", deadline: addDays(today, 2), status: "cancelled" },
      { ...workspace.tasks[1], title: "An ordinary task", deadline: addDays(today, 1) },
    ] });
    await open();
    const tables = container.querySelectorAll("table");
    const table = tables[tables.length - 1];
    expect([...table.querySelectorAll("tbody tr")].map(row => row.querySelector("button")?.textContent)).toEqual(["Due today", "Due in 30 days"]);
    expect([...table.querySelectorAll("th")].map(cell => cell.textContent)).toEqual(["Milestone", "Project", "Priority", "Leads", "Target date", "Tasks", "Status", "Progress"]);
    const firstRow = table.querySelector("tbody tr")!;
    expect(firstRow.querySelectorAll("td")[6].querySelector('[role="img"]')).not.toBeNull();
    expect(firstRow.querySelectorAll("td")[7].querySelector('[role="progressbar"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Search tasks"]')).toBeNull();
    expect(button("Timeline")).toBeUndefined();
  });
  function inlineWorkspace() {
    const workspace = initialLocalWorkspace();
    workspace.tasks = workspace.tasks.map(task => task.title === "Chassis ready for assembly" ? { ...task, deadline: addDays(osloDate(), 7) } : task);
    return workspace;
  }
  const inlineButton = (field: string) => document.querySelector<HTMLButtonElement>(`[aria-label="Change ${field} for Chassis ready for assembly"]`)!;
  it("shows project in its own column and keeps milestone names free of subtitles", async () => {
    load.mockResolvedValue(inlineWorkspace()); await open();
    const row = button("Chassis ready for assembly").closest("tr")!;
    const cells = row.querySelectorAll("td");
    expect(cells[0].textContent).toBe("Chassis ready for assembly");
    expect(cells[1].textContent).toBe("Chassis & assembly");
    expect(cells[0].textContent).not.toContain("Chassis & assembly");
  });
  it("saves priority inline with the existing revision and unchanged hierarchy", async () => {
    const workspace = inlineWorkspace(); load.mockResolvedValue(workspace); await open();
    const goal = workspace.tasks.find(task => task.title === "Chassis ready for assembly")!;
    await act(async () => inlineButton("priority").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })));
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(item => item.textContent === "High")!.click());
    expect(mutate).toHaveBeenCalledWith({ action: "update_milestone", id: goal.id, expectedRevision: goal.revision, changes: { priority: "high" } });
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });
  it("saves several Leads inline without an invite option", async () => {
    const workspace = inlineWorkspace(); load.mockResolvedValue(workspace); await open();
    await act(async () => inlineButton("leads").click());
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Assign Sam Example as lead"]')!.click());
    expect(document.querySelector('[data-slot="popover-content"]')?.textContent).not.toContain("Invite");
    await click("Save leads");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "update_milestone", expectedRevision: 1, changes: { assigneeIds: workspace.members.map(member => member.id) } }));
  });
  it("discards an unsaved Lead selection when its menu is cancelled", async () => {
    load.mockResolvedValue(inlineWorkspace()); await open();
    await act(async () => inlineButton("leads").click());
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Assign Sam Example as lead"]')!.click());
    await click("Cancel");
    await act(async () => new Promise(resolve => setTimeout(resolve, 0)));
    await act(async () => inlineButton("leads").click());
    expect(document.querySelector('[aria-label="Assign Sam Example as lead"]')?.getAttribute("aria-checked")).toBe("false");
    expect(mutate).not.toHaveBeenCalled();
  });
  it("lets a date change move a milestone out of the upcoming window", async () => {
    const workspace = inlineWorkspace(); load.mockResolvedValue(workspace); await open();
    const goal = workspace.tasks.find(task => task.title === "Chassis ready for assembly")!;
    const deadline = addDays(osloDate(), 31);
    mutate.mockResolvedValue({ ...workspace, tasks: workspace.tasks.map(task => task.id === goal.id ? { ...task, deadline, revision: 2 } : task) });
    await act(async () => inlineButton("target date").click());
    await fill(`milestone-date-${goal.id}`, deadline); await click("Save date");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "update_milestone", id: goal.id, expectedRevision: 1, changes: { deadline } }));
    expect(button(goal.title)).toBeUndefined();
  });
  it("supports arrow-key calendar navigation and selecting a day", async () => {
    const workspace = inlineWorkspace(); load.mockResolvedValue(workspace); await open();
    const goal = workspace.tasks.find(task => task.title === "Chassis ready for assembly")!;
    await act(async () => inlineButton("target date").click());
    const selected = document.querySelector<HTMLButtonElement>(`[data-day="${goal.deadline}"]`)!;
    await act(async () => { selected.focus(); selected.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    const next = addDays(goal.deadline!, 1);
    expect(document.activeElement?.getAttribute("aria-label")).toBe(formatDate(next));
    await act(async () => (document.activeElement as HTMLButtonElement).click());
    expect(mutate).not.toHaveBeenCalled();
    await click("Save date");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "update_milestone", changes: { deadline: next } }));
  });
  it("keeps the date draft after a conflict and reports recovery through notifications", async () => {
    const workspace = inlineWorkspace(); load.mockResolvedValue(workspace); await open();
    const goal = workspace.tasks.find(task => task.title === "Chassis ready for assembly")!;
    mutate.mockRejectedValueOnce(new ProjectRequestError("This milestone changed. Reload before saving.", 409));
    await act(async () => inlineButton("target date").click());
    const deadline = addDays(osloDate(), 10);
    await fill(`milestone-date-${goal.id}`, deadline); await click("Save date");
    expect((document.getElementById(`milestone-date-${goal.id}`) as HTMLInputElement).value).toBe(deadline);
    await act(async () => new Promise<void>(resolve => setTimeout(resolve, 0)));
    expect(container.querySelector('[data-sonner-toaster]')?.textContent).toContain("Reload tasks");
  });
  it("validates inline dates before sending and retains invalid drafts", async () => {
    const workspace = inlineWorkspace(); load.mockResolvedValue(workspace); await open();
    const goal = workspace.tasks.find(task => task.title === "Chassis ready for assembly")!;
    await act(async () => inlineButton("target date").click());
    await fill(`milestone-date-${goal.id}`, ""); await click("Save date");
    expect(mutate).not.toHaveBeenCalled();
    await act(async () => new Promise<void>(resolve => setTimeout(resolve, 0)));
    expect(container.querySelector('[data-sonner-toaster]')?.textContent).toContain("Set a deadline");
    expect(document.getElementById(`milestone-date-${goal.id}`)).not.toBeNull();
  });
  it("requires department management access and lets role overrides edit legacy placement", async () => {
    const workspace = inlineWorkspace();
    load.mockResolvedValue({ ...workspace, ...departmentWorkspace(["Business & Marketing"]), tasks: workspace.tasks }); await open();
    expect(inlineButton("priority")).toBeNull();
    expect(inlineButton("leads")).toBeNull();
    expect(inlineButton("target date")).toBeNull();
    load.mockResolvedValue({ ...workspace, tasks: workspace.tasks.map(task => task.kind === "milestone" ? { ...task, projectId: null } : task) });
    await open(); expect(inlineButton("priority")).not.toBeNull();
    expect(inlineButton("leads")).not.toBeNull();
    expect(inlineButton("target date")).not.toBeNull();
    expect(mutate).not.toHaveBeenCalled();
  });
  it("keeps Projects and Upcoming Milestones headings outside their cards", async () => {
    await open();
    for (const id of ["overview-projects-title", "upcoming-milestones-title"]) {
      const heading = document.getElementById(id)!;
      expect(heading.tagName).toBe("H2");
      expect(heading.closest('[data-slot="card"]')).toBeNull();
      expect(heading.closest("section")?.querySelector('[data-slot="card"]')).not.toBeNull();
    }
  });
  it("saves an unorganized milestone field without submitting or changing placement", async () => {
    const workspace = inlineWorkspace();
    const goal = workspace.tasks.find(task => task.title === "Chassis ready for assembly")!;
    load.mockResolvedValue({ ...workspace, tasks: workspace.tasks.map(task => task.id === goal.id ? { ...task, projectId: null } : task) });
    await open();
    await act(async () => inlineButton("priority").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })));
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')].find(item => item.textContent === "Low")!.click());
    expect(mutate).toHaveBeenCalledWith({ action: "update_milestone", id: goal.id, expectedRevision: goal.revision, changes: { priority: "low" } });
  });
  it("creates a milestone with multiple leads using the member picker", async () => {
    await open("marketing"); await click("New milestone");
    await fill("new-task-title", "Partner campaign launch");
    await click("Due date"); await fill("new-task-deadline", "2026-12-15");
    await click("15 Dec 2026");
    await act(async () => new Promise(resolve => setTimeout(resolve, 0)));
    const picker = document.getElementById("new-task-assignee")!;
    expect(picker.getAttribute("aria-label")).toBe("Choose milestone leads");
    await act(async () => picker.click());
    for (const name of ["Alex Example", "Sam Example"]) await act(async () => document.querySelector<HTMLButtonElement>(`[aria-label="Assign ${name} as lead"]`)!.click());
    await click("Done");
    expect(picker.textContent).toContain("2 leads");
    await click("Create milestone");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", task: expect.objectContaining({ kind: "milestone", assigneeIds: initialLocalWorkspace().members.map(member => member.id) }) }));
  });
  it("edits milestone leads without dropping the remaining lead", async () => {
    const workspace = initialLocalWorkspace();
    workspace.tasks = workspace.tasks.map(task => task.kind === "milestone" ? { ...task, assigneeIds: workspace.members.map(member => member.id) } : task);
    load.mockResolvedValue(workspace);
    await open("production");
    // The area project card also contains the milestone; use the table row's button.
    const tables = container.querySelectorAll("table");
    const table = tables[tables.length - 1];
    await act(async () => [...table.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent === "Chassis ready for assembly")!.click());
    const picker = document.getElementById("task-assignee")!;
    expect(document.querySelector('label[for="task-assignee"]')?.textContent).toBe("Leads");
    await act(async () => picker.click());
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Assign Sam Example as lead"]')!.click());
    await click("Done"); await click("Save task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", task: expect.objectContaining({ kind: "milestone", assigneeIds: [workspace.viewerId] }) }));
  });
  it("creates a dated milestone in its authorized work area", async () => {
    await open("marketing"); await click("New milestone");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Create milestone");
    await fill("new-task-title", "Campaign launch"); await click("Due date");
    await fill("new-task-deadline", "2026-12-15");
    // Dismiss the date popover before submitting the composer.
    await click("15 Dec 2026"); await click("Create milestone");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "save_task", task: expect.objectContaining({ title: "Campaign launch", kind: "milestone", milestoneId: null, category: "marketing", deadline: "2026-12-15" }) }));
  });
  it("shows the milestone link read-only for an assigned member", async () => {
    load.mockResolvedValue(departmentWorkspace());
    await open("overview", true); await click("Confirm material delivery"); await editTask();
    const field = document.getElementById("task-milestone");
    expect(field?.hasAttribute("disabled")).toBe(true);
    expect(field?.textContent).toContain("Chassis ready for assembly");
    await click("Save task");
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ action: "set_status" }));
  });

  it("opens a routed milestone composer only inside an authorized area", async () => {
    load.mockResolvedValue(departmentWorkspace(["Business & Marketing"]));
    await open("production", false, "?create=milestone");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await open("marketing", false, "?create=milestone");
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Create milestone");
  });
  it("keeps a task draft when a Lead clears its required milestone", async () => {
    await open("production"); await click("Confirm material delivery"); await editTask();
    await act(async () => document.getElementById("task-milestone")!.click());
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent === "Choose milestone")!;
    await act(async () => option.click()); await click("Save task");
    expect(mutate).not.toHaveBeenCalled();
    expect(document.getElementById("task-title")).not.toBeNull();
    await act(async () => new Promise<void>(resolve => setTimeout(resolve, 0)));
    expect(document.querySelector('[data-sonner-toaster]')?.textContent).toContain("Choose a milestone");
  });
  it("renders an empty Overview without inventing task completion or history", async () => {
    load.mockResolvedValue({ ...initialLocalWorkspace(), tasks: [], projects: [], progressEvents: [], departments: [], taskLeadCategories: [] });
    await open();
    expect(container.querySelector('[aria-label^="Progress on"]')?.textContent).toBe("Scoped0Started0Completed0");
    expect(container.textContent).toContain("No projects yet.");
    expect(container.querySelector('[data-empty-illustration="cube"]')).not.toBeNull();
    expect(container.querySelector('[data-empty-illustration="diamond"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="New milestone"]')).toBeNull();
  });

  it("includes completed children when selecting a milestone through the work-area list filter", async () => {
    await open("production");
    await act(async () => document.getElementById("task-milestone-filter")!.click());
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.textContent === "Chassis ready for assembly")!;
    await act(async () => option.click());
    const tables = container.querySelectorAll("table");
    expect(tables[tables.length - 1].textContent).toContain("Complete chassis design review");
    expect(document.getElementById("task-status-filter")?.textContent).toBe("All statuses");
  });

  it("does not show legacy unlinked work in the season overview", async () => {
    const workspace = initialLocalWorkspace();
    const legacy = { ...workspace.tasks[1], projectId: null, milestoneId: null };
    load.mockResolvedValue({ ...workspace, tasks: [legacy] });
    await open();
    expect(container.textContent).not.toContain("Needs organization");
    expect(container.textContent).not.toContain(legacy.title);
  });
  it("shows milestones and their tasks nested inside the department project in its work area", async () => {
    await open("production");
    const project = container.querySelector('[aria-label="Milestones in Chassis & assembly"]');
    expect(project?.textContent).toContain("Chassis ready for assembly");
    expect(project?.textContent).toContain("Confirm material delivery");
    expect(project?.textContent).not.toContain("Publish workshop update");
  });

  it("clears an unrelated search when opening a milestone from a project card", async () => {
    await open("production");
    const search = container.querySelector<HTMLInputElement>('[aria-label="Search tasks"]')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "no matching task"); search.dispatchEvent(new Event("input", { bubbles: true })); });
    const project = container.querySelector('[aria-label="Milestones in Chassis & assembly"]')!;
    const view = [...project.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent === "View tasks")!;
    await act(async () => view.click());
    expect(search.value).toBe("");
    const tables = container.querySelectorAll("table");
    expect(tables[tables.length - 1].textContent).toContain("Complete chassis design review");
  });
  it("shows the compact season timeline below the Progress chart", async () => {
    await open();
    const widget = container.querySelector('section[aria-labelledby="progress-title"]')!;
    const chart = widget.querySelector("[data-progress-start]")!;
    const timeline = chart.nextElementSibling!;
    expect(timeline.querySelector("h3")?.textContent).toBe("Season timeline");
    expect(timeline.querySelectorAll("ol > li")).toHaveLength(6);
    const current = timeline.querySelector('[aria-current="step"]');
    expect(current?.textContent).toContain("Design");
    expect(current?.textContent).toContain("In progress");
    expect(current?.querySelector('time[dateTime="2026-11-26"]')?.textContent).toBe("26 Nov");
    expect(timeline.textContent).not.toContain("Build readiness");
    expect(widget.textContent).not.toContain("Distribution");
  });

  it("edits multiple phases in one draft and carries Car Unveiling into the Test phase", async () => {
    await open();
    const actions = container.querySelector<HTMLButtonElement>('[aria-label="Schedule actions"]')!;
    expect(actions.nextElementSibling?.getAttribute("aria-label")).toBe("Overview event settings");
    await act(async () => actions.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    const edit = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent === "Edit schedule")!;
    await act(async () => edit.click());
    const tab = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(item => item.firstElementChild?.textContent === name)!;
    expect(tab("Design").getAttribute("aria-selected")).toBe("true");
    expect(button("Save schedule").disabled).toBe(true);
    await fill("schedule-design-note", "Final design presented.");
    await act(async () => tab("Construction").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
    const unveiling = document.querySelector<HTMLButtonElement>('[aria-label="Choose Car Unveiling date"]')!;
    await act(async () => unveiling.click());
    await fill("schedule-construction-end", "2027-05-12");
    await click("Done");
    await act(async () => tab("Test").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
    expect(document.querySelector('[role="tabpanel"][data-state="active"]')?.textContent).toContain("12 May 2027");
    await click("Save schedule");
    const phases = initialLocalWorkspace().seasonSchedule!.phases.map(phase => {
      if (phase.id === "design") return { ...phase, note: "Final design presented." };
      if (phase.id === "construction") return { ...phase, endDate: "2027-05-12" };
      if (phase.id === "test") return { ...phase, startDate: "2027-05-12" };
      return phase;
    });
    expect(mutate).toHaveBeenCalledWith({ action: "save_season_schedule", season: "S27", expectedRevision: 1, phases });
  });

  it("offers only the fixed departments when editing a project", async () => {
    await open("production"); await click("New project");
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Departments"]')!.click());
    const group = document.getElementById("project-departments")!;
    expect([...group.querySelectorAll('[role="checkbox"]')].map(checkbox => checkbox.getAttribute("aria-label"))).toEqual([...ORGANIZATION_DEPARTMENTS]);
    expect(group.querySelector('input[type="text"]')).toBeNull();
  });
  it("shows the timeline to members without schedule editing access", async () => {
    load.mockResolvedValue({ ...initialLocalWorkspace(), canManage: false, taskLeadCategories: ["production"] });
    await open();
    expect(container.querySelector('section[aria-labelledby="progress-title"]')?.textContent).toContain("Season timeline");
    expect(container.querySelector('[aria-label="Schedule actions"]')).toBeNull();
  });

});
