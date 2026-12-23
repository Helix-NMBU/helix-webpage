// Legacy clients may include an unused task snapshot with a status change.
// Reject explicit type fields even when their value is null or invalid.
export function statusIncludesTaskType(request: object): boolean {
  return "taskType" in request ||
    ("task" in request && request.task !== null && typeof request.task === "object" && "taskType" in request.task);
}
