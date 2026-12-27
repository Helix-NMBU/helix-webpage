import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { Switch } from "@libs/components/ui/switch";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { PARTNER_TIERS, type PartnerAccessChange, type PartnerAccount, type PartnerContact, type PartnerTier } from "./types";

export const TIER_LABELS: Record<PartnerTier, string> = {
  partner: "Partner", service: "Service", bronze: "Bronze", silver: "Silver", gold: "Gold", platinum: "Platinum", main: "Main sponsor",
};
export function tierAccess(tier: PartnerTier | null) {
  if (!tier || tier === "partner" || tier === "service") return "This tier does not include any portal pages.";
  return tier === "bronze" ? "Includes Engagement Requests." : "Includes Talent Directory and Engagement Requests.";
}

type DialogProps = {
  busy: boolean;
  onClose: () => void;
  onSave: (change: PartnerAccessChange) => void;
};

function EditDialog({ title, description, submit, busy, onClose, onSubmit, children }: Omit<DialogProps, "onSave"> & {
  title: string; description: string; submit: string; onSubmit: () => void; children: ReactNode;
}) {
  const { t } = useMemberLanguage();
  // The dialog opens from several buttons, so return focus to the one that was used.
  const [opener] = useState(() => document.activeElement);
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto" showCloseButton={!busy} onCloseAutoFocus={event => {
      if (opener instanceof HTMLElement && opener.isConnected) { event.preventDefault(); opener.focus(); }
    }}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={(event: FormEvent) => { event.preventDefault(); if (!busy) onSubmit(); }}>
        {children}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t("Cancel")}</Button>
          <Button type="submit" disabled={busy}>{busy ? t("Saving...") : submit}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

export function PartnerDialog({ partner, onSave, ...dialog }: DialogProps & { partner: PartnerAccount | null }) {
  const { t } = useMemberLanguage();
  const [name, setName] = useState("");
  const [active, setActive] = useState(partner?.active ?? true);
  const [tier, setTier] = useState<PartnerTier | null>(partner?.tier ?? null);
  const [startsOn, setStartsOn] = useState(partner?.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(partner?.endsOn ?? "");
  return <EditDialog {...dialog}
    title={partner ? t("Edit access for {name}", { name: partner.name }) : t("Add partner")}
    description={t("The tier and dates apply to every contact at this partner.")}
    submit={partner ? t("Save changes") : t("Add partner")}
    onSubmit={() => onSave({
      operation: "partner", active, tier, startsOn: startsOn || null, endsOn: endsOn || null,
      ...(partner ? { id: partner.id, expectedRevision: partner.revision } : { name: name.trim() }),
    })}>
    {!partner && <div className="space-y-2">
      <Label htmlFor="partner-name">{t("Partner name")}</Label>
      <Input id="partner-name" value={name} onChange={event => setName(event.target.value)} required maxLength={160} disabled={dialog.busy} aria-describedby="partner-name-help" />
      <p id="partner-name-help" className="text-xs text-muted-foreground">{t("If the partner is already listed under Companies, enter the same name.")}</p>
    </div>}
    <div className="space-y-2">
      <Label htmlFor="partner-tier">{t("Agreement tier")}</Label>
      <Select value={tier ?? ""} onValueChange={value => setTier(value as PartnerTier)} disabled={dialog.busy} required={active}>
        <SelectTrigger id="partner-tier" className="w-full" aria-describedby="partner-tier-help"><SelectValue placeholder={t("Choose a tier")} /></SelectTrigger>
        <SelectContent>{PARTNER_TIERS.map(value => <SelectItem key={value} value={value}>{t(TIER_LABELS[value])}</SelectItem>)}</SelectContent>
      </Select>
      <p id="partner-tier-help" className="text-xs text-muted-foreground">{t(tier ? tierAccess(tier) : "The tier decides which portal pages the partner can open.")}</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2"><Label htmlFor="partner-starts">{t("First day")}</Label><Input id="partner-starts" type="date" value={startsOn} onChange={event => setStartsOn(event.target.value)} required={active} disabled={dialog.busy} /></div>
      <div className="space-y-2"><Label htmlFor="partner-ends">{t("Last day")}</Label><Input id="partner-ends" type="date" value={endsOn} min={startsOn || undefined} onChange={event => setEndsOn(event.target.value)} required={active} disabled={dialog.busy} /></div>
    </div>
    <AccessSwitch id="partner-active" label={t("Portal access")} help={t("Turning this off removes access for every contact.")} checked={active} onChange={setActive} disabled={dialog.busy} />
  </EditDialog>;
}

export function ContactDialog({ partner, contact, onSave, ...dialog }: DialogProps & { partner: PartnerAccount; contact: PartnerContact | null }) {
  const { t } = useMemberLanguage();
  const [name, setName] = useState(contact?.name ?? "");
  const [email, setEmail] = useState(contact?.email ?? "");
  const [active, setActive] = useState(contact?.active ?? true);
  return <EditDialog {...dialog}
    title={contact ? t("Edit access for {name}", { name: contact.name || contact.email }) : t("Add contact to {name}", { name: partner.name })}
    description={t("The contact signs in to the partner portal with a code sent to this email address. Saving does not send an invitation.")}
    submit={contact ? t("Save changes") : t("Add contact")}
    onSubmit={() => onSave({
      operation: "contact", partnerId: partner.id, expectedRevision: partner.revision, ...(contact ? { id: contact.id } : {}),
      name: name.trim(), email: email.trim(), active,
    })}>
    <div className="space-y-2"><Label htmlFor="contact-name">{t("Name")}</Label><Input id="contact-name" value={name} onChange={event => setName(event.target.value)} maxLength={160} disabled={dialog.busy} /></div>
    <div className="space-y-2"><Label htmlFor="contact-email">{t("Email")}</Label><Input id="contact-email" type="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} disabled={dialog.busy} /></div>
    {contact && <AccessSwitch id="contact-active" label={t("Portal access")} help={t("Turning this off removes access for this contact only.")} checked={active} onChange={setActive} disabled={dialog.busy} />}
  </EditDialog>;
}

function AccessSwitch({ id, label, help, checked, onChange, disabled }: { id: string; label: string; help: string; checked: boolean; onChange: (value: boolean) => void; disabled: boolean }) {
  return <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
    <div className="space-y-1"><Label htmlFor={id}>{label}</Label><p id={`${id}-help`} className="text-xs text-muted-foreground">{help}</p></div>
    <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} aria-describedby={`${id}-help`} />
  </div>;
}
