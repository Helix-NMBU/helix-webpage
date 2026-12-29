import type { ReactNode } from "react";
import {
  IconCube,
  IconDiamonds,
  IconDots,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@libs/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@libs/components/ui/select";
import { AssigneePicker } from "./TaskAssignees";
import { Field } from "./TaskFields";
import { TaskStatusIcon } from "./TaskStatus";
import { PriorityIndicator } from "./MilestoneTableControls";
import { PriorityGlyph } from "./PriorityGlyph";
import {
  STATUS_LABELS,
  TASK_WORKFLOW_STATUSES,
  TASK_PRIORITIES,
  type TaskInput,
  type ProjectWorkspace,
} from "./types";
import { projectDateLabel } from "./ProjectIndicators";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { compatibleMilestones } from "./progress";
function AttributeChoice({
  id,
  label,
  value,
  icon,
  options,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  icon: ReactNode;
  options: { value: string; label: string; icon?: ReactNode }[];
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        id={id}
        aria-label={label}
        className="max-w-60 gap-2 rounded-full bg-muted/40 px-3 shadow-none [&>svg:last-child]:hidden"
      >
        <span aria-hidden="true" className="shrink-0 text-muted-foreground">
          {icon}
        </span>
        <SelectValue className="min-w-0 truncate">{options.find(option => option.value === value)?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            <span className="flex items-center gap-2">{option.icon}{option.label}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function TaskComposerAttributes({
  draft,
  workspace,
  projects,
  ownOnly,
  personal,
  busy,
  details,
  onDetails,
  onChange,
}: {
  draft: TaskInput;
  workspace: ProjectWorkspace;
  projects: ProjectWorkspace["projects"];
  /** The member can add tasks here only for themselves. */
  ownOnly: boolean;
  /** Opened from My tasks, so the reason is the page and not the member's access. */
  personal: boolean;
  busy: boolean;
  details: boolean;
  onDetails: () => void;
  onChange: <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => void;
}) {
  const { t, language } = useMemberLanguage();
  const milestones = compatibleMilestones(workspace.tasks, draft);
  return (
    <div className="flex flex-wrap items-center gap-2 px-6 py-3">
      <AttributeChoice
        id="new-task-status"
        label={t("Status")}
        value={draft.status}
        onChange={(value) => onChange("status", value as TaskInput["status"])}
        icon={<TaskStatusIcon status={draft.status} />}
        disabled={busy}
        options={TASK_WORKFLOW_STATUSES.map((value) => ({
          value,
          label: t(STATUS_LABELS[value]),
          icon: <TaskStatusIcon status={value} />,
        }))}
      />
      <AttributeChoice
        id="new-task-priority"
        label={t("Priority")}
        value={draft.priority}
        onChange={(value) =>
          onChange("priority", value as TaskInput["priority"])
        }
        icon={<PriorityIndicator priority={draft.priority} />}
        disabled={busy}
        options={TASK_PRIORITIES.map((value) => ({
          value,
          icon: <PriorityGlyph priority={value} />,
          label: t(value === "normal" ? "Medium" : value[0].toUpperCase() + value.slice(1)),
        }))}
      />
      <div title={ownOnly ? t(personal ? "Tasks you add from My tasks are assigned to you." : "Only project or department Leads can assign tasks to others.") : undefined} className="max-w-56 [&>button]:w-auto [&>button]:min-w-32 [&>button]:rounded-full [&>button]:bg-muted/40">
        <AssigneePicker
          assignmentRole={draft.kind === "milestone" ? "lead" : "assignee"}
          id="new-task-assignee"
          disabled={busy || ownOnly}
          value={draft.assigneeIds}
          onChange={(value) => onChange("assigneeIds", value)}
          members={workspace.members}
        />
      </div>
      <AttributeChoice
        id="new-task-project"
        label={t("Related project")}
        value={draft.projectId ?? "none"}
        onChange={(value) =>
          onChange("projectId", value === "none" ? null : value)
        }
        icon={<IconCube className="size-4" />}
        disabled={busy}
        options={[
          { value: "none", label: t("Choose project") },
          ...projects.map((project) => ({ value: project.id, label: project.name })),
        ]}
      />
      {draft.kind === "task" && (
        <AttributeChoice
          id="new-task-milestone"
          label={t("Milestone")}
          value={draft.milestoneId ?? "none"}
          onChange={(value) =>
            onChange("milestoneId", value === "none" ? null : value)
          }
          icon={<IconDiamonds className="size-4" />}
          disabled={busy}
          options={[
            { value: "none", label: t("Choose milestone") },
            ...milestones.map((item) => ({
              value: item.id,
              label: item.title,
            })),
          ]}
        />
      )}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            className="h-9 rounded-full bg-muted/40 px-3 font-normal"
          >
            {draft.deadline ? projectDateLabel(draft.deadline, language) : t("Due date")}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64" align="start">
          <Field id="new-task-deadline" label={t("Due date")}>
            <Input
              id="new-task-deadline"
              type="date"
              disabled={busy}
              min={draft.startDate ?? "2000-01-01"}
              max="2100-12-31"
              value={draft.deadline ?? ""}
              onChange={(event) =>
                onChange("deadline", event.target.value || null)
              }
            />
          </Field>
        </PopoverContent>
      </Popover>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        disabled={busy}
        aria-label={t(details ? "Fewer details" : "More details")}
        title={t(details ? "Fewer details" : "More details")}
        aria-expanded={details}
        className="size-9 rounded-full bg-muted/40"
        onClick={onDetails}
      >
        <IconDots aria-hidden="true" className="size-4" />
      </Button>
    </div>
  );
}
