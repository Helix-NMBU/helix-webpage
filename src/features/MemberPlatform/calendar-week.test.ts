import { expect, it } from "vitest";
import type { CalendarEvent } from "./calendar-api";
import { placeEvents, weekLabel, weekNumber, weekStart } from "./calendar-week";

const event = (id: string, start: string, end: string): CalendarEvent => ({
  id, etag: "1", start: { dateTime: new Date(start).toISOString() }, end: { dateTime: new Date(end).toISOString() },
});

it("starts weeks on Monday and numbers them by the ISO rule across New Year", () => {
  expect(weekStart("2027-01-03")).toBe("2026-12-28");
  expect(weekStart("2026-12-28")).toBe("2026-12-28");
  expect(weekNumber("2026-12-28")).toBe(53);
  expect(weekNumber("2027-01-04")).toBe(1);
  expect(weekNumber("2026-01-01")).toBe(1);
  expect(weekLabel("2026-12-14", "en-GB")).toBe("14 – 20 December 2026");
  expect(weekLabel("2026-12-28", "en-GB")).toBe("28 Dec 2026 – 3 Jan 2027");
});

it("shares the width only between events that overlap", () => {
  const day = "2026-12-14";
  const placed = placeEvents([
    event("later", "2026-12-14T13:00", "2026-12-14T14:00"),
    event("a", "2026-12-14T09:00", "2026-12-14T11:00"),
    event("b", "2026-12-14T10:00", "2026-12-14T10:30"),
    event("c", "2026-12-14T10:30", "2026-12-14T11:30"),
  ], day);
  expect(placed.map(({ event: { id }, column, columns }) => [id, column, columns])).toEqual([
    ["a", 0, 2], ["b", 1, 2], ["c", 1, 2], ["later", 0, 1],
  ]);
});

it("splits an overnight event at midnight and leaves longer ones to the all-day row", () => {
  const overnight = event("night", "2026-12-14T22:00", "2026-12-15T01:30");
  expect(placeEvents([overnight], "2026-12-14")).toMatchObject([{ start: 1320, end: 1440 }]);
  expect(placeEvents([overnight], "2026-12-15")).toMatchObject([{ start: 0, end: 90 }]);
  expect(placeEvents([event("trip", "2026-12-14T08:00", "2026-12-16T18:00")], "2026-12-15")).toEqual([]);
  expect(placeEvents([event("late", "2026-12-14T23:50", "2026-12-14T23:55")], "2026-12-14")).toMatchObject([{ start: 1410, end: 1440 }]);
});
