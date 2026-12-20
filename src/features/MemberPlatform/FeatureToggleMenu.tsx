import { useState } from "react";
import { Button } from "@libs/components/ui/button";
import { Label } from "@libs/components/ui/label";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@libs/components/ui/popover";
import { Switch } from "@libs/components/ui/switch";
import { FEATURE_TOGGLES, type FeatureToggleKey } from "./feature-toggles";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";

export function FeatureToggleMenu({ disabled }: { disabled: boolean }) {
  const { member, setFeatureToggle, reload } = useMemberFeatureAccess();
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [saving, setSaving] = useState<FeatureToggleKey | null>(null);

  async function change({ key, label }: typeof FEATURE_TOGGLES[number], enabled: boolean) {
    if (saving || disabled) return;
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

  if (!member) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="xs" className="px-1.5 font-normal text-muted-foreground" disabled={disabled}>
          {t("Feature toggles")}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-80 gap-3 pb-1" aria-label={t("Feature toggles")}>
        <PopoverHeader>
          <PopoverTitle>{t("Feature toggles")}</PopoverTitle>
          <PopoverDescription>{t("Changes apply to all members.")}</PopoverDescription>
        </PopoverHeader>
        <div className="max-h-[50vh] divide-y overflow-y-auto border-t">
          {FEATURE_TOGGLES.map(toggle => (
            <div key={toggle.key} className="flex items-center gap-3 pr-3">
              <Label className="flex-1 py-4" htmlFor={`feature-${toggle.key}`}>{t(toggle.label)}</Label>
              {saving === toggle.key && <span role="status" className="text-xs text-muted-foreground">{t("Saving…")}</span>}
              <Switch
                id={`feature-${toggle.key}`}
                checked={member.featureToggles[toggle.key]}
                aria-disabled={disabled || !!saving}
                className="data-unchecked:bg-foreground/30 aria-disabled:opacity-50"
                onCheckedChange={enabled => void change(toggle, enabled)}
              />
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
