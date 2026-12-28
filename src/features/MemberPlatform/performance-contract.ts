// The browser and the write-only API share a closed vocabulary. Never use the
// actual path, request parameters or free-form error text as dimensions.
export const routes = [
  "/", "/mail", "/profile", "/members", "/projects", "/departments", "/tasks",
  "/calendar", "/recruiting", "/recruiting/applications", "/recruiting/positions", "/companies", "/contacts", "/sponsor-pipeline",
  "/partner-deals", "/season-overview", "/user-guide", "/settings", "/finance",
  "/finance/purchases", "/finance/budgets", "/finance/funding-applications", "/finance/sponsor-reviews",
  "/members/:id", "/members/:id/:view", "/projects/:id", "/tasks/:id", "/departments/:id",
  "/departments/:id/projects", "/departments/:id/tasks", "/chats", "/chats/:id",
  "/finance/budgets/:id", "/teams/:id/:section", "/departments/management/vehicle-systems",
] as const;
export const kinds = ["initial", "reload", "back_forward", "spa"] as const;
export const outcomes = ["usable", "rendered", "failed", "abandoned", "timeout"] as const;
export const stages = ["ttfb", "session", "token", "login"] as const;
export const endpoints = ["login", "access", "workspace", "finance", "recruitment", "gmail", "gmail_status", "gmail_list", "calendar", "projects", "token"] as const;
export const metrics = ["app", "auth", "pool", "sql", "queries", "upstream", "cold"] as const;
export const maxRequests = 12;
export const maxMs = 120_000;
export const tracePattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const releasePattern = /^[0-9a-f]{40}$/;

export type MemberRequest = {
  endpoint: typeof endpoints[number];
  offset: number;
  ms: number;
  status: number;
} & Partial<Record<typeof metrics[number], number>>;

export type MemberLoad = {
  release: string;
  trace: string;
  route: typeof routes[number];
  kind: typeof kinds[number];
  outcome: typeof outcomes[number];
  ms: number;
  stages: Partial<Record<typeof stages[number], number>>;
  requests: MemberRequest[];
};
