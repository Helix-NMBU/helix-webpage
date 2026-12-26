export interface MemberFeedback {
  submissionId: string;
  type: "bug" | "feature_request";
  title: string;
  description: string;
}

export function validFeedbackId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function field(value: unknown, max: number) {
  if (typeof value !== "string" || value.includes("\0")) return null;
  const text = value.trim();
  return text.length && text.length <= max ? text : null;
}

export function parseFeedback(body: unknown): MemberFeedback | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { action, submissionId, type, title, description } = body as Record<string, unknown>;
  if (Object.keys(body).length !== 5 || action !== "submit_member_feedback" ||
    !validFeedbackId(submissionId) || (type !== "bug" && type !== "feature_request")) return null;
  const summary = field(title, 180);
  const details = field(description, 2000);
  return summary && details ? { submissionId, type, title: summary, description: details } : null;
}

export function feedbackTitle(report: MemberFeedback) {
  return (report.type === "bug" ? "[Bug] " : "[Feature request] ") + report.title;
}
