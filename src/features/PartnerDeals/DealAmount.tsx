import { useRef, useState } from "react";
import { Input } from "@libs/components/ui/input";
import { formatOreNb, parseNokToOre } from "../Finance/money";
import { dealLabel, pipelineSeasonId } from "./deal-presentation";
import { editableDeal, type Deal, type DealInput, type Season } from "./types";

type Props = {
  deal: Deal;
  seasons: Season[];
  cash: boolean;
  label: string;
  busy: boolean;
  onSave: (input: DealInput) => Promise<boolean>;
  onInvalid: (message: string) => void;
};

export function amountSeason(deal: Deal, seasons: Season[]) {
  return pipelineSeasonId(deal) || seasons.find((s) => s.status === "active")?.id;
}

export function DealAmount({ deal, seasons, cash, label, busy, onSave, onInvalid }: Props) {
  const seasonId = amountSeason(deal, seasons);
  const indices = deal.contributions.flatMap((c, index) =>
    !c.retiredAt && (c.kind === "cash") === cash && c.seasonId === seasonId ? [index] : [],
  );
  return (
    <div className="min-w-0 flex-1">
      {(indices.length ? indices : [-1]).map((index, i) => {
        const item = deal.contributions[index];
        const name = indices.length > 1 ? label + " " + (i + 1) : label;
        return (
          <AmountInput
            key={item?.id ?? index}
            {...{ deal, seasonId, cash, busy, index, onSave, onInvalid }}
            label={`Edit ${name} for ${dealLabel(deal)}`}
          />
        );
      })}
    </div>
  );
}

function AmountInput({
  deal,
  seasonId,
  index,
  cash,
  label,
  busy,
  onSave,
  onInvalid,
}: Omit<Props, "seasons"> & { seasonId?: string; index: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const source = useRef({ deal, seasonId, index });
  const pending = useRef(false);
  const ore = deal.contributions[index]?.amountOre;
  const formatted = ore ? formatOreNb(BigInt(ore)) : "";
  async function commit() {
    if (draft === null || busy || pending.current) return;
    pending.current = true;
    try {
      const { deal: original, seasonId, index } = source.current;
      const input = editableDeal(original);
      const item = input.contributions[index];
      const amount = parseNokToOre(draft);
      if (amount !== null && amount <= 0n) throw new Error("Enter a positive amount.");
      const amountOre = amount?.toString() ?? null;
      if (amountOre === (item?.amountOre ?? null)) {
        setDraft(null);
        return;
      }
      if (!seasonId) throw new Error("Set the deal season before entering an amount.");
      if (!amountOre && cash) throw new Error("Enter a positive cash amount.");
      input.seasonId ||= seasonId;
      if (item) input.contributions[index] = { ...item, amountOre };
      else
        input.contributions.push({
          kind: cash ? "cash" : "product",
          seasonId,
          description: "",
          amountOre,
          invoiceDate: null,
        });
      if (await onSave(input)) setDraft(null);
    } catch (error) {
      onInvalid(error instanceof Error ? error.message : "Check the amount.");
    } finally {
      pending.current = false;
    }
  }
  return (
    <label className="flex h-6 min-w-0 items-center gap-1 tabular-nums">
      {formatted && <span>NOK</span>}
      <Input
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        data-inline-deal-editor={draft !== null ? "" : undefined}
        className="h-6 min-w-0 flex-1 rounded-sm border-0 bg-transparent p-0 text-[length:inherit] tabular-nums shadow-none transition-none hover:bg-muted/50 focus-visible:ring-1 md:text-[length:inherit] dark:bg-transparent"
        value={draft ?? formatted}
        placeholder={index >= 0 && !cash ? "Not estimated" : "—"}
        readOnly={busy}
        onFocus={(event) => {
          if (draft === null) source.current = { deal, seasonId, index };
          event.currentTarget.select();
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setDraft(null);
            source.current = { deal, seasonId, index };
          } else if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}
