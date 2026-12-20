import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { isLocalMemberMode, localMemberSignedIn } from "./local-mode";
import { useMemberAccount } from "./MemberAccountContext";

const preferenceKeys: Array<[RegExp, readonly string[]]> = [
  // Record-specific module filters live in the current history entry and expire with access.
  [/^\/(?:business|production)\/tasks\/?$/, ["view", "status", "priority", "deadline", "completed", "sort", "group", "collapsed"]],
  [/^\/tasks\/?$/, ["view", "area", "status", "project", "milestone", "sort", "group", "completed", "columns", "search", "collapsed"]],
  [/^\/(?:production|business)\/projects\/?$/, ["view", "priority", "completion", "status", "due", "direction", "sort", "group", "scale", "columns"]],
  [/^\/projects\/?$/, ["view", "department", "lead", "priority", "completion", "status", "due", "direction", "sort", "group", "scale", "columns", "search", "collapsed"]],
  [/^\/projects\/[^/]+\/?$/, ["view", "tab", "milestone", "status", "priority", "assignee", "completed", "sort", "group", "columns", "search", "collapsed"]],
  [/^\/departments\/[^/]+\/tasks\/?$/, ["view", "status", "priority", "assignee", "completed", "sort", "group", "columns", "search", "collapsed"]],
  [/^\/departments\/[^/]+\/projects\/?$/, ["view", "lead", "priority", "completion", "status", "due", "direction", "sort", "group", "scale", "columns", "search", "collapsed"]],
  [/^\/season-overview\/?$/, ["startEvent", "endEvent", "events", "overviewProjectColumns", "overviewMilestoneColumns"]],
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
  const user =
    account?.email.trim().toLowerCase() ||
    account?.name.trim().toLowerCase() ||
    "member";

  useEffect(() => {
    const allowed = preferenceKeys.find(([pattern]) =>
      pattern.test(location.pathname),
    )?.[1];
    if (!allowed) {
      handledPath.current = location.pathname;
      return;
    }

    const key = preferenceKey(user, location.pathname);
    const current = new URLSearchParams(location.search);
    const routeIdentity = `${user}:${location.pathname}`;
    if (handledPath.current !== routeIdentity) {
      handledPath.current = routeIdentity;
      // Keep deep-link parameters in the URL. Restore only known preferences
      // and never carry setup switches into later navigation.
      const saved = readPreferences(key);
      const merged = new URLSearchParams(current);
      for (const name of ["memberRole", "testData", "financeScenario", "budgetRole"]) merged.delete(name);
      for (const name of allowed) {
        if (!current.has(name)) {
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
