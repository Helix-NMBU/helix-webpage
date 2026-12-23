import { dealLabel } from "./deal-presentation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { formatOre, parseNokToOre } from "../Finance/money";
import { editableDeal, type Contribution, type Deal, type DealInput, type Season } from "./types";

export function InlineContributions({
  deal,
  seasons,
  cash,
  label,
  busy,
  onSave,
  onInvalid,
  onWonEdit,
  children,
}: {
  deal: Deal;
  seasons: Season[];
  cash: boolean;
  label: string;
  busy: boolean;
  onSave: (input: DealInput) => Promise<boolean>;
  onInvalid: (message: string) => void;
  onWonEdit: () => void;
  children: ReactNode;
}) {
  const [source, setSource] = useState<DealInput | null>(null);
  const [rows, setRows] = useState<(Contribution & { amount: string })[]>([]);
  const trigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const matches = (c: Contribution) => (c.kind === "cash") === cash;
  const newRow = (seasonId?: string | null): Contribution & { amount: string } => ({
    seasonId: seasonId ?? seasons.find((s) => s.status === "active")?.id ?? "",
    kind: cash ? "cash" : "product",
    amount: "",
    amountOre: null,
    invoiceDate: null,
    description: "",
  });

  useEffect(() => {
    if (!source && !busy && returnFocus.current) {
      trigger.current?.focus();
      returnFocus.current = false;
    }
  }, [source, busy]);

  function close() {
    returnFocus.current = true;
    setSource(null);
  }

  function begin() {
    if (deal.stage === "won") return onWonEdit();
    const input = editableDeal(deal);
    const items = input.contributions.map((c) => ({
      ...c,
      amount: c.amountOre ? formatOre(BigInt(c.amountOre)) : "",
    }));
    if (!items.some(matches)) items.push(newRow(input.seasonId));
    setRows(items);
    setSource(input);
  }

  function patch(index: number, changes: Partial<(typeof rows)[number]>) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...changes } : row)));
  }

  async function save() {
    if (!source || busy) return;
    try {
      const contributions = rows.map(({ amount, ...item }) => {
        if (!matches(item)) return item;
        if (!item.seasonId) throw new Error("Choose a season for each contribution.");
        const ore = parseNokToOre(amount);
        if (ore === null && cash) throw new Error("Enter an amount for each cash contribution.");
        if (ore !== null && ore <= 0n) throw new Error("Enter a positive amount.");
        return { ...item, amountOre: ore?.toString() ?? null };
      });
      const cashRows = contributions.filter((c) => c.kind === "cash");
      if (new Set(cashRows.map((c) => c.seasonId)).size !== cashRows.length)
        throw new Error("Use one cash contribution per season.");
      if (await onSave({ ...source, contributions })) close();
    } catch (error) {
      onInvalid(error instanceof Error ? error.message : "Check the contribution.");
    }
  }

  if (!source)
    return (
      <button
        ref={trigger}
        type="button"
        aria-label={`Manage ${label} for ${dealLabel(deal)}`}
        disabled={busy}
        className="min-h-6 min-w-0 max-w-full rounded-md text-left break-words hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        onClick={begin}
      >
        {children}
      </button>
    );
  return (
    <form
      data-inline-deal-editor=""
      className="w-full min-w-0 space-y-2 py-2 text-xs"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented && !busy) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      {rows.map((row, i) =>
        !matches(row) ? null : (
          <fieldset key={row.id ?? i} disabled={busy} className="grid min-w-0 gap-2 rounded-lg border p-2">
            <label className="flex items-center gap-2">
              NOK
              <Input
                autoFocus={rows.findIndex(matches) === i}
                aria-label={`Amount for contribution ${i + 1}`}
                inputMode="decimal"
                className="h-8"
                value={row.amount}
                onChange={(e) => patch(i, { amount: e.target.value })}
              />
            </label>
            <Select value={row.seasonId} onValueChange={(seasonId) => patch(i, { seasonId })}>
              <SelectTrigger size="sm" className="w-full" aria-label={`Season for contribution ${i + 1}`}>
                <SelectValue placeholder="Season" />
              </SelectTrigger>
              <SelectContent>
                {seasons.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!cash && (
              <>
                <Select
                  value={row.kind}
                  onValueChange={(kind) => patch(i, { kind: kind as Contribution["kind"] })}
                >
                  <SelectTrigger size="sm" className="w-full" aria-label={`Type for contribution ${i + 1}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="product">Product</SelectItem>
                    <SelectItem value="service">Service</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  aria-label={`Description for contribution ${i + 1}`}
                  placeholder="Description"
                  value={row.description}
                  onChange={(e) => patch(i, { description: e.target.value })}
                />
              </>
            )}
          </fieldset>
        ),
      )}
      <div className="flex flex-wrap justify-end gap-1">
        <Button
          disabled={busy}
          size="sm"
          variant="ghost"
          type="button"
          className="mr-auto px-2"
          onClick={() => setRows([...rows, newRow(source.seasonId)])}
        >
          Add contribution
        </Button>
        <Button disabled={busy} size="sm" variant="ghost" type="button" onClick={close}>
          Cancel
        </Button>
        <Button disabled={busy} size="sm" type="submit">
          Save
        </Button>
      </div>
    </form>
  );
}
