import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Badge } from "@libs/components/ui/badge";
import { Button } from "@libs/components/ui/button";
import { Card } from "@libs/components/ui/card";
import { Label } from "@libs/components/ui/label";
import { Skeleton } from "@libs/components/ui/skeleton";
import { Switch } from "@libs/components/ui/switch";
import { dateLabel } from "./dates";
import { FEATURE_TOGGLES, type FeatureToggleKey } from "./feature-toggles";
import { MemberRouteSkeleton } from "./LoadingSkeletons";
import { isPlatformAdministrator, useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";
import { loadWorkspaceSeasons } from "./member-access-api";
import type { WorkspaceSeason } from "./workspace-seasons";

const seasonStates: Record<WorkspaceSeason["state"], string> = { upcoming: "Upcoming", current: "Current", earlier: "Earlier" };

const rowStyle = "flex min-h-16 items-center justify-between gap-6 py-3";

/** One topic: a heading in line with the text of the card below it. */
function SettingsSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="space-y-3">
    <h2 id={id} className="px-4 text-base font-medium">{title}</h2>
    <Card className="gap-0 px-4 py-0">{children}</Card>
  </section>;
}

function Seasons() {
  const { authUserId } = useMemberFeatureAccess();
  const { t, language } = useMemberLanguage();
  const notify = useNotify();
  const heading = useId();
  const [seasons, setSeasons] = useState<WorkspaceSeason[]>();
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const load = useCallback(async () => {
    const current = ++request.current;
    setFailed(false);
    try {
      const next = await loadWorkspaceSeasons({ current: authUserId });
      if (current === request.current) setSeasons(next);
    } catch (error) {
      if (current !== request.current) return;
      setFailed(true);
      notify(t("Could not load the seasons"), t(error instanceof Error ? error.message : "Try again."), { id: "workspace-seasons", variant: "error", href: null });
    }
  }, [authUserId, notify, t]);
  useEffect(() => {
    const requests = request;
    void load();
    return () => { requests.current++; };
  }, [load]);

  return <SettingsSection id={heading} title={t("Seasons")}>
    {seasons ? <ul aria-labelledby={heading} className="divide-y">
      {seasons.map(({ code, startsOn, endsOn, state }) => <li key={code} className={rowStyle}>
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium">{code}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{dateLabel(startsOn, language)} – {dateLabel(endsOn, language)}</p>
        </div>
        {state === "current" ? <Badge variant="secondary">{t(seasonStates[state])}</Badge>
          : <span className="text-muted-foreground">{t(seasonStates[state])}</span>}
      </li>)}
    </ul> : failed ? <div className={rowStyle}><Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button></div>
      : <div role="status" aria-label={t("Loading seasons")} className={rowStyle}>
        <div className="space-y-2"><Skeleton className="h-3.5 w-10" /><Skeleton className="h-3 w-40" /></div><Skeleton className="h-5 w-16" />
      </div>}
  </SettingsSection>;
}

function FeatureToggles() {
  const { member, setFeatureToggle, reload } = useMemberFeatureAccess();
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const heading = useId();
  const [saving, setSaving] = useState<FeatureToggleKey | null>(null);

  async function change({ key, label }: typeof FEATURE_TOGGLES[number], enabled: boolean) {
    if (saving) return;
    setSaving(key);
    try {
      await setFeatureToggle(key, enabled);
    } catch {
      notify(t("Could not update {feature}", { feature: t(label) }), t("Reload to check the current settings."), {
        variant: "error", href: null, action: { label: t("Reload"), onClick: reload },
      });
    } finally {
      setSaving(null);
    }
  }

  return <SettingsSection id={heading} title={t("Features")}>
    <div className="divide-y">
      {FEATURE_TOGGLES.map(toggle => {
        const id = `feature-${toggle.key}`;
        return <div key={toggle.key} className={rowStyle}>
          <div className="min-w-0 space-y-0.5">
            <Label htmlFor={id} className="leading-5">{t(toggle.label)}</Label>
            <p id={`${id}-description`} className="text-xs text-muted-foreground">{t(toggle.description)}</p>
          </div>
          {saving === toggle.key && <span role="status" className="sr-only">{t("Saving…")}</span>}
          <Switch
            id={id}
            aria-describedby={`${id}-description`}
            checked={member?.featureToggles[toggle.key]}
            aria-disabled={!!saving}
            className="data-unchecked:bg-foreground/30 aria-disabled:opacity-50"
            onCheckedChange={enabled => void change(toggle, enabled)}
          />
        </div>;
      })}
    </div>
  </SettingsSection>;
}

/** What applies to everyone in Helix. Only platform administrators open it, and the server checks every request again. */
export function WorkspaceSettings() {
  const { member, status, reload } = useMemberFeatureAccess();
  const { t } = useMemberLanguage();
  if (status === "loading") return <MemberRouteSkeleton />;
  if (status === "unavailable") return <Button className="self-start" variant="outline" onClick={reload}>{t("Try again")}</Button>;
  if (!isPlatformAdministrator(member)) return <Navigate to="/" replace />;
  return <div className="mx-auto w-full max-w-2xl space-y-10 py-4 md:px-4 md:py-12">
    <h1 className="px-4 text-3xl font-medium tracking-tight">{t("Workspace settings")}</h1>
    <Seasons />
    <FeatureToggles />
  </div>;
}
