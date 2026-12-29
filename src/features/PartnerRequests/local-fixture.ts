import { localMemberAccount } from "../MemberPlatform/local-mode";
import type { RequestDetail, RequestHistory, RequestList } from "../SponsorWorkspace/request-types";
import {
  assertRequestRevision, assertRequestTransition, RequestWorkflowError, statusAfterRequestReply, validateRequestReply,
} from "../SponsorWorkspace/requests";

// Synthetic records for the dedicated loopback session. They last until the page reloads.
const administrators = [
  { id: "admin-alex", email: localMemberAccount.email },
  { id: "admin-sam", email: "sam@example.invalid" },
];
const created = "2026-10-25T12:00:00.000Z";
function seed(id: string, title: string, type: RequestDetail["type"], organizationName: string, body: string): RequestDetail {
  const authorEmail = "contact@example.invalid";
  return {
    id, title, type, organizationName, body, authorEmail, organizationId: `organization-${id}`, status: "submitted", revision: 0,
    assignedAdminId: null, assignedAdminName: null, createdAt: created, updatedAt: created, replies: [],
    history: [{ id: `${id}-0`, revision: 0, actorEmail: authorEmail, kind: "created", fromStatus: null, toStatus: "submitted", assignedAdminEmail: null, createdAt: created }],
  };
}
let records = [
  seed("local-1", "Thesis on brake cooling", "thesis_project", "Example Engineering", "We would like to propose a thesis project on brake cooling for spring 2027."),
  seed("local-2", "Meet summer internship candidates", "recruitment", "Northern Composites", "Can we visit the workshop and talk about summer internships?"),
];

export function localPartnerRequest(action: string, options: RequestInit & { query?: Record<string, string> } = {}): RequestList | { request: RequestDetail } {
  if (action === "requests") return structuredClone({ requests: records, administrators });
  const input = options.method === "POST" ? JSON.parse(String(options.body)) as Record<string, unknown> : null;
  const current = records.find(item => item.id === (input?.id ?? options.query?.id));
  if (!current) throw new Error("Request was not found.");
  if (!input) return structuredClone({ request: current });

  assertRequestRevision(current.revision, input.expectedRevision);
  const now = new Date().toISOString();
  const next = structuredClone(current);
  next.revision += 1;
  next.updatedAt = now;
  let kind: RequestHistory["kind"] = "status";
  if (input.operation === "assign") {
    const assignee = administrators.find(item => item.id === input.assigneeId);
    if (!assignee) throw new RequestWorkflowError(400, "Choose an active administrator.");
    kind = "assigned";
    next.assignedAdminId = assignee.id;
    next.assignedAdminName = assignee.email;
  } else {
    if (current.assignedAdminId !== administrators[0].id) throw new RequestWorkflowError(403, "Assign this request to yourself first.");
    if (input.operation === "reply") {
      kind = "reply";
      next.status = statusAfterRequestReply(current.status, "admin");
      next.replies.push({ id: `${next.id}-reply-${next.revision}`, authorEmail: localMemberAccount.email, actor: "admin", body: validateRequestReply(input.body), createdAt: now });
    } else {
      const status = input.status;
      assertRequestTransition(current.status, status, "admin");
      next.status = status;
    }
  }
  next.history.push({
    id: `${next.id}-${next.revision}`, revision: next.revision, actorEmail: localMemberAccount.email, kind,
    fromStatus: current.status, toStatus: next.status, assignedAdminEmail: kind === "assigned" ? next.assignedAdminName : null, createdAt: now,
  });
  records = records.map(item => item.id === next.id ? next : item);
  return structuredClone({ request: next });
}
