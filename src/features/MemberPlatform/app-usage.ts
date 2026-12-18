type AppId = "gmail" | "google-drive" | "google-chat" | "google-calendar";

function usageKey(email: string, id: AppId) {
  return `helix-app-visits:${email.trim().toLowerCase()}:${id}`;
}

function visits(email: string, id: AppId) {
  if (!email.trim()) return 0;
  try {
    const count = Number(localStorage.getItem(usageKey(email, id)));
    return Number.isSafeInteger(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  }
}

export function recordAppVisit(email: string, id: AppId) {
  if (!email.trim()) return;
  try {
    localStorage.setItem(usageKey(email, id), String(visits(email, id) + 1));
  } catch {
    // Storage is optional. Equal counts keep the order used in Settings.
  }
}

export function mostUsedConnections<T extends { id: AppId; connected: boolean }>(email: string, apps: readonly T[]): T[] {
  return apps
    .filter(app => app.connected)
    .map(app => ({ app, count: visits(email, app.id) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map(({ app }) => app);
}
