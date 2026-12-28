import { matchPath } from "react-router-dom";

/** The only member addresses that open on phones and in windows narrower than 768 px. */
export const phoneRoutes = ["/", "/login", "/tasks", "/tasks/:taskId"] as const;

export function opensOnPhone(pathname: string) {
  return phoneRoutes.some(route => matchPath(route, pathname) !== null);
}
