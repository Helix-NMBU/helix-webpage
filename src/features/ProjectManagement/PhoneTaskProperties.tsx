import type { ReactNode } from "react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { formatDate } from "./model";
import { projectDateLabel } from "./ProjectIndicators";
import { PriorityIndicator } from "./MilestoneTableControls";
import { taskTypeName } from "./TaskFields";
import { CATEGORY_LABELS, type ProjectWorkspace, type Task } from "./types";

/** Phones show these properties without editing them. Changing them stays on wider screens. */
export function PhoneTaskProperties({ task, workspace, members }: {
  task: Task; workspace: ProjectWorkspace; members: ProjectWorkspace["members"];
}) {
  const { t, language } = useMemberLanguage();
  const project = workspace.projects.find(item => item.id === task.projectId);
  const milestone = workspace.tasks.find(item => item.kind === "milestone" && item.id === task.milestoneId && item.projectId === task.projectId);
  const priority = t(task.priority === "normal" ? "Medium" : task.priority[0].toUpperCase() + task.priority.slice(1));
  const day = (value: string | null) => value ? <time dateTime={value}>{projectDateLabel(value, language)}</time> : t("Not set");
  const rows: [string, ReactNode][] = [
    ["Project", project?.name ?? t("No project")],
    ["Milestone", milestone?.title ?? t("No milestone")],
    ["Target date", day(task.deadline)],
    ["Start date", day(task.startDate)],
    ["Assignees", task.assigneeIds.map(id => members.find(member => member.id === id)?.name ?? t("Inactive member")).join(", ") || t("Unassigned")],
    ["Priority", <span className="inline-flex items-center gap-2"><PriorityIndicator priority={task.priority} />{priority}</span>],
    ["Department", project?.departments.join(", ") || t("No department")],
    ...(task.followUpDealId ? [] : [["Task type", taskTypeName(task.taskType ?? "general", language)] satisfies [string, ReactNode]]),
    ["Area", t(CATEGORY_LABELS[task.category])],
    ["Season", task.season],
    ...(task.partnerName ? [["Sponsor or partner", task.partnerName] satisfies [string, ReactNode]] : []),
    ...(task.historicalEstimate ? [["Estimated historical dates",
      `${formatDate(task.historicalEstimate.createdDate)} – ${formatDate(task.historicalEstimate.completedDate)}`] satisfies [string, ReactNode]] : []),
  ];
  return (
    <section aria-label={t("Properties")} className="space-y-4">
      <h2 className="text-base font-medium">{t("Properties")}</h2>
      <dl className="space-y-3 rounded-xl border bg-card p-4 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
            <dt className="text-muted-foreground">{t(label)}</dt>
            <dd className="min-w-0 wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
