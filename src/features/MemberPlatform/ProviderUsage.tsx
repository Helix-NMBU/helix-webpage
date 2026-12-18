import { IconGauge } from "@tabler/icons-react";
import { SidebarMenuButton } from "@libs/components/ui/sidebar";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useMemberLanguage } from "./MemberLanguage";

export function ProviderUsage({ disabled, onNavigate }: {
  disabled: boolean;
  onNavigate: (to: string, opener?: HTMLElement) => void;
}) {
  const { language, t } = useMemberLanguage();
  const { member, status } = useMemberFeatureAccess();
  const provider = member?.modelProviders?.chatgpt;
  if (status !== "ready" || provider?.connected !== true) return null;

  const value = provider.monthlyUsagePercent;
  const percent = typeof value === "number" && value >= 0 && value <= 100 ? Math.round(value) : null;
  const month = new Date().toLocaleString(language, { month: "long" });
  const label = `${t("Usage")} · ${month}`;
  const description = percent === null ? t("Usage unavailable") : `${percent}%`;

  return (
    <SidebarMenuButton
      className="h-8 rounded-lg bg-sidebar-accent/70 text-xs font-medium"
      tooltip={`${label} · ${description}`}
      aria-label={label}
      aria-description={description}
      title={percent === null ? description : undefined}
      disabled={disabled}
      onClick={event => onNavigate("/settings#model-providers", event.currentTarget)}
    >
      {percent === null ? <IconGauge aria-hidden="true" className="text-muted-foreground" /> : (
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5! -rotate-90 group-data-[collapsible=icon]:size-4!" fill="none" strokeWidth="3">
          <circle cx="10" cy="10" r="8" className="stroke-sidebar-foreground/15" />
          <circle cx="10" cy="10" r="8" className="stroke-sidebar-primary" pathLength="100" strokeDasharray={`${percent} 100`} />
        </svg>
      )}
      <span className="truncate">{label}</span>
      <span className="ml-auto tabular-nums text-sidebar-foreground/75">{percent === null ? "—" : description}</span>
    </SidebarMenuButton>
  );
}
