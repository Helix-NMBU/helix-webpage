import { useCallback, useEffect, useRef, useState } from "react";
import { IconPencil, IconRefresh } from "@tabler/icons-react";
import { Badge } from "@libs/components/ui/badge";
import { Button } from "@libs/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@libs/components/ui/card";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import type { RequestsPanelProps } from "../SponsorWorkspace/RequestsPanel";
import { ContactDialog, PartnerDialog, TIER_LABELS, tierAccess } from "./PartnerDialogs";
import type { PartnerAccessChange, PartnerAccessList, PartnerAccessState, PartnerContact } from "./types";

const STATE_LABELS: Record<PartnerAccessState, string> = {
  active: "Access on", scheduled: "Not started", ended: "Agreement ended", off: "Access off",
};
type Editing = { kind: "new" } | { kind: "partner" } | { kind: "contact"; contact: PartnerContact | null };

export function PartnerAccessPanel({ request }: { request: RequestsPanelProps["request"] }) {
  const { t, language } = useMemberLanguage();
  const notify = useNotify();
  const [data, setData] = useState<PartnerAccessList | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const selected = data?.partners.find(item => item.id === selectedId) ?? null;

  const load = useCallback(async () => {
    const current = ++version.current;
    setLoading(true);
    try {
      const result = await request<PartnerAccessList>("partner-access");
      if (version.current === current) setData(result);
    } catch (error) {
      if (version.current !== current) return;
      notify(t("Could not load partner access"), t(error instanceof Error ? error.message : "Try again."), {
        variant: "error", href: null, action: { label: t("Try again"), onClick: () => { void load(); } },
      });
    } finally { if (version.current === current) setLoading(false); }
  }, [request, notify, t]);
  // Changing the language must not reload the list or discard an open form.
  const start = useRef(load);
  start.current = load;
  useEffect(() => {
    void start.current();
    return () => { version.current += 1; };
  }, [request]);

  async function save(change: PartnerAccessChange) {
    const current = ++version.current;
    setBusy(true);
    try {
      const result = await request<PartnerAccessList & { savedId: string }>("partner-access", { method: "POST", body: JSON.stringify(change) });
      if (version.current !== current) return;
      setData(result);
      setSelectedId(result.savedId);
      setEditing(null);
    } catch (error) {
      if (version.current !== current) return;
      notify(t("Could not save partner access"), t(error instanceof Error ? error.message : "Try again."), {
        variant: "error", href: null, action: { label: t("Reload list"), onClick: () => { setEditing(null); void load(); } },
      });
    } finally { if (version.current === current) { setBusy(false); setLoading(false); } }
  }

  const day = (value: string) => new Intl.DateTimeFormat(language === "nb" ? "nb-NO" : "en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
  const period = (startsOn: string | null, endsOn: string | null) => {
    if (startsOn && endsOn) return t("{start} to {end}", { start: day(startsOn), end: day(endsOn) });
    return t(startsOn || endsOn ? startsOn ? "From {date}, no end date" : "Until {date}" : "No dates set", { date: startsOn || endsOn ? day((startsOn ?? endsOn)!) : "" });
  };
  const dialog = { busy, onClose: () => setEditing(null), onSave: (change: PartnerAccessChange) => { void save(change); } };

  return <section className="space-y-6" aria-labelledby="partner-access-heading" aria-busy={loading}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="partner-access-heading" className="sr-only">{t("Partner access")}</h2><p className="text-sm text-muted-foreground">{t("Decide which partners and contacts can use the partner portal.")}</p></div>
      <div className="flex items-center gap-2">
        <MemberIconButton icon={IconRefresh} label="Refresh partner access" disabled={busy || loading} onClick={() => { void load(); }} />
        <Button disabled={!data || busy} onClick={() => setEditing({ kind: "new" })}>{t("Add partner")}</Button>
      </div>
    </div>
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
      <Card className="min-w-0"><CardHeader><CardTitle>{t("Partners")}</CardTitle></CardHeader><CardContent>
        {!data ? loading ? <p role="status" className="text-sm text-muted-foreground">{t("Loading partners...")}</p> : <Button variant="outline" onClick={() => { void load(); }}>{t("Try again")}</Button>
          : data.partners.length ? <ul className="space-y-2">{data.partners.map(item => <li key={item.id}>
            <Button variant={item.id === selectedId ? "secondary" : "ghost"} aria-current={item.id === selectedId || undefined} className="h-auto w-full items-start justify-start whitespace-normal px-3 py-3 text-left" disabled={busy} onClick={() => setSelectedId(item.id)}>
              <span className="min-w-0 space-y-2"><span className="block break-words font-medium">{item.name}</span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Badge variant="outline">{t(STATE_LABELS[item.state])}</Badge>{t(item.tier ? TIER_LABELS[item.tier] : "No tier")}</span></span>
            </Button>
          </li>)}</ul> : <p className="text-sm text-muted-foreground">{t("No partners have portal access yet.")}</p>}
      </CardContent></Card>
      <Card className="min-w-0">{selected ? <>
        <CardHeader><div className="flex items-start justify-between gap-3"><CardTitle className="min-w-0 break-words text-xl">{selected.name}</CardTitle>
          <MemberIconButton icon={IconPencil} label="Edit access for {name}" values={{ name: selected.name }} disabled={busy} onClick={() => setEditing({ kind: "partner" })} /></div></CardHeader>
        <CardContent className="space-y-6">
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div className="space-y-1"><dt className="text-muted-foreground">{t("Portal access")}</dt><dd>{t(STATE_LABELS[selected.state])}</dd></div>
            <div className="space-y-1"><dt className="text-muted-foreground">{t("Agreement tier")}</dt><dd>{t(selected.tier ? TIER_LABELS[selected.tier] : "No tier")}</dd></div>
            <div className="space-y-1"><dt className="text-muted-foreground">{t("Agreement period")}</dt><dd>{period(selected.startsOn, selected.endsOn)}</dd></div>
          </dl>
          <p className="text-sm text-muted-foreground">{t(tierAccess(selected.tier))}</p>
          <div className="space-y-3 border-t pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-medium">{t("Contacts")}</h3><Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing({ kind: "contact", contact: null })}>{t("Add contact")}</Button></div>
            {selected.contacts.length ? <ul className="divide-y">{selected.contacts.map(contact => <li key={contact.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0 text-sm"><p className="break-words font-medium">{contact.name || contact.email}</p>{contact.name && <p className="break-all text-muted-foreground">{contact.email}</p>}
                {contact.active && contact.expiresAt && <p className="text-xs text-muted-foreground">{t("Access ends {date}", { date: day(contact.expiresAt) })}</p>}</div>
              <div className="flex shrink-0 items-center gap-2">{!contact.active && <Badge variant="outline">{t("Access off")}</Badge>}
                <MemberIconButton icon={IconPencil} label="Edit access for {name}" values={{ name: contact.name || contact.email }} disabled={busy} onClick={() => setEditing({ kind: "contact", contact })} /></div>
            </li>)}</ul> : <p className="text-sm text-muted-foreground">{t("No contacts yet. Add one to let this partner sign in.")}</p>}
          </div>
        </CardContent>
      </> : <CardContent><p className="text-sm text-muted-foreground">{t("Select a partner to see its agreement and contacts.")}</p></CardContent>}</Card>
    </div>
    {editing?.kind === "new" && <PartnerDialog partner={null} {...dialog} />}
    {editing?.kind === "partner" && selected && <PartnerDialog partner={selected} {...dialog} />}
    {editing?.kind === "contact" && selected && <ContactDialog partner={selected} contact={editing.contact} {...dialog} />}
  </section>;
}
