import { expect, it } from "vitest";
import { localDate, occursOn, offsetDay } from "./calendar-api";

it("uses Google's exclusive all-day end across month and year boundaries", () => {
  const event = { id: "event", etag: "1", start: { date: "2026-12-31" }, end: { date: "2027-01-02" } };
  expect(occursOn(event, "2026-12-31")).toBe(true);
  expect(occursOn(event, "2027-01-01")).toBe(true);
  expect(occursOn(event, "2027-01-02")).toBe(false);
  expect(offsetDay("2026-12-31", 1)).toBe("2027-01-01");
  expect(offsetDay("2028-03-01", -1)).toBe("2028-02-29");
});

it("uses local midnight boundaries for overnight events, including clock changes", () => {
  const start = new Date("2026-03-28T23:00");
  const end = new Date("2026-03-30T00:00");
  const event = {
    id: "event",
    etag: "1",
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
  };
  expect(localDate(start)).toBe("2026-03-28T23:00");
  expect(occursOn(event, "2026-03-28")).toBe(true);
  expect(occursOn(event, "2026-03-29")).toBe(true);
  expect(occursOn(event, "2026-03-30")).toBe(false);
});
