import { canonicalNokOre } from "./project-budget-diff.js";
import type { PublicBudgetItem } from "./types.js";

export const externalCoverageActions = ["markExternalBudgetCoverage", "releaseExternalBudgetCoverage"] as const;

export function isExternalCoverageAction(value: unknown): value is typeof externalCoverageActions[number] {
  return externalCoverageActions.some(action => action === value);
}

export function remainingCoveredOre(planOre: bigint, actualOre: bigint, coverageOre: bigint): bigint {
  const remaining = planOre > actualOre ? planOre - actualOre : 0n;
  return coverageOre < remaining ? coverageOre : remaining;
}

export function canMarkExternalCoverage(item: PublicBudgetItem): boolean {
  return item.source === "project" && item.approved === true && !item.externalCoverage
    && !item.earmarked && item.status !== "cancelled" && item.completion !== "complete"
    && (item.priority === "P1" || item.priority === "P2" || item.priority === "P3" || item.priority === "P4")
    && canonicalNokOre(item.effectivePlanNok) > canonicalNokOre(item.actualNok);
}
