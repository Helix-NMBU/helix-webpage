import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { isLocalMemberMode, localMemberSignedIn } from "./local-mode";
import { taskScopeForPath } from "../ProjectManagement/task-scopes";
import { useMemberAccount } from "./MemberAccountContext";

const preferenceKeys: Array<[RegExp, readonly string[]]> = [
  // Record-specific filters live in the current history entry and expire with access.
  [/^\/tasks\/?$/, ["view", "area", "status", "sort", "group", "completed", "columns", "search"]],
  [/^\/(?:production|business)\/projects\/?$/, ["view", "priority", "completion", "status", "due", "direction", "sort", "group", "scale", "columns"]],
  [/^\/projects\/?$/, ["view", "priority", "completion", "status", "due", "direction", "sort", "group", "scale", "columns", "search"]],
  [/^\/projects\/[^/]+\/?$/, ["view", "tab", "status", "priority", "completed", "sort", "group", "columns", "search"]],
  [/^\/departments\/[^/]+\/tasks\/?$/, ["view", "status", "priority", "completed", "sort", "group", "columns", "search"]],
  [/^\/departments\/[^/]+\/projects\/?$/, ["view", "priority", "completion", "status", "due", "direction", "sort", "group", "scale", "columns", "search"]],
  [/^\/calendar\/?$/, ["view"]],
  [/^\/season-overview\/?$/, ["startEvent", "endEvent", "events", "overviewProjectColumns", "overviewMilestoneColumns"]],
  [/^\/members\/?$/, ["columns", "sort", "direction", "group"]],
  [/^\/departments\/?$/, ["search"]],
  [/^\/departments\/[^/]+\/?$/, ["tab"]],
];

function preferenceKey(user: string, path: string) {
  return `helix-member-view-preferences:${encodeURIComponent(user)}:${path}`;
}

function readPreferences(key: string) {
  try {
    const value = localStorage.getItem(key);
    return value ? new URLSearchParams(value) : new URLSearchParams();
  } catch {
    return new URLSearchParams();
  }
}

function writePreferences(
  key: string,
  params: URLSearchParams,
  allowed: readonly string[],
) {
  const saved = new URLSearchParams();
  for (const name of allowed) {
    for (const value of params.getAll(name)) saved.append(name, value);
  }
  try {
    if (saved.toString()) localStorage.setItem(key, saved.toString());
    else localStorage.removeItem(key);
  } catch {
    // Preferences still work for the current URL when browser storage is unavailable.
  }
}

/** Restores URL-backed filters and view options separately for each member and page. */
export function MemberPagePreferences() {
  const account = useMemberAccount();
  const location = useLocation();
  const navigate = useNavigate();
  const handledPath = useRef<string | null>(null);
  const handledVisit = useRef<string | null>(null);
  const user =
    account?.email.trim().toLowerCase() ||
    account?.name.trim().toLowerCase() ||
    "member";

  useEffect(() => {
    const allowed = taskScopeForPath(location.pathname)
      ? ["view", "status", "priority", "deadline", "completed", "sort", "group", "collapsed"]
      : preferenceKeys.find(([pattern]) => pattern.test(location.pathname))?.[1];
    if (!allowed) {
      handledPath.current = location.pathname;
      return;
    }

    const key = preferenceKey(user, location.pathname);
    const current = new URLSearchParams(location.search);
    const routeIdentity = `${user}:${location.pathname}`;
    // A quick return can skip rendering the page in between, so the path alone can
    // look unchanged. The shell marks each arrival. Without this, the bare address
    // looks like a reset and deletes the saved choices.
    const visit = typeof location.state?.visit === "string" ? location.state.visit : null;
    const newVisit = visit !== null && visit !== handledVisit.current;
    if (newVisit) handledVisit.current = visit;
    if (newVisit || handledPath.current !== routeIdentity) {
      handledPath.current = routeIdentity;
      // Keep deep-link parameters in the URL. Restore only known preferences
      // and never carry setup switches into later navigation.
      const saved = readPreferences(key);
      const merged = new URLSearchParams(current);
      for (const name of ["memberRole", "testData", "financeScenario", "budgetRole"]) merged.delete(name);
      for (const name of allowed) {
        if (!current.has(name) && !(name === "tab" && current.has("milestone"))) {
          for (const value of saved.getAll(name)) merged.append(name, value);
        }
      }
      // Preserve the dedicated loopback budget fixture role without saving it as a page preference.
      const budgetRole = current.get("budgetRole");
      if (
        isLocalMemberMode() && localMemberSignedIn() && budgetRole &&
        ["project_lead", "department_lead", "finance", "head_of_finance"].includes(budgetRole)
      ) merged.set("budgetRole", budgetRole);
      if (merged.toString() !== current.toString()) {
        navigate(
          {
            pathname: location.pathname,
            search: merged.toString() ? `?${merged}` : "",
            hash: location.hash,
          },
          { replace: true, state: location.state },
        );
        return;
      }
    }

    writePreferences(key, current, allowed);
  }, [location.hash, location.pathname, location.search, location.state, navigate, user]);

  return null;
}
