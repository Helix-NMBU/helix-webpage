import type { TestEvent } from "./model";

export const testKey = (season: string, buildId: string) => "helix-local-bom-testing-v1:" + season + ":" + buildId;

export function localTestEvents(season: string, buildId: string): TestEvent[] {
  return JSON.parse(localStorage.getItem(testKey(season, buildId)) ?? "[]");
}
