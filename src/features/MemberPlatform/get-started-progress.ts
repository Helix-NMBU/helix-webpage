// Stable across languages, seasons, and changes to feature visibility.
export const tourIds = [
  "home", "calendar", "inbox", "tasks", "projects", "bom", "members", "account", "feedback", "guide",
] as const;
export type TourId = typeof tourIds[number];
export type TourEvent = TourId | "offered" | "finished";
export type TourProgress = Partial<Record<TourEvent, true>>;

export function isTourEvent(value: unknown): value is TourEvent {
  return value === "offered" || value === "finished" || tourIds.some(id => id === value);
}
