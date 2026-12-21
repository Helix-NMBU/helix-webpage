import { useRef, useState } from "react";
import { IconPencil } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@libs/components/ui/dialog";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { EntryForm, revisionLabel, type SaveBom } from "./BomForms";
import { canEditSubsystem } from "./model";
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

function RemovePlacement({ data, placement, revision, save, reload, onBusy }: Props & { onBusy: (busy: boolean) => void }) {
  const { t } = useMemberLanguage();
  const cancel = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);
  if (data.placements.some(item => item.parentId === placement.id)) {
    return null;
  }
  async function remove() {
    if (pending) return;
    setPending(true);
    onBusy(true);
    try {
      if (await save({ action: "remove_placement", id: placement.id, season: data.season, expectedVersion: data.version })) setOpen(false);
    } finally {
      setPending(false);
      onBusy(false);
    }
  }
  return <Dialog open={open} onOpenChange={value => { if (!pending) setOpen(value); }}>
    <DialogTrigger asChild><Button className="sm:mr-auto" type="button" variant="destructive">{t("Remove placement")}</Button></DialogTrigger>
    <DialogContent showCloseButton={false} onOpenAutoFocus={event => {
      event.preventDefault();
      cancel.current?.focus();
    }}>
      <DialogHeader>
        <DialogTitle>{t("Remove placement")}</DialogTitle>
        <DialogDescription className="[overflow-wrap:anywhere]">
          {t("Remove {name} from this build? Other placements and the revision will stay unchanged.", { name: revisionLabel(revision) })}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline" disabled={pending} ref={cancel}>{t("Cancel")}</Button></DialogClose>
        <Button type="button" variant="destructive" disabled={pending || !!reload} onClick={() => void remove()}>{t("Confirm removal")}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function PlacementActions(props: Props) {
  const { data, placement, revision, save, reload } = props;
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (!canEditSubsystem(data, placement.subsystemId)) return null;
  const name = revisionLabel(revision);
  return <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
    <DialogTrigger asChild>
      <MemberIconButton ref={trigger} icon={IconPencil} label="Edit placement · {name} · {id}" values={{ name, id: placement.id.slice(0, 8) }} />
    </DialogTrigger>
    <DialogContent className="max-h-[92dvh] overflow-y-auto [overflow-wrap:anywhere]" showCloseButton={false}
      onCloseAutoFocus={event => {
        if (!trigger.current?.isConnected) {
          event.preventDefault();
          document.querySelector<HTMLButtonElement>("[data-bom-placements-tab]")?.focus();
        }
      }}>
      <DialogHeader>
        <DialogTitle>{t("Edit placement")}</DialogTitle>
        <DialogDescription>
          {name}{revision.kind === "assembly" && <> · {t("Moving an assembly also moves its contents.")}</>}
        </DialogDescription>
      </DialogHeader>
      <RevisionUses data={data} placement={placement} />
      <EntryForm key={JSON.stringify(placement)} action="place_revision" data={data} buildId={placement.buildId}
        editing={placement} save={save} reload={reload} close={() => setOpen(false)} setBusy={setBusy}
        submitLabel={t("Save changes")} remove={<RemovePlacement {...props} onBusy={setBusy} />} />
    </DialogContent>
  </Dialog>;
}
