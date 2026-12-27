import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "../MemberPlatform/calendar-api";
import type { ProjectWorkspace, Task } from "../ProjectManagement/types";
import type { RequestSummary } from "../SponsorWorkspace/request-types";
import { daysOverdue, eventsOn, homeTasks, monthGridStart, upcomingEvents, waitingRequests } from "./home-model";

function task(id: string, change: Partial<Task> = {}): Task {
  return {
    id, title: id, kind: "task", status: "todo", assigneeIds: ["me"], deadline: null, priority: "normal", category: "operations",
    projectId: null, milestoneId: null, startDate: null, completedAt: null, season: "S27", revision: 1, partnerName: "",
    createdAt: "", updatedAt: "", description: "", blockedReason: "", ...change,
  };
}

it("splits the viewer's open tasks into overdue and next, with undated work last", () => {
  const workspace = { viewerId: "me", tasks: [
    task("undated"), task("later", { deadline: "2027-02-01" }), task("today", { deadline: "2026-12-26" }),
    task("late", { deadline: "2026-12-25" }), task("very-late", { deadline: "2026-11-01", status: "blocked" }),
    task("done", { deadline: "2026-11-01", status: "done" }), task("cancelled", { deadline: "2026-11-01", status: "cancelled" }),
    task("someone-else", { deadline: "2026-11-01", assigneeIds: ["other"] }), task("milestone", { deadline: "2026-11-01", kind: "milestone" }),
  ] } as unknown as ProjectWorkspace;
  const { overdue, next } = homeTasks(workspace, "2026-12-26");
  expect(overdue.map(item => item.id)).toEqual(["very-late", "late"]);
  expect(next.map(item => item.id)).toEqual(["today", "later", "undated"]);
});

it("lists requests Helix must act on, without another administrator's or those waiting for the partner", () => {
  const request = (id: string, status: RequestSummary["status"], assignedAdminId: string | null, createdAt = "2026-12-02") =>
    ({ id, status, assignedAdminId, createdAt }) as RequestSummary;
  const list = {
    administrators: [{ id: "a", email: "me@example.invalid" }, { id: "b", email: "other@example.invalid" }],
    requests: [
      request("mine", "under_review", "a"), request("new", "submitted", null, "2026-12-01"), request("theirs", "under_review", "b"),
      request("partner", "input_needed", "a"), request("done", "completed", "a"),
    ],
  };
  expect(waitingRequests(list, " Me@Example.invalid ").map(item => item.id)).toEqual(["new", "mine"]);
  expect(waitingRequests(list, "stranger@example.invalid").map(item => item.id)).toEqual(["new"]);
});

describe("upcoming events", () => {
  const now = new Date("2026-12-26T12:00");
  const timed = (id: string, start: string, end: string): CalendarEvent => ({
    id, etag: id, start: { dateTime: new Date(start).toISOString() }, end: { dateTime: new Date(end).toISOString() },
  });
  const allDay = (id: string, start: string, end: string): CalendarEvent => ({ id, etag: id, start: { date: start }, end: { date: end } });
  const ids = (events: CalendarEvent[], limit?: number) =>
    upcomingEvents(events, now, limit).map(({ day, events }) => [day, ...events.map(event => event.id)]);

  it("groups the next events by day, drops finished ones and keeps ongoing ones", () => {
    expect(ids([
      timed("far", "2027-01-02T10:00", "2027-01-02T11:00"), timed("last", "2027-01-01T10:00", "2027-01-01T11:00"),
      timed("finished", "2026-12-26T09:00", "2026-12-26T10:00"), timed("ongoing", "2026-12-26T11:00", "2026-12-26T13:00"),
      timed("evening", "2026-12-26T18:00", "2026-12-26T19:00"), allDay("yesterday", "2026-12-25", "2026-12-26"),
    ])).toEqual([["2026-12-26", "ongoing", "evening"], ["2027-01-01", "last"], ["2027-01-02", "far"]]);
  });

  it("lists everything that covers a day, including finished and multi-day events", () => {
    const events = [timed("meeting", "2026-12-28T09:00", "2026-12-28T10:00"), allDay("trip", "2026-12-24", "2026-12-29"), timed("finished", "2026-12-26T09:00", "2026-12-26T10:00")];
    const on = (day: string) => eventsOn(events, day).map(event => event.id);
    expect([on("2026-12-26"), on("2026-12-28"), on("2026-12-29")]).toEqual([["trip", "finished"], ["trip", "meeting"], []]);
    expect(["2026-12", "2027-02", "2026-06"].map(monthGridStart)).toEqual(["2026-11-30", "2027-02-01", "2026-06-01"]);
    expect(daysOverdue("2026-10-24", "2026-10-26")).toBe(2);
  });

  it("shows a multi-day event once, puts all-day events first and respects the limit", () => {
    const events = [timed("morning", "2026-12-27T09:00", "2026-12-27T10:00"), allDay("trip", "2026-12-24", "2026-12-30"), allDay("sunday", "2026-12-27", "2026-12-28")];
    expect(ids(events)).toEqual([["2026-12-26", "trip"], ["2026-12-27", "sunday", "morning"]]);
    expect(ids(events, 2)).toEqual([["2026-12-26", "trip"], ["2026-12-27", "sunday"]]);
  });
});
