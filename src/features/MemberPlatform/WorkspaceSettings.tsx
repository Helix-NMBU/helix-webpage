import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Label } from "@libs/components/ui/label";
import { Switch } from "@libs/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { dateLabel } from "./dates";
import { FEATURE_TOGGLES, type FeatureToggleKey } from "./feature-toggles";
import { MemberRouteSkeleton, RowsSkeleton } from "./LoadingSkeletons";
import { isPlatformAdministrator, useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";
import { loadWorkspaceSeasons } from "./member-access-api";
import type { WorkspaceSeason } from "./workspace-seasons";

const seasonStates: Record<WorkspaceSeason["state"], string> = { upcoming: "Upcoming", current: "Current", earlier: "Earlier" };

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

  return <section aria-labelledby={heading} className="space-y-2">
    <h2 id={heading} className="text-base font-medium">{t("Seasons")}</h2>
    {seasons ? <Table aria-labelledby={heading}>
      <TableHeader><TableRow>
        <TableHead>{t("Season")}</TableHead><TableHead>{t("Starts")}</TableHead><TableHead>{t("Ends")}</TableHead><TableHead>{t("Status")}</TableHead>
      </TableRow></TableHeader>
      <TableBody>{seasons.map(({ code, startsOn, endsOn, state }) => <TableRow key={code}>
        <TableCell className="font-medium">{code}</TableCell>
        <TableCell className="tabular-nums">{dateLabel(startsOn, language)}</TableCell>
        <TableCell className="tabular-nums">{dateLabel(endsOn, language)}</TableCell>
        <TableCell className={state === "current" ? undefined : "text-muted-foreground"}>{t(seasonStates[state])}</TableCell>
      </TableRow>)}</TableBody>
    </Table> : failed ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button>
      : <RowsSkeleton label={t("Loading seasons")} columns={4} rows={2} />}
  </section>;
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

  return <section aria-labelledby={heading} className="space-y-2">
    <h2 id={heading} className="text-base font-medium">{t("Feature toggles")}</h2>
    <div className="divide-y border-y">
      {FEATURE_TOGGLES.map(toggle => <div key={toggle.key} className="flex items-center gap-3 pr-2">
        <Label className="flex-1 px-2 py-3 font-normal" htmlFor={`feature-${toggle.key}`}>{t(toggle.label)}</Label>
        {saving === toggle.key && <span role="status" className="text-xs text-muted-foreground">{t("Saving…")}</span>}
        <Switch
          id={`feature-${toggle.key}`}
          checked={member?.featureToggles[toggle.key]}
          aria-disabled={!!saving}
          className="data-unchecked:bg-foreground/30 aria-disabled:opacity-50"
          onCheckedChange={enabled => void change(toggle, enabled)}
        />
      </div>)}
    </div>
  </section>;
}

/** What applies to everyone in Helix. Only platform administrators open it, and the server checks every request again. */
export function WorkspaceSettings() {
  const { member, status, reload } = useMemberFeatureAccess();
  const { t } = useMemberLanguage();
  if (status === "loading") return <MemberRouteSkeleton />;
  if (status === "unavailable") return <Button className="self-start" variant="outline" onClick={reload}>{t("Try again")}</Button>;
  if (!isPlatformAdministrator(member)) return <Navigate to="/" replace />;
  return <div className="mx-auto w-full max-w-3xl space-y-8 px-2 py-6 sm:px-6">
    <h1 className="sr-only">{t("Workspace settings")}</h1>
    <Seasons />
    <FeatureToggles />
  </div>;
}
