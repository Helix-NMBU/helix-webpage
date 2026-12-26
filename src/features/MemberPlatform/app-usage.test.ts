// @vitest-environment happy-dom
import { afterEach, expect, it } from "vitest";
import { mostUsedConnections, recordAppVisit } from "./app-usage";

const member = "member@example.invalid";
const apps = [
  { id: "gmail", connected: true },
  { id: "google-drive", connected: true },
  { id: "google-chat", connected: true },
  { id: "google-calendar", connected: true },
] as const;

afterEach(() => localStorage.clear());

it("ranks the three most visited connected apps separately for each member", () => {
  for (const app of apps) {
    for (let visit = 0; visit <= apps.indexOf(app); visit++) recordAppVisit(member, app.id);
  }
  expect(mostUsedConnections(member.toUpperCase(), apps)).toEqual([apps[3], apps[2], apps[1]]);
  expect(mostUsedConnections("other@example.invalid", apps)).toEqual(apps.slice(0, 3));
  const disconnected = apps.map(app => ({ ...app, connected: app.id !== "google-calendar" }));
  expect(mostUsedConnections(member, disconnected)).toEqual([apps[2], apps[1], apps[0]]);
});
