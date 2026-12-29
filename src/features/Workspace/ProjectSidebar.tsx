import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ProjectBudgetWidget } from "./ProjectBudgetWidget";
import type { ReactNode } from "react";
import { useState } from "react";
import { IconDiamonds, IconPlus } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { PropertyWidget as Widget } from "../MemberPlatform/PropertyWidget";
import { AssigneeAvatars, AssigneePicker } from "../ProjectManagement/TaskAssignees";
import { ProgressRing } from "../ProjectManagement/ProgressRing";
import { ProgressChart } from "../ProjectManagement/OverviewProgress";
import {
  priorities,
  PriorityIndicator,
  TargetDate,
} from "../ProjectManagement/ProjectIndicators";
import {
  CATEGORY_LABELS,
  ORGANIZATION_DEPARTMENTS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TASK_WORKFLOW_STATUSES,
  STATUS_LABELS,
  type ProjectInput,
  type ProjectWorkspace,
  type Task,
} from "../ProjectManagement/types";
import { summarize } from "../ProjectManagement/model";
import { milestoneProgress } from "../ProjectManagement/progress";
import { getDepartmentIcon } from "./department-icons";
import type { WorkspaceDirectory, WorkspaceProject } from "./types";
import { ProjectDatePicker } from "../ProjectManagement/ProjectDatePicker";
import { PriorityGlyph } from "../ProjectManagement/PriorityGlyph";
import { TaskStatusIcon, TaskStatusIndicator } from "../ProjectManagement/TaskStatus";
import { ProjectVehicleField } from "../VehicleCatalog/ProjectVehicleField";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-2 text-sm">
      <dt className="flex min-h-8 items-center text-muted-foreground">{label}</dt>
      <dd className="flex min-h-8 min-w-0 items-center [&>div]:max-w-full">{children}</dd>
    </div>
  );
}
function DepartmentIcons({ names }: { names: string[] }) {
  const { t } = useMemberLanguage();
  return names.length ? <span className="inline-flex flex-wrap items-center gap-2">{names.map(name => {
    const Icon = getDepartmentIcon(name);
    return <span key={name} title={name} role="img" aria-label={name}><Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /></span>;
  })}</span> : <span className="text-muted-foreground">{t("No department")}</span>;
}
export function ProjectSidebar({
  project,
  directory,
  workspace,
  tasks,
  milestones,
  selectedMilestone,
  onSelect,
  onSaveProject,
  canEdit,
  canCreate,
  busy,
  onCreateMilestone,
  stackOnNarrow = false,
}: {
  stackOnNarrow?: boolean;
  project: WorkspaceProject;
  directory: WorkspaceDirectory;
  workspace: ProjectWorkspace | null;
  tasks: Task[];
  milestones: Task[];
  selectedMilestone: string | null;
  onSelect: (id: string) => void;
  onSaveProject: (changes: Partial<ProjectInput>) => Promise<boolean>;
  canEdit: boolean;
  canCreate: boolean;
  busy: boolean;
  onCreateMilestone: () => void;
}) {
  const { t } = useMemberLanguage();
  const [leadDraft, setLeadDraft] = useState(project.leadIds ?? []);
  const [departmentDraft, setDepartmentDraft] = useState(project.departments);
  const [departmentsOpen, setDepartmentsOpen] = useState(false);
  const progress = workspace
    ? summarize(tasks)
    : {
        done: project.done,
        total: project.total,
        percent: project.total
          ? Math.round((project.done / project.total) * 100)
          : 0,
      };
  const status = project.status ?? "todo";
  const priorityLabel = (value = "normal") => t(priorities.find(item => item.value === value)?.label ?? "Medium");
  const assignees = [...new Set(tasks.flatMap((task) => task.assigneeIds))];
  const ids = new Set(tasks.map((task) => task.id));
  const chart = workspace
    ? {
        ...workspace,
        tasks: tasks,
        progressEvents: workspace.progressEvents.filter((event) =>
          ids.has(event.taskId),
        ),
      }
    : null;
  const loose = tasks.filter((task) => !task.milestoneId).length;
  const milestoneRows = workspace ? milestones : project.milestones;
  return (
    <aside
      tabIndex={0}
      aria-label={t("Project details")}
      className={`min-w-0 space-y-3 md:pb-2 md:pr-2 ${stackOnNarrow ? "xl:min-h-0 xl:overflow-y-auto xl:overscroll-y-contain" : "md:min-h-0 md:overflow-y-auto md:overscroll-y-contain"}`}
    >
      <Widget
        title={t("Properties")}
      >
        <dl>
          <Property label={t("Vehicle system")}><ProjectVehicleField key={project.id} projectId={project.id} busy={busy} /></Property>
          <Property label={t("Status")}>
            {canEdit ? <Select value={status} disabled={busy} onValueChange={value => void onSaveProject({ status: value as ProjectInput["status"] })}><SelectTrigger size="sm" aria-label={t("Project status")} className="-mx-2 w-auto gap-2 border-transparent bg-transparent px-2 shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted [&>svg:last-child]:opacity-0"><TaskStatusIcon status={status} /><SelectValue /></SelectTrigger><SelectContent>{[...TASK_WORKFLOW_STATUSES, ...(status === "cancelled" ? ["cancelled" as const] : [])].map(value => <SelectItem key={value} value={value}>{t(STATUS_LABELS[value])}</SelectItem>)}</SelectContent></Select> : <TaskStatusIndicator status={status} />}
          </Property>
          <Property label={t("Priority")}>
            {canEdit ? <Select value={project.priority ?? "normal"} disabled={busy} onValueChange={value => void onSaveProject({ priority: value as ProjectInput["priority"] })}>
              <SelectTrigger size="sm" aria-label={t("Project priority")} className="-mx-2 w-auto gap-2 border-transparent bg-transparent px-2 shadow-none hover:bg-muted focus-visible:bg-muted dark:bg-transparent dark:hover:bg-muted [&>svg:last-child]:opacity-0"><PriorityIndicator priority={project.priority ?? "normal"} /><SelectValue>{priorityLabel(project.priority)}</SelectValue></SelectTrigger>
              <SelectContent>{TASK_PRIORITIES.map(priority => <SelectItem key={priority} value={priority}><span className="flex items-center gap-2"><PriorityGlyph priority={priority} />{priorityLabel(priority)}</span></SelectItem>)}</SelectContent>
            </Select> : <span className="inline-flex items-center gap-2"><PriorityIndicator priority={project.priority ?? "normal"} />{priorityLabel(project.priority)}</span>}
          </Property>
          <Property label={t("Leads")}>
            {canEdit ? <AssigneePicker id={`project-leads-${project.id}`} assignmentRole="lead" members={directory.members} value={leadDraft} onChange={setLeadDraft} disabled={busy} inline inlineShowNames={false} triggerLabel={t("Edit project leads")} onOpenChange={() => setLeadDraft(project.leadIds ?? [])} onCommit={leadIds => onSaveProject({ leadIds })} /> : <AssigneeAvatars assigneeIds={project.leadIds ?? []} members={directory.members} assignmentRole="lead" />}
          </Property>
          <Property label={t("Assignees")}>
            <AssigneeAvatars
              assigneeIds={assignees}
              members={workspace?.members ?? directory.members}
              showNames
            />
          </Property>
          <Property label={t("Start date")}>
            {canEdit ? <ProjectDatePicker id={`project-start-${project.id}`} label={t("Set start date")} value={project.startDate ?? null} minimum="2000-01-01" maximum={project.deadline ?? "2100-12-31"} disabled={busy} inline onChange={startDate => void onSaveProject({ startDate })} /> : project.startDate ? <TargetDate deadline={project.startDate} /> : <span className="text-muted-foreground">{t("Not set")}</span>}
          </Property>
          <Property label={t("Target date")}>
            {canEdit ? <ProjectDatePicker id={`project-deadline-${project.id}`} label={t("Set target date")} value={project.deadline} minimum={project.startDate ?? "2000-01-01"} disabled={busy} inline onChange={deadline => void onSaveProject({ deadline })} /> : <TargetDate deadline={project.deadline} />}
          </Property>
          <Property label={t("Department")}>
            {canEdit ? <Popover open={departmentsOpen} onOpenChange={open => { setDepartmentsOpen(open); setDepartmentDraft(project.departments); }}>
              <PopoverTrigger asChild><Button type="button" variant="ghost" className="-mx-2 h-auto justify-start px-2 py-1 font-normal" disabled={busy} aria-label={t("Edit project departments for {name}", { name: project.name })}><DepartmentIcons names={project.departments} /></Button></PopoverTrigger>
              <PopoverContent align="start" className="w-72 p-2"><div role="group" aria-label={t("Project departments")}>{ORGANIZATION_DEPARTMENTS.map(name => <label key={name} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-accent"><Checkbox checked={departmentDraft.includes(name)} disabled={busy} aria-label={name} onCheckedChange={checked => setDepartmentDraft(values => checked === true ? [...values, name] : values.filter(value => value !== name))} />{name}</label>)}</div><div className="mt-2 flex justify-end gap-2 border-t pt-2"><Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => { setDepartmentDraft(project.departments); setDepartmentsOpen(false); }}>{t("Cancel")}</Button><Button type="button" size="sm" disabled={busy} onClick={() => void onSaveProject({ departments: departmentDraft }).then(saved => { if (saved) setDepartmentsOpen(false); })}>{t("Save")}</Button></div></PopoverContent>
            </Popover> : <DepartmentIcons names={project.departments} />}
          </Property>
          <Property label={t("Area")}>
            {canEdit ? <Select value={project.category} disabled={busy} onValueChange={value => void onSaveProject({ category: value as ProjectInput["category"] })}><SelectTrigger size="sm" aria-label={t("Project area")} className="-mx-2 w-auto gap-2 border-transparent bg-transparent px-2 shadow-none hover:bg-muted focus-visible:bg-muted dark:bg-transparent dark:hover:bg-muted [&>svg:last-child]:opacity-0"><SelectValue /></SelectTrigger><SelectContent>{TASK_CATEGORIES.map(category => <SelectItem key={category} value={category}>{t(CATEGORY_LABELS[category])}</SelectItem>)}</SelectContent></Select> : t(CATEGORY_LABELS[project.category])}
          </Property>
          <Property label={t("Season")}>{project.season}</Property>
        </dl>
      </Widget>
      <Widget
        title={t("Milestones")}
        action={
          canCreate ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-6"
              aria-label={t("New project milestone")}
              disabled={busy}
              onClick={onCreateMilestone}
            >
              <IconPlus aria-hidden="true" className="size-3.5" />
            </Button>
          ) : undefined
        }
      >
        <div className="-mx-2 space-y-1">
          {milestoneRows.map((milestone) => {
            const result = workspace
              ? milestoneProgress(workspace.tasks, milestone.id)
              : null;
            const active = selectedMilestone === milestone.id;
            const content = (
              <>
                <IconDiamonds
                  aria-hidden="true"
                  fill={active ? "currentColor" : "none"}
                  className={`size-4 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`}
                />
                <span
                  className="min-w-0 flex-1 truncate"
                  title={milestone.title}
                >
                  {milestone.title}
                </span>
                {result && (
                  <span
                    className="text-xs tabular-nums text-muted-foreground"
                    title={t("{done} of {total} tasks complete", { done: result.done, total: result.total })}
                  >
                    {result.percent}%
                    <span className="ml-1 text-[10px]">{t("of {total}", { total: result.total })}</span>
                  </span>
                )}
              </>
            );
            return workspace ? (
              <button
                key={milestone.id}
                type="button"
                aria-pressed={active}
                aria-label={t("Filter tasks by milestone {name}", { name: milestone.title })}
                className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted ${active ? "bg-muted ring-1 ring-border" : ""}`}
                onClick={() => onSelect(milestone.id)}
              >
                {content}
              </button>
            ) : (
              <div
                key={milestone.id}
                className="flex items-center gap-2 px-2 py-1.5 text-sm"
              >
                {content}
              </div>
            );
          })}
          {loose > 0 && (
            <button
              type="button"
              aria-pressed={selectedMilestone === "none"}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted ${selectedMilestone === "none" ? "bg-muted ring-1 ring-border" : ""}`}
              onClick={() => onSelect("none")}
            >
              <span>{t("No milestone")}</span>
              <span className="text-xs tabular-nums">{loose}</span>
            </button>
          )}
          {!milestoneRows.length && (
            <p className="px-2 py-2 text-sm text-muted-foreground">
              {t("No milestones yet.")}
            </p>
          )}
        </div>
      </Widget>
      <Widget title={t("Progress")}>
        <div className="mb-4 flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            {t("{done} of {total} tasks complete", { done: progress.done, total: progress.total })}
          </span>
          <ProgressRing
            label={t("{name} progress", { name: project.name })}
            {...progress}
            showTotal={false}
          />
        </div>
        {chart ? (
          <ProgressChart workspace={chart} compact={false} deadline={project.deadline} startDate={project.startDate} />
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("Recorded history requires project task access.")}
          </p>
        )}
      </Widget>
      <ProjectBudgetWidget key={`${directory.viewerId}:${project.id}`} projectId={project.id} viewerId={directory.viewerId} />
    </aside>
  );
}
