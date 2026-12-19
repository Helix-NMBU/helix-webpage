import { DealCard, type CardActions } from "./DealCard";
import { DealContactFields, changeCompany } from "./DealContactFields";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  IconBuilding,
  IconUser,
  IconCoin,
  IconTag,
  IconCalendar,
  IconGauge,
  IconSearch,
  IconCheck,
} from "@tabler/icons-react";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { DatePicker } from "@libs/components/ui/date-picker";
import { Badge } from "@libs/components/ui/badge";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { formatOre, formatOreNb, parseNokToOre } from "../Finance/money";
import {
  confidenceLabels,
  confidenceValues,
  dealConfidence,
  dealConfidences,
  type DealConfidence,
} from "./confidence";
import { withTierDeliverables } from "./sponsor-tier-terms";
import { confidencePillColor, sponsorPillColor } from "./deal-pill-styles";
import {
  editableDeal,
  sponsorLevelLabels,
  sponsorLevels,
  type Contribution,
  type Deal,
  type DealInput,
  type PipelineData,
} from "./types";

export type Field =
  | "Contact"
  | "Company"
  | "Assignee"
  | "Deal value"
  | "In-kind value"
  | "Sponsor level"
  | "Season"
  | "Confidence"
  | "Follow-up date";
type Member = { id: string; name: string };
export function InlineDealFields({
  card,
  deal,
  data,
  members,
  busy,
  onSave,
  onWonEdit,
  onInvalid,
}: {
  card?: CardActions;
  deal: Deal;
  data: PipelineData;
  members: Member[];
  busy: boolean;
  onSave: (input: DealInput) => Promise<boolean>;
  onWonEdit: () => void;
  onInvalid: (message: string) => void;
}) {
  const [field, setField] = useState<Field | null>(null);
  const [draft, setDraft] = useState<DealInput>(() => editableDeal(deal));
  const [confidenceInput, setConfidenceInput] = useState<DealConfidence | "">("");
  const [search, setSearch] = useState("");
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const begin = (next: Field) => {
    setSearch("");
    if (deal.stage === "won") {
      onWonEdit();
      return;
    }
    const value = editableDeal(deal);
    setDraft(value);
    setConfidenceInput(dealConfidence(value.probability) ?? "");
    setAmounts(
      Object.fromEntries(
        value.contributions.map((c, i) => [i, c.amountOre ? formatOre(BigInt(c.amountOre)) : ""]),
      ),
    );
    setField(next);
  };
  const patch = (index: number, value: Partial<Contribution>) =>
    setDraft((current) => ({
      ...current,
      contributions: current.contributions.map((c, i) => (i === index ? { ...c, ...value } : c)),
    }));
  const add = (kind: "cash" | "product") =>
    setDraft((current) => ({
      ...current,
      contributions: [
        ...current.contributions,
        { seasonId: current.seasonId ?? "", kind, description: "", amountOre: null, invoiceDate: null },
      ],
    }));
  async function save(nextDraft = draft, nextConfidence?: DealConfidence | "") {
    try {
      if (
        (field === "Contact" || field === "Company") &&
        nextDraft.contactEmail.trim() &&
        !/^[^\s@]+@[^\s@]+$/.test(nextDraft.contactEmail.trim())
      )
        throw new Error("Enter a valid contact email.");
      const contributions = nextDraft.contributions.map((c, i) => {
        const parsed = parseNokToOre(amounts[i] ?? "");
        if (parsed !== null && parsed <= 0n) throw new Error("Enter a positive amount.");
        if (!c.seasonId) throw new Error("Choose a season for each contribution.");
        if (c.kind === "cash" && parsed === null)
          throw new Error("Enter an amount for each cash contribution.");
        return { ...c, amountOre: parsed?.toString() ?? null };
      });
      const cash = contributions.filter((c) => c.kind === "cash");
      if (new Set(cash.map((c) => c.seasonId)).size !== cash.length)
        throw new Error("Use one cash contribution per season.");
      const probability =
        nextConfidence === undefined
          ? nextDraft.probability
          : nextConfidence === ""
            ? null
            : confidenceValues[nextConfidence];
      if (await onSave({ ...nextDraft, probability, contributions })) {
        setField(null);
        return true;
      }
      return false;
    } catch (error) {
      onInvalid(error instanceof Error ? error.message : "Check the deal details.");
      return false;
    }
  }
  const live = deal.contributions.filter((c) => !(c as { retiredAt?: string | null }).retiredAt);
  const cash = live.filter((c) => c.kind === "cash" && c.amountOre !== null),
    goods = live.filter((c) => c.kind !== "cash"),
    valued = goods.filter((c) => c.amountOre !== null);
  const money = (items: Contribution[]) =>
    `NOK ${formatOreNb(items.reduce((sum, c) => sum + BigInt(c.amountOre ?? "0"), 0n))}`;
  const codes = [
    ...new Set(
      live
        .map((c) => data.seasons.find((s) => s.id === c.seasonId)?.code ?? c.seasonCode)
        .filter((v): v is string => Boolean(v)),
    ),
  ];
  if (!codes.length && deal.seasonId) {
    const code = data.seasons.find((s) => s.id === deal.seasonId)?.code;
    if (code) codes.push(code);
  }
  const fieldLabel = (name: Field) =>
    name === "Deal value" && deal.opportunityKind === "grant" ? "Grant value" : name;
  const values: Record<Field, string> = {
    Contact: deal.contactName || deal.contactEmail || "Set contact",
    Company: deal.organizationName,
    Assignee: deal.ownerMemberId
      ? (members.find((m) => m.id === deal.ownerMemberId)?.name ?? "Member unavailable")
      : "Unassigned",
    "Deal value": cash.length
      ? money(cash)
      : deal.opportunityKind === "grant"
        ? "Set grant value"
        : "Set deal value",
    "In-kind value": valued.length
      ? `${money(valued)}${valued.length < goods.length ? " + unvalued items" : ""}`
      : goods.length
        ? "Not estimated"
        : "Set in-kind value",
    Confidence: dealConfidence(deal.probability)
      ? confidenceLabels[dealConfidence(deal.probability)!]
      : "Set confidence",
    "Follow-up date": deal.followUpOn ?? "Set follow-up date",
    "Sponsor level": deal.sponsorLevel
      ? (sponsorLevelLabels[deal.sponsorLevel] ?? deal.sponsorLevel)
      : "Set sponsor level",
    Season: codes.length ? codes.join(", ") : "Set season",
  };
  const select = (
    label: string,
    value: string,
    choices: { id: string; name: string }[],
    onChange: (value: string) => void,
  ) => (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="w-full">
        <SelectValue placeholder="Select">
          {label === "Sponsor level" && value !== "none" ? (
            <Badge variant="outline" className={sponsorPillColor(value)}>
              {choices.find((choice) => choice.id === value)?.name}
            </Badge>
          ) : (
            choices.find((choice) => choice.id === value)?.name
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {choices.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {label === "Sponsor level" && c.id !== "none" ? (
              <Badge variant="outline" className={sponsorPillColor(c.id)}>
                {c.name}
              </Badge>
            ) : (
              c.name
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const fields: Field[] = [
    "Company",
    "Assignee",
    "Confidence",
    "Deal value",
    "In-kind value",
    "Sponsor level",
    "Season",
    "Follow-up date",
  ];
  const icons: Record<Field, typeof IconUser> = {
    Contact: IconUser,
    Company: IconBuilding,
    Assignee: IconUser,
    "Deal value": IconCoin,
    "In-kind value": IconCoin,
    "Sponsor level": IconTag,
    Season: IconCalendar,
    Confidence: IconGauge,
    "Follow-up date": IconCalendar,
  };
  const simpleSeason = draft.contributions.length === 0 || nameIsSingleSeason(draft.contributions);
  const amountIndexes = (kind: "cash" | "product") =>
    draft.contributions
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => (kind === "cash" ? c.kind === "cash" : c.kind !== "cash"));
  const quickChoice = (
    items: { id: string; name: string }[],
    selected: string,
    onChoose: (id: string) => void,
    placeholder: string,
  ) => (
    <div className="-m-4">
      <div className="flex items-center gap-2 border-b px-3">
        <IconSearch size={16} className="text-muted-foreground" aria-hidden="true" />
        <Input
          autoFocus
          aria-label={placeholder}
          placeholder={placeholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
        />
      </div>
      <div className="max-h-56 overflow-y-auto p-1">
        {items
          .filter((item) => item.name.toLowerCase().includes(search.toLowerCase()))
          .map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChoose(item.id)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
            >
              {placeholder === "Find someone..." && item.id !== "none" && (
                <span
                  className="flex size-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[10px] text-white"
                  aria-hidden="true"
                >
                  {item.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">
                <span
                  className={
                    placeholder !== "Find someone..." && item.id
                      ? `rounded px-1 ${item.id === "25" || item.name === "S24" ? "bg-orange-500/20 text-orange-300" : item.name === "S25" ? "bg-violet-500/20 text-violet-300" : item.name === "S26" ? "bg-cyan-500/20 text-cyan-300" : item.id === "100" ? "bg-emerald-500/20 text-emerald-300" : "bg-lime-500/20 text-lime-300"}`
                      : ""
                  }
                >
                  {item.name}
                </span>
              </span>
              {selected === item.id && (
                <IconCheck size={16} className="text-blue-400" aria-label="Selected" />
              )}
            </button>
          ))}
      </div>
    </div>
  );
  const edit = (name: Field, children?: ReactNode) => {
    if (name === "Follow-up date")
      return (
        <DatePicker
          label={`Edit Follow-up date for ${deal.title}`}
          value={deal.followUpOn ?? null}
          className={card ? "text-xs px-0" : undefined}
          placeholder={card ? "—" : "Set follow-up date"}
          disabled={busy || deal.stage === "won"}
          onOpen={() => begin(name)}
          onChange={(date) => save({ ...draft, followUpOn: date })}
        />
      );
    return (
      <Popover open={field === name} onOpenChange={(open) => (open ? begin(name) : setField(null))}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Edit ${fieldLabel(name)} for ${deal.title}`}
            title={values[name]}
            className={
              children
                ? "inline-flex min-h-6 min-w-0 max-w-full items-center rounded-md text-left hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring"
                : `rounded text-left break-words hover:underline focus-visible:outline focus-visible:outline-2 ${values[name].startsWith("Set ") || values[name] === "Unassigned" || values[name] === "Not estimated" ? "text-muted-foreground" : (name === "Sponsor level" && deal.sponsorLevel) || (name === "Confidence" && deal.probability != null) ? "" : "text-foreground"} ${name === "Sponsor level" && deal.sponsorLevel ? `rounded-full border px-2 py-0.5 text-xs ${sponsorPillColor(deal.sponsorLevel)}` : name === "Confidence" && deal.probability != null ? `rounded-full border px-2 py-0.5 text-xs ${confidencePillColor(deal.probability)}` : ""} ${name === "Season" && codes.length ? "bg-muted px-1.5 py-0.5 text-foreground" : ""}`
            }
            disabled={busy}
          >
            {children ??
              (name === "Assignee" && deal.ownerMemberId ? (
                <AssigneeAvatars
                  assigneeIds={[deal.ownerMemberId]}
                  members={members}
                  showNames
                  showNamesAtAllSizes
                />
              ) : (
                values[name]
              ))}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 space-y-3" onClick={(event) => event.stopPropagation()}>
          <h3 className="sr-only">{fieldLabel(name)}</h3>
          {name === "Assignee" &&
            quickChoice(
              [{ id: "none", name: "Unassigned" }, ...members],
              draft.ownerMemberId ?? "none",
              (id) => void save({ ...draft, ownerMemberId: id === "none" ? null : id }),
              "Find someone...",
            )}
          {name === "Confidence" && (
            <Select
              value={confidenceInput || "unset"}
              onValueChange={(value) => void save(draft, value === "unset" ? "" : (value as DealConfidence))}
            >
              <SelectTrigger aria-label="Confidence" className="w-full">
                <SelectValue placeholder="Set confidence">
                  {confidenceInput ? (
                    <Badge
                      variant="outline"
                      className={confidencePillColor(confidenceValues[confidenceInput])}
                    >
                      {confidenceLabels[confidenceInput]}
                    </Badge>
                  ) : (
                    "Not set"
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {dealConfidences.map((value) => (
                  <SelectItem key={value} value={value}>
                    <Badge variant="outline" className={confidencePillColor(confidenceValues[value])}>
                      {confidenceLabels[value]}
                    </Badge>
                  </SelectItem>
                ))}
                <SelectItem value="unset">Not set</SelectItem>
              </SelectContent>
            </Select>
          )}
          {name === "Season" &&
            simpleSeason &&
            quickChoice(
              data.seasons.map((s) => ({ id: s.id, name: s.code })),
              draft.contributions[0]?.seasonId ?? draft.seasonId ?? "",
              (id) =>
                void save({
                  ...draft,
                  seasonId: id,
                  contributions: draft.contributions.map((c) => ({ ...c, seasonId: id })),
                }),
              "Search...",
            )}

          {(name === "Deal value" || name === "In-kind value") &&
            amountIndexes(name === "Deal value" ? "cash" : "product").length === 1 && (
              <label className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">NOK</span>
                <Input
                  autoFocus
                  aria-label={`${fieldLabel(name)} in NOK`}
                  inputMode="decimal"
                  value={amounts[amountIndexes(name === "Deal value" ? "cash" : "product")[0].i] ?? ""}
                  onChange={(event) =>
                    setAmounts((a) => ({
                      ...a,
                      [amountIndexes(name === "Deal value" ? "cash" : "product")[0].i]: event.target.value,
                    }))
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void save();
                    }
                  }}
                />
              </label>
            )}

          {name === "Company" &&
            select(
              "Company",
              draft.organizationId,
              data.organizations.map((o) => ({ id: o.id, name: o.name })),
              (id) => setDraft((d) => changeCompany(d, id)),
            )}

          {(name === "Contact" || (name === "Company" && draft.organizationId !== deal.organizationId)) && (
            <DealContactFields
              data={data}
              value={draft}
              onChange={(contact) => setDraft((d) => ({ ...d, ...contact }))}
            />
          )}
          {name === "Sponsor level" &&
            select(
              "Sponsor level",
              draft.sponsorLevel ?? "none",
              [
                { id: "none", name: "Not set" },
                ...sponsorLevels.map((id) => ({ id, name: sponsorLevelLabels[id] })),
              ],
              (id) =>
                void save(withTierDeliverables({ ...draft, sponsorLevel: id === "none" ? null : id }, data)),
            )}
          {(((name === "Deal value" || name === "In-kind value") &&
            amountIndexes(name === "Deal value" ? "cash" : "product").length !== 1) ||
            (name === "Season" && !simpleSeason)) && (
            <div className="max-h-72 space-y-3 overflow-y-auto">
              {draft.contributions.map((c, i) => {
                if (
                  (name === "Deal value" && c.kind !== "cash") ||
                  (name === "In-kind value" && c.kind === "cash")
                )
                  return null;
                return (
                  <div key={c.id ?? i} className="space-y-2 rounded-md border p-2">
                    <p className="text-xs text-muted-foreground">
                      {c.kind === "cash" ? "Cash" : c.kind === "product" ? "Product" : "Service"}
                    </p>
                    <label className="block space-y-1 text-xs">
                      Season
                      {select(
                        `Season for contribution ${i + 1}`,
                        c.seasonId,
                        data.seasons.map((s) => ({ id: s.id, name: s.code })),
                        (id) => patch(i, { seasonId: id }),
                      )}
                    </label>
                    {
                      <label className="block space-y-1 text-xs">
                        {c.kind === "cash" ? "Amount (NOK)" : "Estimated value (NOK)"}
                        <Input
                          aria-label={`Amount for contribution ${i + 1}`}
                          inputMode="decimal"
                          value={amounts[i] ?? ""}
                          onChange={(event) => setAmounts((a) => ({ ...a, [i]: event.target.value }))}
                        />
                      </label>
                    }
                    {c.kind !== "cash" && (
                      <>
                        <label className="block space-y-1 text-xs">
                          Type
                          {select(
                            `Type for contribution ${i + 1}`,
                            c.kind,
                            [
                              { id: "product", name: "Product" },
                              { id: "service", name: "Service" },
                            ],
                            (id) => patch(i, { kind: id as "product" | "service" }),
                          )}
                        </label>
                        <label className="block space-y-1 text-xs">
                          Description
                          <Input
                            aria-label={`Description for contribution ${i + 1}`}
                            value={c.description}
                            onChange={(event) => patch(i, { description: event.target.value })}
                          />
                        </label>
                      </>
                    )}
                    {c.kind === "cash" && deal.opportunityKind !== "grant" && (
                      <label className="block space-y-1 text-xs">
                        Invoice date
                        <DatePicker
                          label={`Invoice date for contribution ${i + 1}`}
                          value={c.invoiceDate}
                          onChange={(date) => patch(i, { invoiceDate: date })}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
              {name !== "Season" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => add(name === "Deal value" ? "cash" : "product")}
                >
                  Add contribution
                </Button>
              )}
              {name === "Season" && !draft.contributions.length && (
                <>
                  <p className="text-muted-foreground">Add a contribution to set its season.</p>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => add("cash")}>
                      Add cash
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => add("product")}>
                      Add product
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
          {!(
            name === "Assignee" ||
            name === "Confidence" ||
            name === "Sponsor level" ||
            (name === "Season" && simpleSeason)
          ) && (
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setField(null)}>
                Cancel
              </Button>
              <Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
                Save
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    );
  };
  if (card)
    return (
      <DealCard
        {...card}
        deal={deal}
        companyDomain={data.organizations.find((company) => company.id === deal.organizationId)?.domain}
        members={members}
        busy={busy}
        edit={edit}
        values={values}
        codes={codes}
      />
    );
  return (
    <dl className="mt-4 space-y-3 text-sm">
      {fields
        .filter(
          (name) =>
            deal.opportunityKind !== "grant" || (name !== "Sponsor level" && name !== "In-kind value"),
        )
        .map((name) => {
          const Icon = icons[name];
          return (
            <div key={name} className="flex min-h-5 items-center gap-3">
              <dt className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
                <Icon aria-hidden="true" size={16} stroke={1.5} />
                <span className="sr-only">{fieldLabel(name)}</span>
              </dt>
              <dd className="min-w-0 flex-1">{edit(name)}</dd>
            </div>
          );
        })}
      {codes.length > 1 && <div className="text-muted-foreground">Values total across seasons</div>}
    </dl>
  );
}

function nameIsSingleSeason(contributions: Contribution[]) {
  return contributions.length > 0 && new Set(contributions.map((c) => c.seasonId)).size === 1;
}
