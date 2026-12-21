import { useId, useState } from "react";
import { Label } from "@libs/components/ui/label";
import { Checkbox } from "@libs/components/ui/checkbox";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";

// A later reload must never inherit confirmation for a previous revision.
export function useTaskRevisionReview(revision: number, busy: boolean) {
  const { t } = useMemberLanguage();
  const id = useId();
  const [initial] = useState(revision);
  const [confirmed, setConfirmed] = useState<number>();
  const changed = initial !== revision;
  const required = changed && confirmed !== revision;
  const control = changed && <div className="flex items-center gap-2">
    <Checkbox id={id} checked={!required} disabled={busy} onCheckedChange={checked => setConfirmed(checked === true ? revision : undefined)} />
    <Label htmlFor={id}>{t("I reviewed the updated record and my changes.")}</Label>
  </div>;
  return { required, control };
}
