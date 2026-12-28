import { useId } from "react";
import { Badge } from "@libs/components/ui/badge";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ListGroup, type useListGroups } from "./ListGroup";
import type { personalTaskGroups } from "./personal-task-view";
import { projectDateLabel } from "./ProjectIndicators";
import { TaskTypeLabel } from "./TaskFields";
import { TaskStatusControl, type SaveTaskStatus } from "./TaskStatus";
import type { ProjectWorkspace, Task } from "./types";

/** My tasks in one column. The same groups, filters and access as the table on wider screens. */
export function PhoneTaskList({ groups, disclosure, ...row }: {
  groups: ReturnType<typeof personalTaskGroups>;
  disclosure: ReturnType<typeof useListGroups>;
  workspace: ProjectWorkspace;
  busy: boolean;
  today: string;
  onOpen: (task: Task) => void;
  onStatusChange: SaveTaskStatus;
}) {
  const { t } = useMemberLanguage();
  return groups.map(group => (
    <section key={group.id} aria-label={t(group.label || "Tasks")}>
      {group.label && <ListGroup id={group.id} groups={disclosure} count={group.tasks.length}>
        <span className="truncate">{t(group.label)}</span>
      </ListGroup>}
      {(!group.label || disclosure.isOpen(group.id)) && <ul className="divide-y">
        {group.tasks.map(task => <PhoneTask key={task.id} task={task} {...row} />)}
      </ul>}
    </section>
  ));
}

function PhoneTask({ task, workspace, busy, today, onOpen, onStatusChange }: {
  task: Task;
  workspace: ProjectWorkspace;
  busy: boolean;
  today: string;
  onOpen: (task: Task) => void;
  onStatusChange: SaveTaskStatus;
}) {
  const { t, language } = useMemberLanguage();
  const id = useId();
  const closed = task.status === "done" || task.status === "cancelled";
  const overdue = !closed && !!task.deadline && task.deadline < today;
  const project = workspace.projects.find(item => item.id === task.projectId);
  const content = <>
    <span id={id} className={`max-w-full text-base leading-snug wrap-anywhere ${closed ? "text-muted-foreground line-through decoration-muted-foreground/50" : "font-medium"}`}>{task.title}</span>
    <span id={`${id}-details`} className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      {task.deadline && <time dateTime={task.deadline} className={overdue ? "text-[oklch(0.577_0.245_27.325)] dark:text-[#D18A8A]" : undefined}>{projectDateLabel(task.deadline, language)}</time>}
      <span className="wrap-anywhere">{task.followUpDealId ? t("Pipeline") : project?.name ?? t("No project")}</span>
      <TaskTypeLabel task={task} />
    </span>
    {task.status === "blocked" && <span className="flex max-w-full flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <Badge variant="secondary">{t("Blocked")}</Badge>
      {task.blockedReason && <span className="wrap-anywhere">{task.blockedReason}</span>}
    </span>}
  </>;
  const layout = "flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center gap-1 rounded-md py-1.5 text-left";
  return (
    <li className="flex items-start gap-1 px-1.5 py-1.5">
      <TaskStatusControl key={task.followUpDealId ? task.revision : undefined} task={task} workspace={workspace} busy={busy} onSave={onStatusChange} />
      {/* A follow-up opens in Pipeline, which phones do not have. It can still be completed here. */}
      {task.followUpDealId ? <div className={layout}>{content}</div> : (
        <button type="button" data-record-open={task.id} aria-labelledby={id} aria-describedby={`${id}-details`}
          className={`${layout} outline-none focus-visible:ring-2 focus-visible:ring-ring`} onClick={() => onOpen(task)}>{content}</button>
      )}
    </li>
  );
}
