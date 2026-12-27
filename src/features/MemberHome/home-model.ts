import type { CalendarEvent } from "../MemberPlatform/calendar-api";
import { localDate, occursOn, offsetDay } from "../MemberPlatform/calendar-api";
import { isOpen, taskUrgency } from "../ProjectManagement/model";
import { assignedTasks } from "../ProjectManagement/personal-task-view";
import type { ProjectWorkspace, Task } from "../ProjectManagement/types";
import type { RequestList, RequestSummary } from "../SponsorWorkspace/request-types";

export const HOME_LIMIT = 5;
export const HOME_EVENTS = 6;

/** Overdue work needs attention. Everything else stays in the task list, undated work last. */
export function homeTasks(workspace: ProjectWorkspace, today: string) {
  const open = assignedTasks(workspace).filter(isOpen).sort((a, b) =>
    (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999") || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const overdue: Task[] = [], next: Task[] = [];
  for (const task of open) (taskUrgency(task, today) === "overdue" ? overdue : next).push(task);
  return { overdue, next };
}

/** Requests Helix must act on: your own, and new ones nobody has taken. Input needed waits for the partner. */
export function waitingRequests({ requests, administrators }: RequestList, email: string): RequestSummary[] {
  const viewer = administrators.find(admin => admin.email === email.trim().toLowerCase());
  return requests
    .filter(({ status, assignedAdminId }) => (status === "submitted" || status === "under_review")
      && (!assignedAdminId || assignedAdminId === viewer?.id))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

function startsAt(event: CalendarEvent) {
  return Date.parse(event.start.dateTime ?? `${event.start.date}T00:00`);
}

export function daysOverdue(deadline: string, today: string) {
  return Math.round((Date.parse(today) - Date.parse(deadline)) / 86_400_000);
}

const byStart = (a: CalendarEvent, b: CalendarEvent) => Number(!!a.start.dateTime) - Number(!!b.start.dateTime)
  || startsAt(a) - startsAt(b) || a.id.localeCompare(b.id);
/** Everything that covers one day, including events that began earlier or have finished. */
export function eventsOn(events: CalendarEvent[], day: string) {
  return events.filter(event => occursOn(event, day)).sort(byStart);
}

/** The Monday that starts the six-week grid of a month such as 2026-12. */
export function monthGridStart(month: string) {
  const first = month + "-01";
  return offsetDay(first, -((new Date(first + "T12:00").getDay() + 6) % 7));
}

export type EventDay = { day: string; events: CalendarEvent[] };
/** The next events, whenever they are. Each appears once, on the first day from today that it covers. */
export function upcomingEvents(events: CalendarEvent[], now: Date, limit = HOME_EVENTS): EventDay[] {
  const today = localDate(now).slice(0, 10);
  const upcoming = [...new Map(events.map(event => [event.id, event])).values()]
    .filter(event => !event.end.dateTime || Date.parse(event.end.dateTime) > now.getTime())
    .flatMap(event => {
      const start = event.start.date ?? localDate(new Date(event.start.dateTime!)).slice(0, 10);
      const day = start > today ? start : today;
      return occursOn(event, day) ? [{ day, event }] : [];
    })
    .sort((a, b) => a.day.localeCompare(b.day) || byStart(a.event, b.event))
    .slice(0, limit);
  return [...new Set(upcoming.map(item => item.day))]
    .map(day => ({ day, events: upcoming.filter(item => item.day === day).map(item => item.event) }));
}
