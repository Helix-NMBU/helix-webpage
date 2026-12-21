import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { eligibleAssignees, moduleTeams } from "./module-task-scope";
import { PriorityGlyph } from "../ProjectManagement/PriorityGlyph";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@libs/components/ui/popover";
import { Label } from "@libs/components/ui/label";
import { Switch } from "@libs/components/ui/switch";
import { TaskLayoutSwitch } from "../ProjectManagement/TaskLayoutSwitch";
import { Choice, Field } from "../ProjectManagement/TaskFields";
import {
  STATUS_LABELS,
  TASK_STATUSES,
  TASK_TYPES,
  TASK_TYPE_LABELS,
  type ProjectWorkspace,
} from "../ProjectManagement/types";
import type { ProjectTaskView } from "./project-task-view";

export function ProjectTaskViewMenu({
  moduleFilters = false,
  filterByType = false,
  workspace,
  options,
  onChange,
  onReset,
}: {
  moduleFilters?: boolean;
  filterByType?: boolean;
  workspace: ProjectWorkspace;
  options: ProjectTaskView;
  onChange: (key: string, value: string) => void;
  onReset: () => void;
}) {
  const { t } = useMemberLanguage();
  const active =
    (moduleFilters && (options.project !== "all" || options.team !== "all" || options.deadline !== "all")) ||
    options.taskType !== "all" ||
    options.status !== "all" ||
    options.priority !== "all" ||
    options.assignee !== "all" ||
    !options.completed;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <MemberIconButton
          icon={IconAdjustmentsHorizontal}
          label="Project task filters and view"
          variant="outline"
          aria-description={active ? t("Filters active") : undefined}
          className={active ? "relative after:absolute after:right-1 after:top-1 after:size-1.5 after:rounded-full after:bg-primary" : undefined}
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[min(80svh,var(--radix-popover-content-available-height))] w-80 space-y-4 overflow-y-auto"
      >
        <TaskLayoutSwitch
          value={options.view}
          onChange={(value) => onChange("view", value)}
        />
        <div className="space-y-3 [&>div]:grid [&>div]:grid-cols-[5.5rem_minmax(0,1fr)] [&>div]:items-center [&>div]:gap-3 [&>div]:space-y-0 [&_label]:text-xs [&_label]:text-muted-foreground">
          <Field id="project-task-group" label={t("Grouping")}>
            <Choice
              id="project-task-group"
              value={options.view === "board" ? "status" : options.group}
              disabled={options.view === "board"}
              onChange={(value) => onChange("group", value)}
              options={[
                { value: "status", label: t("Status") },
                { value: "none", label: t("No grouping") },
              ]}
            />
          </Field>
          {filterByType && <Field id="project-task-type" label={t("Task type")}>
            <Choice id="project-task-type" value={options.taskType} onChange={value => onChange("type", value)}
              options={[
                { value: "all", label: t("All task types") },
                ...TASK_TYPES.map(value => ({ value, label: t(TASK_TYPE_LABELS[value]) })),
              ]} />
          </Field>}
          {moduleFilters && <>
            <Field id="project-task-project" label={t("Project")}>
              <Choice id="project-task-project" value={options.project} onChange={value => onChange("project", value)}
                options={[{ value: "all", label: t("All projects") }, ...workspace.projects.map(p => ({ value: p.id, label: p.name }))]} />
            </Field>
            <Field id="project-task-team" label={t("Department")}>
              <Choice id="project-task-team" value={options.team} onChange={value => onChange("team", value)}
                options={[{ value: "all", label: t("All departments") }, ...moduleTeams(workspace).map(team => ({ value: team.id, label: team.name }))]} />
            </Field>
            <Field id="project-task-deadline" label={t("Deadline")}>
              <Choice id="project-task-deadline" value={options.deadline} onChange={value => onChange("deadline", value)}
                options={[
                  { value: "all", label: t("Any date") },
                  { value: "overdue", label: t("Overdue") },
                  { value: "week", label: t("Next 7 days") },
                  { value: "none", label: t("No deadline") },
                ]} />
            </Field>
          </>}
          <Field id="project-task-status" label={t("Status")}>
            <Choice
              id="project-task-status"
              value={options.status}
              onChange={(value) => onChange("status", value)}
              options={[
                { value: "all", label: t("All statuses") },
                ...TASK_STATUSES.map((value) => ({
                  value,
                  label: t(STATUS_LABELS[value]),
                })),
              ]}
            />
          </Field>
          <Field
            id="project-task-assignee"
            label={t("Assignee")}
          >
            <Choice
              id="project-task-assignee"
              value={options.assignee}
              onChange={(value) => onChange("assignee", value)}
              options={[
                {
                  value: "all",
                  label: t("All assignees"),
                },
                { value: "none", label: t("Unassigned") },
                ...(moduleFilters ? eligibleAssignees(workspace) : workspace.members).map((member) => ({
                  value: member.id,
                  label: member.name,
                })),
              ]}
            />
          </Field>
          <Field id="project-task-priority" label={t("Priority")}>
            <Choice
              id="project-task-priority"
              value={options.priority}
              onChange={(value) => onChange("priority", value)}
              options={[
                { value: "all", label: t("All priorities") },
                ...(["urgent", "high", "normal", "low"] as const).map((value) => ({
                  value,
                  icon: <PriorityGlyph priority={value} />,
                  label: t(value === "normal" ? "Medium" : value[0].toUpperCase() + value.slice(1)),
                })),
              ]}
            />
          </Field>
          <Field id="project-task-sort" label={t("Ordering")}>
            <Choice
              id="project-task-sort"
              value={options.sort}
              onChange={(value) => onChange("sort", value)}
              options={[
                { value: "deadline", label: t("Due date") },
                { value: "title", label: t("Title") },
                { value: "priority", label: t("Priority") },
                { value: "created", label: t("Newest first") },
              ]}
            />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="project-task-completed" className="font-normal">
            {t("Completed tasks")}
          </Label>
          <Switch
            id="project-task-completed"
            checked={options.completed}
            onCheckedChange={(value) =>
              onChange("completed", value ? "show" : "hide")
            }
          />
        </div>
        <Button variant="ghost" className="w-full border-t" onClick={onReset}>
          {t("Reset task filters")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
