import { expect, it } from "vitest";
import { defaultStart, guestsOf, localDate, meetPending, occursOn, offsetDay, readGuests, videoCall } from "./calendar-api";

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

it("offers only safe call links, and prefers Google Meet", () => {
  const event = { id: "event", etag: "1", start: { date: "2026-12-31" }, end: { date: "2027-01-01" } };
  const zoom = (uri: string) => ({ ...event, conferenceData: { entryPoints: [{ entryPointType: "video", uri }], conferenceSolution: { name: "Zoom" } } });
  expect(videoCall(event)).toBeUndefined();
  expect(videoCall({ ...event, hangoutLink: "https://meet.google.com/abc" })).toEqual({ url: "https://meet.google.com/abc", meet: true, name: "Google Meet" });
  expect(videoCall(zoom("https://zoom.us/j/1"))).toMatchObject({ meet: false, name: "Zoom" });
  expect(videoCall(zoom("javascript:alert(1)"))).toBeUndefined();
  expect(meetPending({ ...event, conferenceData: { createRequest: { status: { statusCode: "pending" } } } })).toBe(true);
});

it("reads typed and pasted guests, and leaves the organizer and rooms out of the list", () => {
  expect(readGuests("Ada@Example.invalid, <bo@example.invalid>;\n")).toEqual({ emails: ["ada@example.invalid", "bo@example.invalid"], valid: true });
  expect(readGuests("ada").valid).toBe(false);
  expect(guestsOf({ id: "event", etag: "1", start: { date: "2026-12-31" }, end: { date: "2027-01-01" }, attendees: [
    { email: "me@example.invalid", self: true }, { email: "room@example.invalid", resource: true }, { email: "ada@example.invalid" },
  ] })).toEqual([{ email: "ada@example.invalid" }]);
});

it("suggests the next full hour today and the morning on other days", () => {
  const now = new Date("2026-12-28T13:20");
  expect(defaultStart("2026-12-28", now)).toBe("2026-12-28T14:00");
  expect(defaultStart("2026-12-29", now)).toBe("2026-12-29T09:00");
  expect(defaultStart("2026-12-28", new Date("2026-12-28T23:20"))).toBe("2026-12-28T23:00");
});
