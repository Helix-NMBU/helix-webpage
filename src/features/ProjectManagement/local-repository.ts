import { readLocalProjectLinks } from "../Bom/local-storage";
import { localModuleKeys, type ModuleOverrides } from "./project-modules";
import { recordLocalFeedback, visibleLocalWorkspace } from "./local-feedback";
import type { MemberFeedback } from "../MemberPlatform/feedback-model";
import { advanceLocalParts, localStepRefusal, withLocalStepDeadlines } from "../Schedule/local-plans";
import s27Schedule from "./s27-schedule.json";
import type { SeasonPhase } from "./season-schedule";
import { projectMemberWorkspace } from "./local-member-preview";
import { canManageTask, canManageProject, canSaveTask, canUpdateTaskStatus } from "./permissions";
import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { addDays, osloDate, validateProjectMilestones, validateProject, validateTask, validateMilestoneChanges, validateDepartment } from "./model";
import { canonicalDepartment, fixedDepartmentRecords, fixedProjectDepartments } from "./departments";
import { progressEvent } from "./progress";
import { localInvoiceProgress, localPartnerWorkspace } from "../PartnerDeals/local-fixture";
import { statusIncludesTaskType } from "./task-status-request";
import { ProjectRequestError } from "./repository";
import { TASK_CATEGORIES, type ProjectRepository, type ProjectWorkspace, type Task, type TaskCategory } from "./types";

const KEY = "helix-member-local-projects-v1";
const LINKED_TASK = "Unlink the task's BOM placements before moving or deleting it.";
const id = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
export function initialLocalWorkspace(): ProjectWorkspace {
  const today = osloDate();
  const task = (number: number, title: string, category: TaskCategory, offset: number, extra: Partial<Task> = {}): Task => ({
    id: id(number), creatorId: number === 11 ? id(2) : id(1), season: "S27", title, category, description: "", projectId: category === "production" ? id(100) : category === "marketing" ? id(101) : category === "partnership-deliverables" ? id(102) : id(103), milestoneId: null,
    assigneeIds: [id(1)], deadline: addDays(today, offset), startDate: addDays(today, -7), status: "todo", priority: "normal", kind: "task", partnerName: "", blockedReason: "", revision: 1, createdAt: `${addDays(today, -7)}T10:00:00.000Z`, updatedAt: new Date().toISOString(), completedAt: null, ...extra,
  });
  const tasks = [
      task(10, "Complete chassis design review", "production", -3, { milestoneId: id(13), status: "done", completedAt: `${addDays(today, -3)}T12:00:00.000Z` }),
      task(11, "Confirm material delivery", "production", -1, { milestoneId: id(13), status: "blocked", priority: "high", blockedReason: "Waiting for the supplier to confirm the delivery date." }),
      task(12, "Assemble suspension mounts", "production", 6, { milestoneId: id(13), status: "in_progress", assigneeIds: [id(2)] }),
      task(13, "Chassis ready for assembly", "production", 35, { kind: "milestone", startDate: null }),
      task(14, "Deliver partner team photographs", "partnership-deliverables", 4, { milestoneId: id(17), partnerName: "Example Engineering", assigneeIds: [id(1), id(2)] }),
      task(15, "Publish workshop update", "marketing", 3, { milestoneId: id(18), status: "in_progress" }),
      task(16, "Submit competition registration", "operations", 12, { kind: "milestone", startDate: null, priority: "urgent" }),
      task(17, "Partner launch commitments", "partnership-deliverables", 14, { kind: "milestone", partnerName: "Example Engineering" }),
      task(18, "Campaign launch", "marketing", 14, { kind: "milestone" }),
  ];
  return { season: "S27", seasonSchedule: { phases: s27Schedule as SeasonPhase[], revision: 1 }, viewerId: id(1), canManage: true, taskLeadCategories: [...TASK_CATEGORIES],
    departments: fixedDepartmentRecords([{ id: id(300), season: "S27", revision: 1, name: "Mechanical & Production", memberIds: [id(1), id(2)], leadId: id(1) }, { id: id(301), season: "S27", revision: 1, name: "Electronics", memberIds: [id(2)], leadId: id(2) }]),
    members: [{ id: id(1), name: "Alex Example" }, { id: id(2), name: "Sam Example" }],
    projects: [{ id: id(100), season: "S27", name: "Chassis & assembly", description: "Coordinate fabrication, electronics fit and final assembly.", category: "production", moduleKeys: localModuleKeys("production"), departments: ["Mechanical & Production", "Electronics"], leadIds: [id(1)], startDate: addDays(today, -7), deadline: addDays(today, 35), createdAt: `${addDays(today, -7)}T10:00:00.000Z`, revision: 1 },
      ...([['Marketing', 'marketing', 101], ['Partnerships', 'partnership-deliverables', 102], ['Operations', 'operations', 103]] as const).map(([name, category, number]) => ({ id: id(number), season: "S27", name, description: "", category, moduleKeys: localModuleKeys(category), departments: fixedProjectDepartments([name]), leadIds: [id(1)], startDate: addDays(today, -7), deadline: addDays(today, 35), createdAt: `${addDays(today, -7)}T10:00:00.000Z`, revision: 1 })),
    ],
    tasks,
    progressEvents: [
      ...tasks.map(item => progressEvent({ ...item, status: "todo" }, `${addDays(today, -7)}T10:00:00.000Z`)),
      ...tasks.filter(item => item.status !== "todo").map((item, index) => progressEvent(item, `${addDays(today, -3 + index)}T12:00:00.000Z`)),
    ],
  };
}

