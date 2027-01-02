import { financeReturnPath } from "../Finance/routes";
import { isProjectTaskPath, isWorkspacePath } from "../ProjectManagement/routes";
import { isMemberPlatform, memberOrigin, memberPaths } from "./routes";

const memberRoutes = new Set([
  "/", "/chats", "/profile", "/settings", "/settings/workspace", "/calendar", "/mail",
  "/recruiting", "/recruiting/applications", "/recruiting/positions", "/recruiting/login", "/recruitment", "/recruitment/login",
  "/sponsor-pipeline", "/companies", "/contacts", "/partner-deals", "/partner-requests", "/partner-access",
  "/finance/sponsor-reviews", "/finance/funding-applications", "/admin/access",
  "/teams/business-marketing/partnerships", "/teams/business-marketing/campaigns",
]);

function returnCandidate(source: unknown): string | null {
  if (typeof source === "string") return source;
  if (!source || typeof source !== "object") return null;
  if ("redirect" in source && typeof source.redirect === "string") return source.redirect;
  if ("next" in source && typeof source.next === "string") return source.next;
  if (!("from" in source)) return null;
  const from = source.from;
  if (typeof from === "string") return from;
  if (!from || typeof from !== "object" || !("pathname" in from) || typeof from.pathname !== "string") return null;
  const search = "search" in from ? from.search : "";
  const hash = "hash" in from ? from.hash : "";
  if (typeof search !== "string" || (search && !search.startsWith("?"))) return null;
  if (typeof hash !== "string" || (hash && !hash.startsWith("#"))) return null;
  if (/[?#]/.test(from.pathname) || search.includes("#")) return null;
  return `${from.pathname}${search}${hash}`;
}

// Sign-in only restores a location. The route and its API must still check the new session.
export function memberReturnPath(source: unknown, flow: "callback" | "router", origin = memberOrigin()): string {
  const paths = memberPaths(origin);
  const path = returnCandidate(source);
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return paths.home;
  if (path.includes("\n") || path.includes("\r") || path.includes("\t")) return paths.home;
  const rawPath = path.split(/[?#]/, 1)[0];
  if (rawPath.includes("//") || /%2f|%5c/i.test(rawPath)) return paths.home;
  let target: URL;
  try {
    decodeURI(path);
    const base = new URL(origin);
    target = new URL(path, base);
    // Reject dot segments, encoded traversal and other paths URL would silently rewrite.
    if (target.origin !== base.origin || target.pathname !== rawPath) return paths.home;
  } catch {
    return paths.home;
  }

  const pathname = target.pathname.replace(/\/$/, "") || "/";
  const suffix = target.search + target.hash;
  if (!isMemberPlatform(origin)) {
    const publicMember = pathname === "/member" || pathname.startsWith("/member/");
    return pathname === paths.profile || (flow === "callback" && publicMember) ? target.pathname + suffix : paths.home;
  }
  if (pathname === "/member/profile" || pathname === "/cv-bank/profile") return paths.profile + suffix;
  if (memberRoutes.has(pathname) || isProjectTaskPath(pathname) || isWorkspacePath(pathname)) {
    return target.pathname + suffix;
  }
  // The old team catch-all redirects typos, but only known aliases belong in a sign-in return.
  if (pathname.startsWith("/teams/finance/") && !["/teams/finance/budget", "/teams/finance/expenses"].includes(pathname)) {
    return paths.home;
  }
  const finance = financeReturnPath(pathname);
  if (!finance) return paths.home;
  // Preserve existing Google callback URLs. Router state can go straight to the mapped finance page.
  return (flow === "router" ? finance : target.pathname) + suffix;
}
