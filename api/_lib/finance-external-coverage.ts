import { createHash } from "node:crypto";
import { isExternalCoverageAction } from "../../src/features/Finance/external-budget-coverage.js";
import type { FinanceMutationResult } from "./finance-types.js";
import { FinanceError } from "./finance-error.js";
import type { CvDatabase, WorkspaceIdentity } from "./member-cv-service.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function applyExternalCoverage(db: CvDatabase, identity: WorkspaceIdentity, body: Record<string, unknown>): Promise<FinanceMutationResult> {
  if (!isExternalCoverageAction(body.action) || typeof body.requestId !== "string" || !uuid.test(body.requestId)
    || typeof body.seasonCode !== "string" || !/^S[0-9]{2}$/.test(body.seasonCode)
    || !Number.isSafeInteger(body.expectedViewVersion) || Number(body.expectedViewVersion) < 0
    || !Array.isArray(body.entryIds) || body.entryIds.length < 1 || body.entryIds.length > 100
    || !body.entryIds.every((id: unknown): id is string => typeof id === "string" && uuid.test(id))) {
    throw new FinanceError(400, "Choose up to 100 budget entries and reload the budget if it has changed.");
  }
  const marking = body.action === "markExternalBudgetCoverage";
  const text = marking ? body.source : body.reason;
  const value = typeof text === "string" ? text.trim() : "";
  if (!value || value.length > (marking ? 120 : 500)) {
    throw new FinanceError(400, marking ? "Enter who covers the cost." : "Enter why coverage is being removed.");
  }
  const command = JSON.stringify({
    action: body.action,
    seasonCode: body.seasonCode,
    expectedViewVersion: body.expectedViewVersion,
    entryIds: [...new Set(body.entryIds.map(id => id.toLowerCase()))].sort(),
    ...(marking ? { source: value } : { reason: value }),
  });
  const hash = createHash("sha256").update(command).digest("hex");
  try {
    const result = await db.query<{ result: FinanceMutationResult }>(
      "select finance.apply_external_budget_coverage($1::uuid,$2,$3,$4::uuid,$5,$6::jsonb) as result",
      [identity.userId, identity.googleSub, identity.email, body.requestId, hash, command],
    );
    if (!result.rows[0]?.result?.ok) throw new Error("Missing coverage result.");
    return result.rows[0].result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("FINANCE|denied|")) throw new FinanceError(403, "Head of Finance access is required.");
    if (message.includes("EXTERNAL_COVERAGE_CHANGED") || message.includes("FINANCE|conflict|")) {
      throw new FinanceError(409, "The budget or coverage changed. Refresh and verify the selected entries.");
    }
    if (message.includes("EXTERNAL_COVERAGE_INVALID")) throw new FinanceError(400, "Choose valid budget entries and complete the form.");
    throw new FinanceError(503, "Could not save external coverage. Please try again.");
  }
}
