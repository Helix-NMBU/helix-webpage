import { Badge } from "@libs/components/ui/badge";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { undefinedPillColor } from "./deal-pill-styles";
import { agreementStageLabels, daysUntil, type AgreementStage } from "./agreement-stage";

const colors: Record<AgreementStage, string> = {
  expiring: "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  expired: "border-red-500/25 bg-red-500/10 text-red-800 dark:text-red-300",
  active: "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  no_end_date: "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  upcoming: "bg-muted/40",
  renewed: "bg-muted/40",
  cancelled: "bg-muted/40 text-muted-foreground",
};

/** An agreement without an end date runs until someone ends it. The missing date is flagged under Expiration. */
export function AgreementStageBadge({ stage }: { stage: AgreementStage }) {
  const { t } = useMemberLanguage();
  return <Badge variant="outline" className={cn("font-normal", colors[stage])}>{t(agreementStageLabels[stage === "no_end_date" ? "active" : stage])}</Badge>;
}

export function MissingExpirationBadge() {
  const { t } = useMemberLanguage();
  return <Badge variant="outline" className={cn("font-normal", undefinedPillColor)}>{t("Missing")}</Badge>;
}

/** Such as "Ends today", "12 days left" or "Ended 3 days ago". */
export function useDaysLeftLabel() {
  const { t } = useMemberLanguage();
  return (endsOn: string, today: string) => {
    const days = daysUntil(endsOn, today);
    if (days === 0) return t("Ends today");
    if (days === 1) return t("1 day left");
    if (days === -1) return t("Ended yesterday");
    return days > 0 ? t("{count} days left", { count: days }) : t("Ended {count} days ago", { count: -days });
  };
}
