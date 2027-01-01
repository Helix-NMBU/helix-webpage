import { addDays } from "../ProjectManagement/model";

/** Partners often need a budget round before they can renew, so ask about three months ahead. */
export const RENEWAL_NOTICE_DAYS = 90;
/** A lapsed agreement stays on Home for a month. The Agreements page keeps showing it as expired. */
const LAPSED_REMINDER_DAYS = 30;

/** In the order the Agreements page lists them, so the ones that need contact come first. */
export const agreementStages = ["expiring", "expired", "no_end_date", "active", "upcoming", "renewed", "cancelled"] as const;
export type AgreementStage = typeof agreementStages[number];
export const agreementStageLabels: Record<AgreementStage, string> = {
  expiring: "Expiring soon", expired: "Expired", no_end_date: "Missing expiration", active: "Active",
  upcoming: "Not started", renewed: "Renewed", cancelled: "Cancelled",
};

export type AgreementPeriod = {
  id: string;
  organizationId?: string;
  opportunityKind?: "deal" | "grant";
  startsOn: string | null;
  endsOn: string | null;
  cancelledAt?: string | null;
};

/** A later agreement with the same partner that runs past this one. Undated agreements prove nothing. */
function isRenewed(agreement: AgreementPeriod, all: readonly AgreementPeriod[]) {
  return all.some(other => other.id !== agreement.id && !other.cancelledAt
    && !!agreement.organizationId && other.organizationId === agreement.organizationId
    && (other.opportunityKind ?? "deal") === (agreement.opportunityKind ?? "deal")
    && !!other.startsOn && other.startsOn > (agreement.startsOn ?? "")
    && (!other.endsOn || other.endsOn > agreement.endsOn!));
}

/** Dates are Oslo calendar days. The last day still counts as part of the agreement. */
export function agreementStage(agreement: AgreementPeriod, all: readonly AgreementPeriod[], today: string): AgreementStage {
  if (agreement.cancelledAt) return "cancelled";
  if (agreement.startsOn && agreement.startsOn > today) return "upcoming";
  if (agreement.endsOn) {
    const due = agreement.endsOn <= addDays(today, RENEWAL_NOTICE_DAYS);
    if (due && isRenewed(agreement, all)) return "renewed";
    if (agreement.endsOn < today) return "expired";
    if (due) return "expiring";
  }
  return agreement.endsOn ? "active" : "no_end_date";
}

export function daysUntil(day: string, today: string) {
  return Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
}

export type StagedAgreement<T> = { agreement: T; stage: AgreementStage };

/** Agreements that need contact first, then by end date. Expired ones start with the latest. */
export function stagedAgreements<T extends AgreementPeriod>(agreements: readonly T[], today: string): StagedAgreement<T>[] {
  return agreements
    .map(agreement => ({ agreement, stage: agreementStage(agreement, agreements, today) }))
    .sort((a, b) => agreementStages.indexOf(a.stage) - agreementStages.indexOf(b.stage)
      || (a.agreement.endsOn ?? "").localeCompare(b.agreement.endsOn ?? "") * (a.stage === "expired" ? -1 : 1));
}

/** Agreements to contact the partner about now: ending soon, or recently lapsed without a renewal. */
export function agreementsToRenew<T extends AgreementPeriod>(agreements: readonly T[], today: string) {
  return stagedAgreements(agreements, today).filter(({ agreement, stage }) => agreement.opportunityKind !== "grant"
    && (stage === "expiring" || (stage === "expired" && agreement.endsOn! >= addDays(today, -LAPSED_REMINDER_DAYS))));
}
