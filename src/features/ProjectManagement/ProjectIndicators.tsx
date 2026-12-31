import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import {
  IconCircleMinus,
  IconCalendar,
  IconCircle,
  IconCircleCheck,
  IconCircleDotted,
  IconCircleOff,
} from "@tabler/icons-react";
import { formatDate } from "./model";
import { PriorityGlyph } from "./PriorityGlyph";
import { PRIORITY_LABELS, STATUS_LABELS, type TaskPriority, type TaskStatus } from "./types";

const icons = {
  backlog: IconCircleDotted,
  todo: IconCircle,
  done: IconCircleCheck,
  blocked: IconCircleMinus,
  cancelled: IconCircleOff,
};
const colors = {
  backlog: "text-muted-foreground",
  todo: "text-muted-foreground",
  in_progress: "text-[#E8C130]",
  done: "text-[#616ACB]",
  blocked: "text-[#97A2B1]",
  cancelled: "text-muted-foreground",
};

export function TaskStatusIcon({ status }: { status: TaskStatus }) {
  // Linear's 14px icon at its original size: a ring and a separate half disc.
  if (status === "in_progress") return (
    <svg viewBox="-1 -1 16 16" fill="none" aria-hidden="true" data-task-status={status} className={`size-4 shrink-0 ${colors[status]}`}>
      <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 3a4 4 0 0 1 0 8Z" fill="currentColor" />
    </svg>
  );
  const Icon = icons[status];
  return (
    <Icon
      aria-hidden="true"
      data-task-status={status}
      className={`size-4 shrink-0 ${colors[status]} ${status === "done" || status === "blocked" ? "[&>path:first-of-type]:fill-current [&>path:last-of-type]:stroke-background" : ""}`}
    />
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

export const priorities = (["urgent", "high", "normal", "low", "none"] as const)
  .map(value => ({ value, label: PRIORITY_LABELS[value] }));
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
  const label = t(priority === "none" ? "No priority" : `${PRIORITY_LABELS[priority]} priority`);
  return <span className="inline-flex size-6 shrink-0 items-center justify-center text-muted-foreground" role="img" aria-label={label} title={label}><PriorityGlyph priority={priority} /></span>;
}

export function TargetDate({ deadline }: { deadline: string | null }) {
  const { language, t } = useMemberLanguage();
  return deadline ? <span className="inline-flex items-center gap-2"><IconCalendar aria-hidden="true" className="size-4 text-muted-foreground" /><time dateTime={deadline} title={projectDateLabel(deadline, language)}>{compactDate[language].format(dayDate(deadline))}</time></span> : <span>{t("No target date")}</span>;
}

const createdDate = {
  en: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/Oslo" }),
  nb: new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "Europe/Oslo" }),
};
export function CreatedDate({ value }: { value?: string | null }) {
  const { language, t } = useMemberLanguage();
  return value ? <time dateTime={value} className="shrink-0">{t("Created")} {createdDate[language].format(new Date(value))}</time> : null;
}
