import { isLocalMemberMode, localMemberSignedIn } from "./local-mode";
import { memberFeatureRequest } from "./member-access-api";
import type { TourEvent, TourProgress } from "./get-started-progress";

const localKey = (viewer: string) => `helix-get-started-v1:${viewer}`;

export function readLocalTour(viewer: string): TourProgress {
  if (!isLocalMemberMode() || !localMemberSignedIn()) return {};
  try {
    return JSON.parse(localStorage.getItem(localKey(viewer)) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

export async function recordTourEvent(viewer: string, authUserId: string | null, event: TourEvent): Promise<TourProgress> {
  if (isLocalMemberMode()) {
    if (!localMemberSignedIn()) throw new Error("Sign in again.");
    const progress = { ...readLocalTour(viewer), offered: true, [event]: true } as const;
    localStorage.setItem(localKey(viewer), JSON.stringify(progress));
    return progress;
  }
  if (!authUserId) throw new Error("Sign in again.");
  const response = await memberFeatureRequest("/api/member-login?__module=workspace", { current: authUserId }, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "save_get_started", event }),
  }, "workspace");
  if (!response.ok) throw new Error("Could not save progress.");
  const result = await response.json() as { getStarted?: TourProgress };
  if (result?.getStarted?.[event] !== true) throw new Error("Could not save progress.");
  return result.getStarted;
}
