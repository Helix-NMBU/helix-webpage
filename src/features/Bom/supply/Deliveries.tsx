import { useEffect, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { delivered, type Allocation, type SupplyAction, type SupplyView } from "./model";

type Actions = { save: (action: SupplyAction, clear?: () => void) => void; invalidate: () => void };

function QuantityForm({ allocation, name, limit, save, invalidate, clear }: Actions & {
  allocation?: Allocation; name?: string; limit: number; clear?: () => void;
}) {
  const { t } = useMemberLanguage();
  const [quantity, setQuantity] = useState("");
  // Only our own receipt ID acknowledges this draft. Another buyer's
  // delivery may reduce the limit without invalidating the entered quantity.
  const [receiptId, setReceiptId] = useState(() => crypto.randomUUID());
  const recorded = allocation?.receipts.some(receipt => receipt.id === receiptId);
  useEffect(() => {
    if (recorded) {
      setQuantity("");
      setReceiptId(crypto.randomUUID());
    }
  }, [recorded]);
  return <form className="flex items-end gap-2" onSubmit={event => {
    event.preventDefault();
    if (allocation) save({ action: "receive", id: allocation.id, receiptId, quantity: Number(quantity) });
    else save({ action: "sponsor", quantity: Number(quantity) }, clear);
  }}>
    <Label className="grid min-w-0 flex-1 gap-2">
      {t(allocation ? "Delivery quantity" : "Sponsored quantity")}
      <Input type="number" required min="1" max={limit} value={quantity}
        onChange={event => { invalidate(); setQuantity(event.target.value); }} />
    </Label>
    <Button type="submit" size="sm" disabled={!quantity} aria-label={name ? t("Record receipt · {name}", { name }) : undefined}>
      {t(allocation ? "Record receipt" : "Add commitment")}
    </Button>
  </form>;
}

export function Deliveries({ editor, remaining, save, invalidate }: Actions & {
  editor: NonNullable<SupplyView["editor"]>; remaining: number;
}) {
  const { t, language } = useMemberLanguage();
  const { lines, allocations } = editor;
  const [sponsorDraft, setSponsorDraft] = useState(0);
  const date = new Intl.DateTimeFormat(language === "nb" ? "nb-NO" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
  return <>
    {remaining > 0 && <Collapsible key={sponsorDraft}>
      <CollapsibleTrigger asChild>
        <Button size="sm" variant="outline">{t("Add sponsored supply")}</Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-3">
        <QuantityForm limit={remaining} save={save} invalidate={invalidate}
          clear={() => setSponsorDraft(value => value + 1)} />
      </CollapsibleContent>
    </Collapsible>}
    {!!allocations.length && <ul className="divide-y border-y">
      {allocations.map(a => {
        const line = lines.find(l => l.id === a.lineId);
        const name = (line?.label ?? (a.lineId ? t("Purchase line") : t("Sponsored"))) +
          (line ? "" : " · " + a.id.slice(0,8));
        const left = a.quantity - delivered(a);
        return <li key={a.id} className="space-y-3 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="min-w-0 flex-1 basis-32">{name}</span>
            <span className="tabular-nums">{a.quantity} {a.unit}</span>
            {!!a.receipts.length && left > 0 && <Button variant="outline" size="sm"
              aria-label={t("Release remaining {count} {unit} · {name}", { count: left, unit: a.unit, name })}
              onClick={() => save({ action: "release_remaining", id: a.id })}>
              {t("Release remaining {count} {unit}", { count: left, unit: a.unit })}
            </Button>}
            {!a.receipts.length && <Button variant="outline" size="sm" aria-label={t("Release · {name}", { name })}
              onClick={() => save({ action: "release", id: a.id })}>{t("Release")}</Button>}
          </div>
          {!a.valid && <p className="text-destructive">{t("Invalid allocation")}</p>}
          {!!a.receipts.length && <Collapsible>
            <CollapsibleTrigger asChild>
              <Button size="sm" variant="link" className="h-auto px-0">
                {t("Receipts ({count})", { count: a.receipts.length })} · {delivered(a)} {a.unit}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="space-y-1 py-2 text-xs text-muted-foreground">
                {a.receipts.map(r => <li key={r.id} className="flex justify-between gap-2">
                  <time dateTime={r.receivedAt}>{date.format(new Date(r.receivedAt))}</time>
                  <span className="tabular-nums">{r.quantity} {a.unit}</span>
                </li>)}
              </ul>
            </CollapsibleContent>
          </Collapsible>}
          {a.valid && left > 0 && <QuantityForm allocation={a} name={name}
            limit={left} save={save} invalidate={invalidate} />}
        </li>;
      })}
    </ul>}
  </>;
}
