import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { compactDateLabel } from "../ProjectManagement/ProjectIndicators";

/** Working days that are left before something is delayed. */
export function Slack({ days }: { days: number | null | undefined }) {
  const { t } = useMemberLanguage();
  if (days === null || days === undefined) return <span className="text-muted-foreground">–</span>;
  const count = Math.abs(days);
  if (days < 0) return <span className="whitespace-nowrap text-destructive">{t(count === 1 ? "1 day late" : "{count} days late", { count })}</span>;
  return <span className="whitespace-nowrap">{t(count === 1 ? "1 day" : "{count} days", { count })}</span>;
}
export function Day({ date, late }: { date: string; late?: boolean }) {
  const { language } = useMemberLanguage();
  return <time dateTime={date} className={late ? "whitespace-nowrap text-destructive" : "whitespace-nowrap"}>{compactDateLabel(date, language)}</time>;
}
