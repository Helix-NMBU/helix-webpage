import { useId, useState } from "react";
import { IconCalendar } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Checkbox } from "@libs/components/ui/checkbox";
import { DatePicker } from "@libs/components/ui/date-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@libs/components/ui/select";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { AssigneeAvatars, AssigneePicker } from "../ProjectManagement/TaskAssignees";
import {
  PriorityIndicator,
  compactDateLabel,
  TargetDate,
  TaskStatusIcon,
  TaskStatusIndicator,
} from "../ProjectManagement/ProjectIndicators";
import { PriorityPicker } from "../ProjectManagement/PriorityPicker";
import { boardPill } from "../ProjectManagement/board-card";
import { validateProject } from "../ProjectManagement/model";
import {
  ORGANIZATION_DEPARTMENTS,
  STATUS_LABELS,
  TASK_WORKFLOW_STATUSES,
  type ProjectInput,
} from "../ProjectManagement/types";
import { useWorkspace } from "./WorkspaceContext";
import { DepartmentIcons } from "./DepartmentIcons";
import type { WorkspaceDirectory, WorkspaceProject } from "./types";
import type { ProjectColumn } from "./project-view";
import { canEditProject } from "./access";

export function useProjectEdit(directory: WorkspaceDirectory) {
  const session = useWorkspace();
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  async function save(project: WorkspaceProject, changes: Partial<ProjectInput>) {
    if (!session || busy || !canEditProject(project, directory)) return false;
    setBusy(true);
    try {
      await session.saveProject({
        action: "save_project",
        id: project.id,
        expectedRevision: project.revision,
        project: validateProject({ ...project, ...changes }),
      });
      return true;
    } catch (error) {
      notify(t("Could not save project"), error instanceof Error ? error.message : t("Try again."), {
        variant: "error",
        action: { label: t("Reload projects"), onClick: () => void session.refresh() },
      });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { directory, busy, save };
}
export type ProjectEdit = ReturnType<typeof useProjectEdit>;

export function ProjectProperty({
  project,
  edit,
  field,
  compact = false,
  card = false,
}: {
  project: WorkspaceProject;
  edit: ProjectEdit;
  field: ProjectColumn;
  compact?: boolean;
  /** Shows the property as a short pill on a board card. */
  card?: boolean;
}) {
  const id = useId();
  const { directory, busy } = edit;
  const { t, language } = useMemberLanguage();
  const [leads, setLeads] = useState<string[]>();
  const [departments, setDepartments] = useState<string[]>();
  const canEdit = canEditProject(project, directory);
  const save = (changes: Partial<ProjectInput>) => edit.save(project, changes);
  const status = project.status ?? "todo";
  const priority = project.priority ?? "normal";
  const trigger =
    "h-7! gap-1.5 rounded-md border-0 bg-transparent px-1 shadow-none hover:bg-muted dark:bg-transparent dark:hover:bg-muted [&>svg:last-child]:hidden";
  switch (field) {
    case "status": {
      const display = <TaskStatusIndicator status={status} showLabel={!compact} />;
      return canEdit ? (
        <Select
          value={status}
          disabled={busy}
          onValueChange={(value) => void save({ status: value as ProjectInput["status"] })}
        >
          <SelectTrigger aria-label={t("Change status for {title}", { title: project.name })} className={trigger}>
            {display}
          </SelectTrigger>
          <SelectContent position="popper" align="start" sideOffset={4} className="min-w-40">
            {[...TASK_WORKFLOW_STATUSES, ...(status === "cancelled" ? ["cancelled" as const] : [])].map(
              (value) => (
                <SelectItem key={value} value={value}>
                  <span className="flex items-center gap-2">
                    <TaskStatusIcon status={value} />
                    {t(STATUS_LABELS[value])}
                  </span>
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
      ) : (
        display
      );
    }
    case "priority":
      return canEdit ? (
        <PriorityPicker
          label={t("Change priority for {title}", { title: project.name })}
          value={priority}
          disabled={busy}
          variant={card ? "card" : "compact"}
          onChange={(value) => save({ priority: value })}
        />
      ) : (
        <span className={card ? "inline-flex rounded-full border" : undefined}>
          <PriorityIndicator priority={priority} />
        </span>
      );
    case "leads":
      return canEdit ? (
        <AssigneePicker
          id={id}
          inline
          inlineShowNames={!compact}
          inlineMaxVisible={compact ? 1 : 3}
          inlineShowOverflowCount={!compact}
          emptyIcon
          circular={compact}
          compact={compact}
          assignmentRole="lead"
          members={directory.members}
          value={leads ?? project.leadIds ?? []}
          disabled={busy}
          onChange={setLeads}
          onOpenChange={() => setLeads(undefined)}
          triggerLabel={t("Change leads for {project}", { project: project.name })}
          groupLabel={t("Project leads")}
          onCommit={(leadIds) => save({ leadIds })}
        />
      ) : (
        <AssigneeAvatars
          assigneeIds={project.leadIds ?? []}
          members={directory.members}
          assignmentRole="lead"
          maxVisible={compact ? 1 : 3}
          showNames={!compact}
        />
      );
    case "start":
    case "deadline": {
      const key = field === "start" ? "startDate" : "deadline";
      const value = project[key] ?? null;
      return canEdit ? (
        <DatePicker
          label={t(field === "start" ? "Change start date for {title}" : "Change target date for {title}", { title: project.name })}
          value={value}
          disabled={busy}
          placeholder={card ? "" : t("Not set")}
          icon={card && <IconCalendar aria-hidden="true" className="size-3.5" />}
          format={card ? (date) => compactDateLabel(date, language) : undefined}
          className={card ? `${boardPill} min-h-0 border-border py-0 text-muted-foreground` : undefined}
          onChange={(date) => save({ [key]: date })}
        />
      ) : value ? (
        <span className={card ? boardPill : undefined}>
          <TargetDate deadline={value} />
        </span>
      ) : (
        !card && t("Not set")
      );
    }
    case "department": {
      const display = project.departments.join(", ") || t("No department");
      const content = card ? <DepartmentIcons names={project.departments} compact /> : display;
      return canEdit ? (
        <Popover
          open={!!departments}
          onOpenChange={(open) => {
            if (!busy) setDepartments(open ? project.departments : undefined);
          }}
        >
          <PopoverTrigger asChild>
            <Button
              disabled={busy}
              variant="ghost"
              size="sm"
              className={
                card
                  ? `${boardPill} border-border`
                  : "h-auto w-full max-w-48 justify-start px-1 py-1 text-left font-normal whitespace-normal"
              }
              aria-label={t("Change departments for {name}, {departments}", { name: project.name, departments: display })}
            >
              {content}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-72 p-2">
            {ORGANIZATION_DEPARTMENTS.map((name) => (
              <label
                key={name}
                className="flex cursor-pointer items-center gap-2 rounded-md p-2 text-sm hover:bg-accent"
              >
                <Checkbox
                  checked={departments?.includes(name)}
                  disabled={busy}
                  onCheckedChange={(checked) =>
                    setDepartments((current) =>
                      checked ? [...(current ?? []), name] : current?.filter((item) => item !== name),
                    )
                  }
                />
                {name}
              </label>
            ))}
            <div className="mt-2 flex justify-end gap-2 border-t pt-2">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDepartments(undefined)}>
                {t("Cancel")}
              </Button>
              <Button
                size="sm"
                disabled={busy}
                onClick={async () => {
                  if (await save({ departments })) setDepartments(undefined);
                }}
              >
                {t("Save")}
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      ) : (
        <span className={card ? boardPill : undefined}>{content}</span>
      );
    }
    case "tasks":
      return <span className="tabular-nums">{project.total}</span>;
    case "milestones":
      return project.milestones[0]?.title;
  }
}

export function ProjectTimelineProperties({
  project,
  directory,
}: {
  project: WorkspaceProject;
  directory: WorkspaceDirectory;
}) {
  const edit = useProjectEdit(directory);
  return (
    <>
      {(["status", "priority", "leads"] as const).map((field) => (
        <span
          key={field}
          className="flex w-6 shrink-0 items-center justify-center [&_[data-slot=avatar]]:size-5"
        >
          <ProjectProperty project={project} edit={edit} field={field} compact />
        </span>
      ))}
    </>
  );
}
