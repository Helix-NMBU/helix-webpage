// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { CalendarEventPopover } from "./CalendarEventPopover";
import { CalendarError, withResponse, type CalendarEvent, type CalendarResponse } from "./calendar-api";

const notify = vi.hoisted(() => vi.fn());
vi.mock("./MemberNotifications", () => ({ useNotify: () => notify }));

const invitation: CalendarEvent = {
  id: "meeting",
  etag: '"1"',
  summary: "Design review",
  start: { dateTime: "2026-03-02T11:00:00.000Z" },
  end: { dateTime: "2026-03-02T12:00:00.000Z" },
  organizer: { email: "lead@example.invalid" },
  attendees: [
    { email: "alex@example.invalid", self: true, responseStatus: "needsAction" },
    { email: "Lead@example.invalid", displayName: "Lead Example", organizer: true, responseStatus: "accepted" },
    { email: "room@example.invalid", displayName: "Room 1", resource: true, responseStatus: "accepted" },
  ],
};
let root: Root;
let container: HTMLDivElement;
const onClose = vi.fn();
const onRefresh = vi.fn();
const onRespond = vi.fn(async (event: CalendarEvent, response: CalendarResponse) => ({ ...withResponse(event, response), etag: '"2"' }));
beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
const open = (event: CalendarEvent) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <CalendarEventPopover
          at={{ day: "2026-03-02" }}
          event={event}
          people={{ "lead@example.invalid": { id: "lead", name: "Lead Member", helixRole: "Mechanical lead" } }}
          anchor={container}
          dirty={{ current: false }}
          knownGuests={[]}
          onPreview={vi.fn()}
          onSave={vi.fn()}
          onRespond={onRespond}
          onRefresh={onRefresh}
          onClose={onClose}
        />
      </TooltipProvider>,
    ),
  );
const button = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => (item.getAttribute("aria-label") ?? item.textContent) === label,
  );
const guestRows = () => [...document.querySelectorAll("li")].map((row) => row.textContent);

it("names members among the guests and answers without closing", async () => {
  await open(invitation);
  expect(guestRows()).toEqual(["Lead MemberOrganizer · Mechanical leadAccepted", "alex@example.invalid (You)No reply"]);
  await act(async () => button("Accept")!.click());
  expect(onRespond).toHaveBeenCalledWith(invitation, "accepted");
  expect(button("Accept")!.getAttribute("aria-pressed")).toBe("true");
  expect(guestRows()[1]).toContain("Accepted");
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => button("Decline")!.click());
  expect(onRespond.mock.calls[1][0].etag).toBe('"2"');
});

it("restores the answer and offers a refresh when the invitation changed", async () => {
  onRespond.mockRejectedValueOnce(new CalendarError("Changed", 409));
  await open(invitation);
  await act(async () => button("Decline")!.click());
  expect(button("Decline")!.getAttribute("aria-pressed")).toBe("false");
  notify.mock.calls[0][2].action.onClick();
  expect(onClose).toHaveBeenCalled();
  expect(onRefresh).toHaveBeenCalled();
});

it("respects hidden guest lists and events without the member", async () => {
  await open({ ...invitation, guestsCanSeeOtherGuests: false, attendees: [invitation.attendees![0]] });
  expect(guestRows()).toEqual([]);
  expect(document.body.textContent).toContain("Organized by Lead Member");
  expect(document.body.textContent).toContain("The organizer has hidden the guest list.");
  expect(button("Accept")).toBeTruthy();
  await act(async () => root.render(null));
  await open({ ...invitation, attendees: [invitation.attendees![1]] });
  expect(button("Accept")).toBeUndefined();
});

it("shortens long guest lists until expanded", async () => {
  const attendees = Array.from({ length: 12 }, (_, index) => ({ email: `guest${index}@example.invalid` }));
  await open({ ...invitation, attendees });
  expect(guestRows()).toHaveLength(5);
  await act(async () => button("Show all 12 guests")!.click());
  expect(guestRows()).toHaveLength(12);
});

it("rebuilds Google descriptions without running their markup", async () => {
  await open({
    ...invitation,
    description: `<b>Agenda</b><img src=x onerror=alert(1)><script>alert(1)</script><a href="javascript:alert(1)">bad</a> https://example.invalid/doc.`,
  });
  const dialog = document.querySelector('[role="dialog"]')!;
  expect(dialog.querySelector("strong")?.textContent).toBe("Agenda");
  expect(dialog.querySelector("img, script")).toBeNull();
  expect([...dialog.querySelectorAll("a")].map((item) => item.getAttribute("href"))).toEqual(["https://example.invalid/doc"]);
});
