import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { canManageTask, canUpdateTaskStatus } from "./permissions";
import { allowToastAction } from "../MemberPlatform/allowToastAction";
import { useTaskRevisionReview } from "./useTaskRevisionReview";
import { TaskStatusSelect } from "./TaskStatus";
import { ProjectComposer } from "./ProjectComposer";
import { AssigneePicker } from "./TaskAssignees";
import { useState, type FormEvent } from "react";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Choice, Field, TaskTypeField, taskTypeName } from "./TaskFields";
import { Textarea } from "@libs/components/ui/textarea";
import { CATEGORY_LABELS, TASK_CATEGORIES, TASK_PRIORITIES, ORGANIZATION_DEPARTMENTS, STATUS_LABELS, type Project, type ProjectInput, type ProjectMutation, type ProjectWorkspace, type Task, type TaskCategory, type TaskInput } from "./types";
import { compatibleMilestones, updateTaskDraft } from "./progress";
import { validateProject, validateTask } from "./model";
import { useMemberViewport } from "../MemberPlatform/MemberViewport";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { PriorityGlyph } from "./PriorityGlyph";

const categoryOptions = TASK_CATEGORIES.map(value => ({ value, label: CATEGORY_LABELS[value] }));

export function TaskEditor({ task, workspace, category, busy, onSave, onClose, onReload, statusOnly = false }: {
  task: Task | null; workspace: ProjectWorkspace; category: TaskCategory; busy: boolean;
  statusOnly?: boolean;
  onReload?: () => void;
  onSave: (mutation: ProjectMutation) => Promise<unknown>; onClose: () => void;
}) {
  const [id] = useState(() => task?.id ?? crypto.randomUUID());
  // Phones edit only the description. Keep the form it opened with if the window changes size.
  const { compact } = useMemberViewport();
  const [descriptionOnly] = useState(compact && !!task);
  const revision = task?.revision ?? 0;
  const review = useTaskRevisionReview(revision, busy);
  const [edits, setEdits] = useState<Partial<TaskInput>>({});
  const saved: TaskInput = task ?? { title: "", description: "", category, projectId: null, milestoneId: null, assigneeIds: [], deadline: null, startDate: null, status: "todo", priority: "normal", kind: "task", partnerName: "", blockedReason: "" };
  const draft = { ...saved, ...edits };
  if (draft.kind === "milestone") delete draft.taskType;
  const notify = useNotify();
  const { t, language } = useMemberLanguage();
  const canLeadTask = canManageTask(task ?? { projectId: draft.projectId }, workspace);
  const manager = !statusOnly && !descriptionOnly && canLeadTask;
  const canEdit = canLeadTask || (!!task && canUpdateTaskStatus(task, workspace));
  const canDescribe = manager || (canEdit && draft.kind === "task");
  // Rebase only edited fields onto the authorized revision, including dependent
  // changes such as the milestone being cleared after switching projects.
  function change<K extends keyof TaskInput>(key: K, value: TaskInput[K]) {
    setEdits(previous => {
      const next = updateTaskDraft({ ...saved, ...previous }, key, value, workspace.tasks);
      return Object.fromEntries(Object.entries(next).filter(([field, value]) => {
        const original = saved[field as keyof TaskInput];
        return Array.isArray(value) ? JSON.stringify(value) !== JSON.stringify(original) : value !== original;
      }));
    });
  }
  const savedFields: [keyof TaskInput, string, string | null | undefined][] = review.control ? [
    ["title", "Title", saved.title], ["description", "Description", saved.description],
    ["projectId", "Project", workspace.projects.find(item => item.id === saved.projectId)?.name],
    ["milestoneId", "Milestone", workspace.tasks.find(item => item.id === saved.milestoneId)?.title],
    ["assigneeIds", "Assignees", workspace.members.filter(member => saved.assigneeIds.includes(member.id)).map(member => member.name).join(", ")],
    ["kind", "Work item", t(saved.kind === "task" ? "Task" : "Milestone")],
    ["taskType", "Task type", taskTypeName(saved.taskType ?? "general", language)],
    ["startDate", "Start date", saved.startDate], ["deadline", "Deadline", saved.deadline],
    ["priority", "Priority", t(saved.priority === "normal" ? "Medium" : saved.priority[0].toUpperCase() + saved.priority.slice(1))],
    ["partnerName", "Sponsor or partner", saved.partnerName],
    ["status", "Status", t(STATUS_LABELS[saved.status])], ["blockedReason", "Blocked reason", saved.blockedReason],
  ] : [];
  const milestones = compatibleMilestones(workspace.tasks, draft, id);
  const selectedMilestone = workspace.tasks.find(item => item.id === draft.milestoneId);
  const milestoneOptions = [{ value: "none", label: "Choose milestone" }, ...milestones.map(item => ({ value: item.id, label: item.title })), ...(selectedMilestone && !milestones.some(item => item.id === selectedMilestone.id) ? [{ value: selectedMilestone.id, label: `${selectedMilestone.title} (Needs organization)` }] : [])];
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !canEdit || onReload || review.required) return;
    try {
      const valid = validateTask(draft, { allowUnorganized: !manager });
      await onSave(manager ? { action: "save_task", id, expectedRevision: revision, task: valid } : { action: "set_status", id, expectedRevision: revision, status: valid.status, blockedReason: valid.blockedReason, ...("description" in edits && canDescribe ? { description: valid.description } : {}) });
    } catch (error) { notify("Could not save task", error instanceof Error ? error.message : "Check the task details and try again.", { variant: "error", href: null }); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent data-task-dialog="" onInteractOutside={allowToastAction} className="max-h-[90svh] overflow-y-auto sm:max-w-2xl" closeLabel={descriptionOnly ? t("Close") : undefined} showCloseButton={!busy}>
    <DialogHeader><DialogTitle>{descriptionOnly ? t("Edit description") : task ? (canEdit ? task.kind === "milestone" ? "Edit milestone" : "Edit task" : "Task details") : "New task"}</DialogTitle><DialogDescription className={descriptionOnly ? "wrap-anywhere" : undefined}>{descriptionOnly ? saved.title : manager ? "Assign work, set a deadline, and keep progress up to date." : t("Assigned members can update the description, status and blocked reason.")}</DialogDescription></DialogHeader>
    <form onSubmit={event => void submit(event)} className="space-y-5">
      {manager && (!draft.projectId || (draft.kind === "task" && !milestones.some(item => item.id === draft.milestoneId))) && <p className="text-sm text-muted-foreground">Choose a project{draft.kind === "task" ? " and milestone" : ""} to place this work in the season hierarchy before saving details.</p>}
      {descriptionOnly ? <Field id="task-description" label={t("Description")}><Textarea id="task-description" autoFocus disabled={busy || !canDescribe} maxLength={2000} rows={6} value={draft.description} onChange={event => change("description", event.target.value)} /></Field> : <><div className="space-y-4">
        <Field id="task-title" label="Title"><Input id="task-title" autoFocus={manager} disabled={busy || !manager} required maxLength={200} value={draft.title} onChange={event => change("title", event.target.value)} /></Field>
        <Field id="task-description" label="Description"><Textarea id="task-description" autoFocus={!manager && canDescribe} disabled={busy || !canDescribe} maxLength={2000} rows={3} value={draft.description} onChange={event => change("description", event.target.value)} /></Field>
        <fieldset disabled={busy || !manager} className="grid gap-4 sm:grid-cols-2">
          <Field id="task-category" label="Area"><Input id="task-category" readOnly value={CATEGORY_LABELS[draft.category]} /></Field>
          <Field id="task-project" label="Project"><Choice id="task-project" disabled={busy || !manager} value={draft.projectId ?? "none"} onChange={value => change("projectId", value === "none" ? null : value)} options={[{ value: "none", label: "Choose project" }, ...workspace.projects.filter(project => project.category === draft.category && (project.id === saved.projectId || canManageTask({ projectId: project.id }, workspace))).map(project => ({ value: project.id, label: project.name }))]} /></Field>
          <Field id="task-assignee" label={draft.kind === "milestone" ? "Leads" : "Assignees"}><AssigneePicker assignmentRole={draft.kind === "milestone" ? "lead" : "assignee"} id="task-assignee" disabled={busy || !manager} value={draft.assigneeIds} onChange={value => change("assigneeIds", value)} members={workspace.members} /></Field>
          <Field id="task-kind" label={t("Work item")}><Choice id="task-kind" disabled={busy || !manager || workspace.tasks.some(item => item.milestoneId === id)} value={draft.kind} onChange={value => change("kind", value as TaskInput["kind"])} options={[{ value: "task", label: t("Task") }, { value: "milestone", label: t("Milestone") }]} /></Field>
          {draft.kind === "task" && <Field id="task-milestone" label="Milestone"><Choice id="task-milestone" disabled={busy || !manager} value={draft.milestoneId ?? "none"} onChange={value => change("milestoneId", value === "none" ? null : value)} options={milestoneOptions} /></Field>}
          {draft.kind === "task" && !task?.followUpDealId && <TaskTypeField id="task-type" value={draft.taskType} disabled={busy || !manager} onChange={value => change("taskType", value)} />}
          <Field id="task-start" label="Start date"><Input id="task-start" type="date" min="2000-01-01" max="2100-12-31" value={draft.startDate ?? ""} onChange={event => change("startDate", event.target.value || null)} /></Field>
          <Field id="task-deadline" label="Deadline"><Input id="task-deadline" type="date" disabled={task?.scheduled} min={draft.startDate ?? "2000-01-01"} max="2100-12-31" required={draft.kind === "milestone"} value={draft.deadline ?? ""} onChange={event => change("deadline", event.target.value || null)} /></Field>
          <Field id="task-priority" label="Priority"><Choice id="task-priority" disabled={busy || !manager} value={draft.priority} onChange={value => change("priority", value as TaskInput["priority"])} options={TASK_PRIORITIES.map(value => ({ value, label: value === "normal" ? "Medium" : value[0].toUpperCase() + value.slice(1), icon: <PriorityGlyph priority={value} /> }))} /></Field>
          {draft.category === "partnership-deliverables" && <Field id="task-partner" label="Sponsor or partner"><Input id="task-partner" required maxLength={200} value={draft.partnerName} onChange={event => change("partnerName", event.target.value)} /></Field>}
        </fieldset>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="task-status" label="Status"><TaskStatusSelect id="task-status" disabled={busy || !canEdit} value={draft.status} onChange={value => change("status", value)} /></Field>
        {(draft.status === "blocked" || draft.blockedReason) && <Field id="task-blocked" label="Blocked reason"><Textarea id="task-blocked" disabled={busy || !canEdit} required={draft.status === "blocked"} maxLength={500} value={draft.blockedReason} onChange={event => change("blockedReason", event.target.value)} /></Field>}
      </div></>}
      {task?.completedAt && !descriptionOnly && <p className="text-sm text-muted-foreground">Completed {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Europe/Oslo" }).format(new Date(task.completedAt))}</p>}
      {review.control && !onReload && <>
        {Object.keys(edits).length > 0 && <div className="space-y-1 text-sm">
          <p className="font-medium">{t("Saved values for fields you edited")}</p>
          <dl aria-label={t("Saved values for fields you edited")}>
            {savedFields.filter(([key]) => key in edits).map(([key, label, value]) => <div key={key} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-2">
              <dt className="text-muted-foreground">{t(label)}</dt><dd className="whitespace-pre-wrap break-words">{value || "—"}</dd>
            </div>)}
          </dl>
        </div>}
        {review.control}
      </>}
      <DialogFooter className={compact ? "sticky -bottom-6 z-10 -mx-6 -mb-6 flex-row justify-end border-t bg-popover px-6 py-3" : undefined}>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{descriptionOnly ? t("Close") : "Close"}</Button>
        {onReload ? <Button type="button" disabled={busy} onClick={onReload}>{t("Reload saved version")}</Button>
          : canEdit && <Button type="submit" disabled={busy || review.required}>{descriptionOnly ? t(busy ? "Saving…" : "Save description") : busy ? "Saving…" : "Save task"}</Button>}
      </DialogFooter>
    </form>
  </DialogContent></Dialog>;
}

interface ProjectEditorProps { project: Project | null; category: TaskCategory; members?: ProjectWorkspace["members"]; taskLeadCategories?: TaskCategory[]; initialDepartments?: string[]; busy: boolean; onSave: (mutation: ProjectMutation) => Promise<unknown>; onClose: () => void }
export function ProjectEditor(props: ProjectEditorProps) {
  return props.project ? <ExistingProjectEditor {...props} /> : <ProjectComposer {...props} members={props.members ?? []} taskLeadCategories={props.taskLeadCategories ?? []} />;
}
function ExistingProjectEditor({ project, category, members = [], busy, onSave, onClose }: ProjectEditorProps) {
  const [id] = useState(() => project?.id ?? crypto.randomUUID());
  const [revision] = useState(project?.revision ?? 0);
  const { t } = useMemberLanguage();
  const [draft, setDraft] = useState<ProjectInput>(() => project ? { ...project } : { name: "", description: "", category, departments: [], startDate: null, deadline: null });
  const notify = useNotify();
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    try { await onSave({ action: "save_project", id, expectedRevision: revision, project: validateProject(draft) }); }
    catch (error) { notify("Could not save project", error instanceof Error ? error.message : "Check the project details and try again.", { variant: "error", href: null }); }
  }
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="max-h-[90svh] overflow-y-auto" showCloseButton={!busy}>
    <DialogHeader><DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle><DialogDescription>{t("Group related work within the current season. Projects can span departments.")}</DialogDescription></DialogHeader>
    <form onSubmit={event => void submit(event)} className="space-y-4"><fieldset disabled={busy} className="space-y-4">
      <Field id="project-name" label="Project name"><Input id="project-name" autoFocus required maxLength={200} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></Field>
      <Field id="project-description" label="Description"><Textarea id="project-description" maxLength={2000} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} /></Field>
      <Field id="project-category" label="Area"><Choice id="project-category" disabled={busy} value={draft.category} options={categoryOptions} onChange={value => setDraft({ ...draft, category: value as TaskCategory })} /></Field>
      <Field id="project-departments" label={t("Departments")}><div id="project-departments" role="group" aria-label={t("Project departments")} className="grid gap-2 sm:grid-cols-2">{ORGANIZATION_DEPARTMENTS.map(name => <label key={name} className="flex items-center gap-2 text-sm"><Checkbox checked={draft.departments.includes(name)} disabled={busy} aria-label={name} onCheckedChange={checked => setDraft(previous => ({ ...previous, departments: checked === true ? [...previous.departments, name] : previous.departments.filter(value => value !== name) }))} />{name}</label>)}</div></Field>
      <Field id="project-priority" label="Priority"><Choice id="project-priority" disabled={busy} value={draft.priority ?? "normal"} options={TASK_PRIORITIES.map(value => ({ value, label: value === "normal" ? "Medium" : value[0].toUpperCase() + value.slice(1), icon: <PriorityGlyph priority={value} /> }))} onChange={value => setDraft({ ...draft, priority: value as ProjectInput["priority"] })} /></Field>
      <Field id="project-status" label="Status"><TaskStatusSelect id="project-status" disabled={busy} value={draft.status ?? "todo"} onChange={value => setDraft({ ...draft, status: value })} /></Field>
      <Field id="project-leads" label="Leads"><AssigneePicker id="project-leads" triggerLabel="Choose project leads" assignmentRole="lead" members={members} value={draft.leadIds ?? []} disabled={busy || members.length === 0} onChange={leadIds => setDraft({ ...draft, leadIds })} /></Field>
      <Field id="project-start" label="Start date"><Input id="project-start" type="date" min="2000-01-01" max={draft.deadline ?? "2100-12-31"} value={draft.startDate ?? ""} onChange={event => setDraft({ ...draft, startDate: event.target.value || null })} /></Field>
      <Field id="project-deadline" label="Project deadline"><Input id="project-deadline" type="date" min={draft.startDate ?? "2000-01-01"} max="2100-12-31" value={draft.deadline ?? ""} onChange={event => setDraft({ ...draft, deadline: event.target.value || null })} /></Field>
    </fieldset><DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save project"}</Button></DialogFooter></form>
  </DialogContent></Dialog>;
}
