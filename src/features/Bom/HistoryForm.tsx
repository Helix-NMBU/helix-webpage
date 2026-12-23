import type { FormEvent, ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { DialogClose, DialogFooter } from "@libs/components/ui/dialog";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";

type Props = {
  busy: boolean;
  pending: boolean;
  recorded: boolean;
  valid: boolean;
  changed: boolean;
  reload?: () => void;
  review: () => void;
  reviewLabel?: string;
  reviewMessage: string;
  destructive?: boolean;
  saveLabel: string;
  onChange: () => void;
  onSubmit: (data: FormData) => void;
  children: ReactNode;
};

export function HistoryForm({ busy, pending, recorded, valid, changed, reload, review, reviewMessage,
  reviewLabel = "Use current details", destructive, saveLabel, onChange, onSubmit, children }: Props) {
  const { t } = useMemberLanguage();
  const locked = pending || busy || recorded || changed || !!reload;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locked && valid) onSubmit(new FormData(event.currentTarget));
  }
  return <form className="grid min-w-0 gap-4" onChange={onChange} onSubmit={submit}>
    <fieldset disabled={locked} className="grid min-w-0 gap-4">{children}</fieldset>
    {changed && !reload && !recorded && <p className="text-sm">{reviewMessage}</p>}
    <DialogFooter>
      <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t(recorded ? "Close" : "Cancel")}</Button></DialogClose>
      {reload ? <Button key="reload" type="button" disabled={busy} onClick={reload}>{t("Reload saved version")}</Button> :
        !recorded && changed ? <Button key="review" type="button" disabled={pending || busy} onClick={review}>{t(reviewLabel)}</Button> :
        !recorded && <Button key="save" type="submit" variant={destructive ? "destructive" : "default"}
          disabled={locked || !valid}>{t(saveLabel)}</Button>}
    </DialogFooter>
  </form>;
}