interface LocalProjectRepository extends ProjectRepository {
  submitFeedback(input: MemberFeedback): number;
  /** The same workspace as `load`, with the steps of plans that nobody has confirmed. */
  readPlanned(): ProjectWorkspace;
  /** The season of every project, also from earlier seasons, which the other reads leave out. */
  projectSeasons(): Record<string, string>;
  saveFixtureChanges(changes: Pick<ProjectWorkspace, "members" | "departments"> &
    Partial<Pick<ProjectWorkspace, "tasks" | "progressEvents">>): void;
  /** Saves changes to tasks from elsewhere, and records progress like any other change. */
  changeTasks(change: (workspace: Pick<ProjectWorkspace, "tasks" | "projects">) => Task[]): void;
}

export function createLocalProjectRepository(overrides: Record<string, ModuleOverrides> = {}): LocalProjectRepository {
  if (!isLocalMemberMode()) throw new Error("Local project data requires member-local development mode on loopback.");
  function read(): ProjectWorkspace {
    const saved = localStorage.getItem(KEY);
    const workspace = saved ? JSON.parse(saved) as ProjectWorkspace : initialLocalWorkspace();
    if (saved && workspace.season === "S27" && (!workspace.seasonSchedule || workspace.tasks.some(task => task.creatorId === undefined))) {
      const seed = initialLocalWorkspace();
      workspace.seasonSchedule ??= seed.seasonSchedule;
      const authors = new Map(seed.tasks.map(task => [task.id, task.creatorId]));
      for (const task of workspace.tasks) {
        if (task.creatorId === undefined) task.creatorId = authors.get(task.id) ?? null;
      }
    }
    // Upgrade permissions and older single-person assignments only in dedicated local fixtures.
    const tasks = workspace.tasks.map(item => {
      const { assigneeId: legacy, scheduled: _, ...task } = item as Task & { assigneeId?: string | null };
      return { ...task, milestoneId: task.milestoneId ?? null, assigneeIds: Array.isArray(task.assigneeIds) ? task.assigneeIds : legacy ? [legacy] : [] };
    });
    const previousDepartments = workspace.departments ?? [];
    if (previousDepartments.some(department => canonicalDepartment(department.name) !== department.name) && !localStorage.getItem("helix-member-local-department-archive-v1")) localStorage.setItem("helix-member-local-department-archive-v1", JSON.stringify(previousDepartments));
    const departments = fixedDepartmentRecords(previousDepartments);
    const merged = localPartnerWorkspace({projects:workspace.projects,tasks});
    const progressEvents = workspace.progressEvents ?? tasks.map(item => progressEvent(item));
    const known = new Set(progressEvents.map(event => event.taskId));
    const missing = merged.tasks.filter(item => !known.has(item.id)).map(item => progressEvent(item));
    return { ...workspace, tasks:merged.tasks.map(item =>
      item.kind === "task" && !item.followUpDealId && item.taskType === undefined ? { ...item, taskType: "general" } : item),
      projects:merged.projects.map(project => ({ ...project, moduleKeys: localModuleKeys(project.category, overrides[project.id]), departments: fixedProjectDepartments(project.departments) })), departments, progressEvents: [...progressEvents, ...missing], taskLeadCategories: workspace.taskLeadCategories ?? [...TASK_CATEGORIES] };
  }
  const shown = (workspace: ProjectWorkspace) => withLocalStepDeadlines(visibleLocalWorkspace(projectMemberWorkspace(workspace)));
  const repository: LocalProjectRepository = {
    saveFixtureChanges(changes) {
      // A projected read omits private receipt data. Persist only the edited collections.
      localStorage.setItem(KEY, JSON.stringify({ ...read(), ...changes }));
    },
    changeTasks(change) {
      const workspace = read();
      const before = new Map(workspace.tasks.map(task => [task.id, task]));
      const tasks = change(workspace);
      const kept = new Set(tasks.map(task => task.id));
      const updated = tasks.filter(task => before.get(task.id)?.status !== task.status);
      const deleted = workspace.tasks.filter(task => !kept.has(task.id));
      const links = readLocalProjectLinks(workspace.season);
      if (deleted.some(item => item.projectId && links[item.projectId]?.byTask?.[item.id]?.length)) throw new ProjectRequestError(LINKED_TASK, 409);
      const progressEvents = [...workspace.progressEvents, ...updated.map(task => progressEvent(task)), ...deleted.map(task => progressEvent({ ...task, status: "cancelled" }))];
      localStorage.setItem(KEY, JSON.stringify({ ...workspace, tasks, progressEvents }));
      for (const task of updated) if (before.has(task.id)) advanceLocalParts(tasks, task);
    },
    submitFeedback(input) {
      const workspace = read();
      const status = recordLocalFeedback(workspace, input);
      if (status === 200) localStorage.setItem(KEY, JSON.stringify(workspace));
      return status;
    },
    projectSeasons: () => Object.fromEntries(read().projects.map(project => [project.id, project.season])),
    readPlanned: () => visibleLocalWorkspace(projectMemberWorkspace(read())),
    async load() { const workspace = read(); localStorage.setItem(KEY, JSON.stringify(workspace)); return shown(workspace); },
    async mutate(mutation) {
      const original = read();
      const workspace = projectMemberWorkspace(original);
      if (mutation.action === "save_season_schedule") {
        const revision = workspace.seasonSchedule?.revision ?? 0;
        if (!workspace.canManage) throw new ProjectRequestError("Project management access is required.", 403);
        if (workspace.season !== mutation.season || revision !== mutation.expectedRevision) throw new ProjectRequestError("The schedule changed. Reload before saving again.", 409);
        original.seasonSchedule = { phases: mutation.phases, revision: revision + 1 };
        localStorage.setItem(KEY, JSON.stringify(original));
        return shown(original);
      }
      const collection = mutation.action === "save_department" ? workspace.departments : (mutation.action === "save_project" || mutation.action === "delete_project") ? workspace.projects : workspace.tasks;
      const current = collection.find(item => item.id === mutation.id);
      const completing=mutation.action==='set_status'&&mutation.status==='done'||mutation.action==='save_task'&&mutation.task.status==='done'||mutation.action==='estimate_history';
      if(completing&&(current as Task|undefined)?.status!=='done'){
        const invoice=localInvoiceProgress(mutation.id);
        if(invoice&&(!invoice.sentDate||!invoice.receivedDate))throw new ProjectRequestError('Open the invoice task and record both the invoice sent date and payment received date before marking it done.',409);
      }

      if ((current?.revision ?? 0) !== mutation.expectedRevision) throw new ProjectRequestError("This item changed in another session. Reload before saving again.", 409);
      const now = new Date().toISOString();
      if (mutation.action === "delete_task" || mutation.action === "delete_project") {
        const project = workspace.projects.find(item => item.id === mutation.id);
        const task = workspace.tasks.find(item => item.id === mutation.id);
        if (!current) throw new ProjectRequestError("This item is no longer available.", 404);
        if (mutation.action === "delete_project" ? !project || !canManageProject(project, workspace) : !task || !canManageTask(task, workspace)) throw new ProjectRequestError("Department Lead access is required.", 403);
        if (mutation.action === "delete_project" && readLocalProjectLinks(workspace.season)[mutation.id]?.placementIds.length) {
          throw new ProjectRequestError("Unlink this project's BOM placements first.", 409);
        }
        const deleted = workspace.tasks.filter(item => mutation.action === "delete_project" ? item.projectId === mutation.id : item.id === mutation.id || item.milestoneId === mutation.id);
        const links = readLocalProjectLinks(workspace.season);
        if (deleted.some(item => item.projectId && links[item.projectId]?.byTask?.[item.id]?.length)) {
          throw new ProjectRequestError(LINKED_TASK, 409);
        }
        workspace.tasks = workspace.tasks.filter(item => !deleted.includes(item));
        workspace.progressEvents.push(...deleted.map(item => progressEvent({ ...item, status: "cancelled" }, now)));
        if (mutation.action === "delete_project") workspace.projects = workspace.projects.filter(item => item.id !== mutation.id);
      } else if (mutation.action === "save_department") {
        if (!workspace.canManage) throw new ProjectRequestError("Project management access is required to manage departments.", 403);
        if (mutation.expectedRevision < 1) throw new Error("Organization departments are fixed.");
        const department = validateDepartment(mutation.department);
        const previous = workspace.departments.find(item => item.id === mutation.id);
        if (previous && previous.name !== department.name) throw new Error("Department names cannot be changed after creation.");
        if (workspace.departments.some(item => item.id !== mutation.id && item.name.toLowerCase() === department.name.toLowerCase())) throw new Error("A department with this name already exists.");
        if (department.memberIds.some(id => !workspace.members.some(member => member.id === id))) throw new Error("Choose active platform members for this department.");
        workspace.departments = [...workspace.departments.filter(item => item.id !== mutation.id), { ...department, id: mutation.id, season: workspace.season, revision: mutation.expectedRevision + 1 }];
      } else if (mutation.action === "save_project") {
        const previous = workspace.projects.find(project => project.id === mutation.id);
        const project = validateProject({ ...mutation.project, startDate: mutation.project.startDate === undefined ? previous?.startDate ?? null : mutation.project.startDate, status: mutation.project.status ?? previous?.status ?? "todo" });
        const ledDepartments = workspace.departments.filter(d => (d.leadIds ?? (d.leadId ? [d.leadId] : [])).includes(workspace.viewerId)).map(d => d.name);
        const previousProject = workspace.projects.find(p => p.id === mutation.id);
        if (!workspace.canManage && (!project.departments.some(d => ledDepartments.includes(d)) || (previousProject && !previousProject.departments.some(d => ledDepartments.includes(d))))) throw new ProjectRequestError("Only project managers or a Lead for this department can manage projects.", 403);
        if (project.leadIds?.some(id => !workspace.members.some(member => member.id === id))) throw new Error("Choose active members for all project Leads.");
        if (workspace.tasks.some(task => task.projectId === mutation.id && task.category !== project.category)) throw new Error("Move the project's tasks before changing its category.");
        if (mutation.milestones !== undefined) {
          if (mutation.expectedRevision !== 0) throw new Error("Initial milestones can only be added when creating a project.");
          const milestones = validateProjectMilestones(mutation.milestones, mutation.id, project.category);
          if (milestones.length && !canManageProject(project, workspace)) throw new ProjectRequestError("A Department Lead grant for this area is required to create milestones.", 403);
          if (milestones.some(item => workspace.tasks.some(task => task.id === item.id))) throw new ProjectRequestError("A milestone with this ID already exists. Reload before saving.", 409);
          const tasks: Task[] = milestones.map(item => ({ ...item, season: workspace.season, category: project.category, projectId: mutation.id, milestoneId: null, assigneeIds: [], startDate: null, status: "todo", priority: "normal", kind: "milestone", blockedReason: "", revision: 1, createdAt: now, updatedAt: now, completedAt: null }));
          workspace.tasks.push(...tasks);
          workspace.progressEvents.push(...tasks.map(task => progressEvent(task, now)));
        }
        workspace.projects = [...workspace.projects.filter(item => item.id !== mutation.id), { ...project, moduleKeys: localModuleKeys(project.category, overrides[mutation.id]), id: mutation.id, season: workspace.season, createdAt: previousProject ? previousProject.createdAt : now, revision: mutation.expectedRevision + 1 }];
      } else if (mutation.action === "estimate_history") {
        const previous = workspace.tasks.find(item => item.id === mutation.id);
        if (!previous || previous.kind !== "task") throw new Error("Choose a task.");
        if (!canManageTask(previous, workspace)) throw new ProjectRequestError("Department Lead access is required.", 403);
        const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= "2000-01-01" && Number.isFinite(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
        if (!validDate(mutation.createdDate) || !validDate(mutation.completedDate) || mutation.createdDate > mutation.completedDate || mutation.completedDate > osloDate()) throw new Error("Choose valid estimated dates in order, not in the future.");
        if (!mutation.basis.trim() || mutation.basis.length > 1000) throw new Error("Describe the basis for these estimates.");
        workspace.tasks = workspace.tasks.map(item => item.id === previous.id ? { ...item, status: "done", blockedReason: "", completedAt: item.completedAt ?? now, revision: item.revision + 1, updatedAt: now, historicalEstimate: { createdDate: mutation.createdDate, completedDate: mutation.completedDate, recordedAt: now, basis: mutation.basis.trim() } } : item);
      } else if (mutation.action === "update_milestone") {
        const previous = workspace.tasks.find(item => item.id === mutation.id);
        if (!previous || previous.kind !== "milestone") throw new ProjectRequestError("Milestone not found.", 404);
        if (!canManageTask(previous, workspace)) throw new ProjectRequestError("A Department Lead grant for this area is required to edit milestones.", 403);
        const changes = validateMilestoneChanges(mutation.changes);
        if (changes.deadline && previous.startDate && previous.startDate > changes.deadline) throw new Error("The start date must be on or before the deadline.");
        if (changes.assigneeIds?.some(id => !workspace.members.some(member => member.id === id))) throw new Error("Choose active members for all Leads.");
        workspace.tasks = workspace.tasks.map(item => item.id === previous.id ? { ...previous, ...changes, revision: previous.revision + 1, updatedAt: now } : item);
      } else {
        const previous = workspace.tasks.find(item => item.id === mutation.id);
        if (previous && previous.season !== workspace.season) throw new ProjectRequestError("Task not found.", 404);
        if (mutation.action === "save_task" && !canSaveTask(mutation.task, previous, workspace)) throw new ProjectRequestError("Only Leads for this project or department can edit or assign tasks. Members can add tasks for themselves.", 403);
        if (mutation.action === "set_status" && statusIncludesTaskType(mutation)) throw new ProjectRequestError("Status changes cannot edit the task type.", 400);
        if (mutation.action === "set_status" && !previous) throw new ProjectRequestError("Task not found.", 404);
        if (mutation.action === "set_status" && previous && !canUpdateTaskStatus(previous, workspace)) throw new ProjectRequestError("You can update only your assigned tasks.", 403);
        const task = validateTask(mutation.action === "save_task" ? mutation.task : { ...previous!, status: mutation.status, blockedReason: mutation.blockedReason, description: mutation.description ?? previous!.description }, { allowUnorganized: mutation.action === "set_status" });
        if (mutation.action === "save_task") {
          if (task.kind === "task") task.taskType ??= previous?.taskType ?? "general";
          if (previous?.projectId && (previous.projectId !== task.projectId || task.kind !== "task") &&
              readLocalProjectLinks(workspace.season)[previous.projectId]?.byTask?.[previous.id]?.length) {
            throw new ProjectRequestError(LINKED_TASK, 409);
          }
          if (task.assigneeIds.some(id => !workspace.members.some(member => member.id === id))) throw new Error("Choose active members for all assignments.");
          if (task.projectId && !workspace.projects.some(project => project.id === task.projectId && project.season === workspace.season && project.category === task.category)) throw new Error("Choose a project in the same area.");
          const milestone = workspace.tasks.find(item => item.id === task.milestoneId);
          if (task.milestoneId && (task.kind !== "task" || task.milestoneId === mutation.id || !milestone || milestone.season !== workspace.season || milestone.kind !== "milestone" || milestone.category !== task.category || (!milestone.projectId || milestone.projectId !== task.projectId) || (milestone.status === "cancelled" && previous?.milestoneId !== milestone.id))) throw new Error("Choose an available milestone in the same area and project.");
          if (workspace.tasks.some(item => item.milestoneId === mutation.id && (task.kind !== "milestone" || item.category !== task.category || (task.projectId && task.projectId !== item.projectId)))) throw new Error("Unlink this milestone's tasks before changing its type, area or project.");
        }
        workspace.tasks = [...workspace.tasks.filter(item => item.id !== mutation.id), { ...task, creatorId: previous ? previous.creatorId : workspace.viewerId, id: mutation.id, season: workspace.season, revision: mutation.expectedRevision + 1, createdAt: previous?.createdAt ?? now, updatedAt: now, completedAt: task.status === "done" ? previous?.completedAt ?? now : null }];
      }
      if (mutation.action !== "save_project" && mutation.action !== "save_department" && mutation.action !== "delete_project" && mutation.action !== "delete_task") {
        const saved = workspace.tasks.find(item => item.id === mutation.id)!;
        const previous = current as Task | undefined;
        const refused = localStepRefusal(previous, saved);
        if (refused) throw new ProjectRequestError(refused, 409);
        if (!previous || previous.status !== saved.status || previous.kind !== saved.kind || previous.category !== saved.category) workspace.progressEvents.push(progressEvent(saved, now));
        if (previous && previous.status !== saved.status) advanceLocalParts(workspace.tasks, saved);
      }
      // Persist legitimate task changes without writing the preview's role/lead projection.
      const stored = workspace === original ? workspace : { ...workspace,
        canManage: original.canManage, taskLeadCategories: original.taskLeadCategories,
        projects: original.projects, departments: original.departments,
      };
      localStorage.setItem(KEY, JSON.stringify(stored));
      return shown(stored);
    },
  };
  // Link and work mutations share a Web Lock, including changes in a second tab.
  return {
    ...repository,
    async mutate(change) {
      return typeof navigator !== "undefined" && navigator.locks?.request
        ? navigator.locks.request("helix-local-bom", () => repository.mutate(change))
        : repository.mutate(change);
    },
  };
}
