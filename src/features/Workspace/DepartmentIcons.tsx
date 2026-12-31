import { IconUserSquare } from "@tabler/icons-react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { getDepartmentIcon } from "./department-icons";

export function DepartmentIcons({ names, compact = false }: { names: string[]; /** One short row for a card. */ compact?: boolean }) {
  const { t } = useMemberLanguage();
  if (!names.length) {
    const empty = t("No department");
    return compact
      ? <span title={empty} role="img" aria-label={empty}><IconUserSquare className="size-3.5 opacity-50" aria-hidden="true" /></span>
      : <span className="text-muted-foreground">{empty}</span>;
  }
  const shown = compact ? names.slice(0, 3) : names;
  const rest = names.slice(shown.length).join(", ");
  return <span className={`inline-flex items-center ${compact ? "gap-1.5" : "flex-wrap gap-2"}`}>
    {shown.map(name => {
      const Icon = getDepartmentIcon(name);
      return <span key={name} title={name} role="img" aria-label={name}><Icon className={`shrink-0 text-muted-foreground ${compact ? "size-3.5" : "size-4"}`} aria-hidden="true" /></span>;
    })}
    {rest && <span title={rest} role="img" aria-label={rest}>+{names.length - shown.length}</span>}
  </span>;
}
