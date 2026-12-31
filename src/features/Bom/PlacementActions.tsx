import { useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { focusSystemsHeading } from "./focus";
import { allowToastAction, EntryForm, revisionLabel } from "./BomForms";
import { useBomSave, type SaveBom } from "./useBomSave";
import type { BomPlacement, BomRevision, BomWorkspace } from "./types";

type Props = {
  data: BomWorkspace;
  placement: BomPlacement;
  revision: BomRevision;
  save: SaveBom;
  reload?: () => void;
};

function RevisionUses({ data, placement }: Pick<Props, "data" | "placement">) {
  const { t } = useMemberLanguage();
  const builds = new Map(data.builds.map(build => [build.id, build.name]));
  const subsystems = new Map(data.subsystems.map(item => [item.id, item.name]));
  const revisions = new Map(data.revisions.map(item => [item.id, item.name]));
  const rows = new Map(data.placements.map(item => [item.id, item]));
  const uses = data.placements.filter(row => row.revisionId === placement.revisionId);
  return <div className="grid gap-1 text-xs text-muted-foreground">
    <p>{t("Uses of this revision ({count})", { count: uses.length })}</p>
    <ul className="max-h-24 list-inside list-disc overflow-y-auto [overflow-wrap:anywhere]">
      {uses.map(row => {
        const parent = row.parentId ? rows.get(row.parentId) : null;
        return <li key={row.id}>
          {row.id === placement.id && <strong>{t("This placement")} · </strong>}
          {[builds.get(row.buildId), subsystems.get(row.subsystemId), parent && revisions.get(parent.revisionId)].filter(Boolean).join(" / ")}
          {" · "}{row.quantity} {row.unit} · {row.id.slice(0, 8)}
        </li>;
      })}
    </ul>
    <p>{t("Changing the revision affects only this placement.")}</p>
  </div>;
}

type DialogProps = Props & { trigger: HTMLButtonElement | null; close: () => void };
function returnFocus(event: Event, trigger: HTMLButtonElement | null) {
  event.preventDefault();
  if (trigger?.isConnected) trigger.focus();
  else focusSystemsHeading();
}

export function RemovePlacement({ data, placement, revision, save, reload, trigger, close }: DialogProps) {
  const { t } = useMemberLanguage();
  const cancel = useRef<HTMLButtonElement>(null);
  const { pending, submit, invalidate } = useBomSave(save, () => {}, close);
  const remove = () => submit({ action: "remove_placement", id: placement.id, season: data.season, expectedVersion: data.version });
  return <Dialog open onOpenChange={() => {
    if (!pending) { invalidate(); close(); }
  }}>
    <DialogContent data-bom-dialog="" onInteractOutside={allowToastAction} showCloseButton={false} onCloseAutoFocus={event => returnFocus(event, trigger)} onOpenAutoFocus={event => {
      event.preventDefault();
      cancel.current?.focus();
    }}>
      <DialogHeader>
        <DialogTitle>{t("Remove placement")}</DialogTitle>
        <DialogDescription className="[overflow-wrap:anywhere]">
          {t("Remove {name} from the car? Other placements and the revision will stay unchanged.", { name: revisionLabel(revision) })}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline" disabled={pending} ref={cancel}>{t("Cancel")}</Button></DialogClose>
        {reload ? <Button type="button" onClick={reload}>{t("Reload saved version")}</Button>
          : <Button type="button" variant="destructive" disabled={pending} onClick={() => void remove()}>{t("Confirm removal")}</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function PlacementActions({ trigger, close, ...props }: DialogProps) {
  const { data, placement, revision, save, reload } = props;
  const { t } = useMemberLanguage();
  const [busy, setBusy] = useState(false);
  const name = revisionLabel(revision);
  return <Dialog open onOpenChange={value => { if (!value && !busy) close(); }}>
    <DialogContent data-bom-dialog="" onInteractOutside={allowToastAction} className="max-h-[92dvh] overflow-y-auto [overflow-wrap:anywhere]" showCloseButton={false}
      onCloseAutoFocus={event => returnFocus(event, trigger)}>
      <DialogHeader>
        <DialogTitle>{t("Edit placement")}</DialogTitle>
        <DialogDescription>
          {name}{revision.kind === "assembly" && <> · {t("Moving an assembly also moves its contents.")}</>}
        </DialogDescription>
      </DialogHeader>
      <RevisionUses data={data} placement={placement} />
      <EntryForm key={placement.id} action="place_revision" data={data} buildId={placement.buildId}
        editing={placement} save={save} reload={reload} close={close} setBusy={setBusy}
        submitLabel={t("Save changes")} />
    </DialogContent>
  </Dialog>;
}
