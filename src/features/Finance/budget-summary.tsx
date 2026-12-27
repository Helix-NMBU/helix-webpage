import { formatNok } from "./money";
import type { FundingScenario } from "./types";

export function BudgetSummary({
  plannedNok,
  actualNok,
  differenceNok,
  usedFraction,
  commitmentNok,
  unbudgetedNok,
}: {
  plannedNok: string;
  actualNok: string;
  differenceNok: string;
  usedFraction: string | null;
  commitmentNok: string;
  unbudgetedNok: string;
}) {
  const difference = differenceNok.startsWith("-") ? `${formatNok(differenceNok)} Over plan` : formatNok(differenceNok);
  return (
    <p className="text-sm text-muted-foreground">
      Planned {formatNok(plannedNok)} · Actual {formatNok(actualNok)} · Difference {difference} · Budget use {usedFraction ?? "Undefined"} · Open commitments {formatNok(commitmentNok)} · Unbudgeted {formatNok(unbudgetedNok)}
    </p>
  );
}

export function CommitmentUse({ commitmentNok, usedFraction }: { commitmentNok?: string; usedFraction?: string | null }) {
  if (commitmentNok === undefined && usedFraction === undefined) return null;
  const parts = [
    commitmentNok !== undefined ? `Open commitments ${formatNok(commitmentNok)}` : null,
    usedFraction !== undefined ? `Budget use ${usedFraction ?? "Undefined"}` : null,
  ].filter((part) => part !== null);
  return <p className="text-sm text-muted-foreground">{parts.join(" · ")}</p>;
}

export function ScenarioList({ scenarios }: { scenarios: readonly FundingScenario[] }) {
  if (scenarios.length === 0) return null;
  return (
    <section aria-label="Funding scenarios" className="space-y-3">
      <p className="text-sm text-muted-foreground">Scenario need includes actual costs and remaining approved commitments or eligible approved plan. Mandatory P0 plan remains in every scenario. Restricted funding coverage is shown separately.</p>
      {scenarios.map((scenario) => (
        <article key={scenario.key} className="space-y-1">
          <h2 className="text-lg font-medium">{scenario.label}</h2>
          <p className="text-sm text-muted-foreground">
            Eligible funding {formatNok(scenario.eligibleFundingNok)} · Earmarked {formatNok(scenario.earmarkedNok)} · Unrestricted remainder {formatNok(scenario.unrestrictedNok)} · Need {formatNok(scenario.needNok)} · Restricted cover {formatNok(scenario.restrictedCoverNok)} · General need {formatNok(scenario.generalNeedNok)} · Shortfall {formatNok(scenario.shortfallNok)}
          </p>
        </article>
      ))}
    </section>
  );
}
