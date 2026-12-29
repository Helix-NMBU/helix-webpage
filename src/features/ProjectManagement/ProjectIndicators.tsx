import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import {
  IconCircleMinus,
  IconCalendar,
  IconCircle,
  IconCircleCheck,
  IconCircleDotted,
  IconCircleHalf,
  IconCircleOff,
} from "@tabler/icons-react";
import { formatDate } from "./model";
import { PriorityGlyph } from "./PriorityGlyph";
import { STATUS_LABELS, type TaskPriority, type TaskStatus } from "./types";

const icons = {
  backlog: IconCircleDotted,
  todo: IconCircle,
  in_progress: IconCircleHalf,
  done: IconCircleCheck,
  blocked: IconCircleMinus,
  cancelled: IconCircleOff,
};
const colors = {
  backlog: "text-muted-foreground",
  todo: "text-muted-foreground",
  in_progress: "text-[#E8C141]",
  done: "text-[#616ACB]",
  blocked: "text-[#97A2B1]",
  cancelled: "text-muted-foreground",
};

export function TaskStatusIcon({ status }: { status: TaskStatus }) {
  const Icon = icons[status];
  return (
    <Icon
      aria-hidden="true"
      data-task-status={status}
      className={`size-4 shrink-0 ${colors[status]} ${status === "done" || status === "blocked" ? "[&>path:first-of-type]:fill-current [&>path:last-of-type]:stroke-background" : ""}`}
    >
      {status === "in_progress" && (
        <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none" />
      )}
    </Icon>
  );
}
export function TaskStatusIndicator({
  status,
  showLabel = true,
}: {
  status: TaskStatus;
  showLabel?: boolean;
}) {
  const { t } = useMemberLanguage();
  return (
    <span
      className="inline-flex items-center gap-2"
      title={t(STATUS_LABELS[status])}
      role={showLabel ? undefined : "img"}
      aria-label={showLabel ? undefined : t(STATUS_LABELS[status])}
    >
      <TaskStatusIcon status={status} />
      {showLabel && t(STATUS_LABELS[status])}
    </span>
  );
}

export const priorities: { value: TaskPriority; label: string }[] = [
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "normal", label: "Medium" },
  { value: "low", label: "Low" },
];
const compactDate = {
  en: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
  nb: new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "UTC" }),
};
const norwegianDate = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayDate = (value: string) => new Date(`${value}T12:00:00Z`);

export function projectDateLabel(date: string, language: "en" | "nb") {
  return language === "nb" ? norwegianDate.format(dayDate(date)) : formatDate(date);
}

/** Day and month, for dates in tables. */
export function compactDateLabel(date: string, language: "en" | "nb") {
  return compactDate[language].format(dayDate(date));
}

export function PriorityIndicator({ priority }: { priority: TaskPriority }) {
  const { t } = useMemberLanguage();
  const choice = priorities.find(item => item.value === priority)!;
  const label = t(`${choice.label} priority`);
  return <span className="inline-flex size-6 shrink-0 items-center justify-center text-muted-foreground" role="img" aria-label={label} title={label}><PriorityGlyph priority={priority} /></span>;
}

export function TargetDate({ deadline }: { deadline: string | null }) {
  const { language, t } = useMemberLanguage();
  return deadline ? <span className="inline-flex items-center gap-2"><IconCalendar aria-hidden="true" className="size-4 text-muted-foreground" /><time dateTime={deadline} title={projectDateLabel(deadline, language)}>{compactDate[language].format(dayDate(deadline))}</time></span> : <span>{t("No target date")}</span>;
}
