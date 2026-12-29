import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { componentTotals, formatAmount, type ComponentItem } from "./components";

/** "From" marks a sum that still lacks some prices. */
export function Cost({ items }: { items: ComponentItem[] }) {
  const { t } = useMemberLanguage();
  const { expected, unpriced } = componentTotals(items);
  if (unpriced === items.length) return <span className="text-muted-foreground">–</span>;
  return <>{unpriced ? t("From {amount}", { amount: formatAmount(expected) }) : formatAmount(expected)}</>;
}
