import { dealLabel } from "./deal-presentation";
import { DealCard, type CardActions } from "./DealCard";
import { Link } from "react-router-dom";
import { recordUrl } from "./directory-model";
import { DealAssignee, type PipelineMember } from "./DealAssignee";
import { DealAmount, amountSeason } from "./DealAmount";
import { InlineContributions } from "./InlineContributions";
import { DealContactFields, emptyContact } from "./DealContactFields";
import type { ReactNode } from "react";
import { useState } from "react";
import { IconBuilding, IconUser, IconCoin, IconTag, IconCalendar, IconGauge } from "@tabler/icons-react";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
import { DatePicker } from "@libs/components/ui/date-picker";
import { Badge } from "@libs/components/ui/badge";
import { Button } from "@libs/components/ui/button";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { formatNok } from "../Finance/money";
import {
  confidenceLabels,
  confidenceValues,
  unsetConfidenceLabel,
  dealConfidence,
  dealConfidences,
  type DealConfidence,
} from "./confidence";
import { withTierDeliverables } from "./sponsor-tier-terms";
import { confidencePillColor, dealConfidencePillColor, sponsorPillColor, undefinedPillColor } from "./deal-pill-styles";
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
  members: PipelineMember[];
  busy: boolean;
  onSave: (input: DealInput) => Promise<boolean>;
  onWonEdit: () => void;
  onInvalid: (message: string) => void;
}) {
  const [field, setField] = useState<Field | null>(null);
  const [draft, setDraft] = useState<DealInput>(() => editableDeal(deal));
  const [confidenceInput, setConfidenceInput] = useState<DealConfidence | "">("");
  const begin = (next: Field) => {
    if (deal.stage === "won") {
      onWonEdit();
      return;
    }
    const value = editableDeal(deal);
    setDraft(value);
    setConfidenceInput(dealConfidence(value.probability) ?? "");
    setField(next);
  };
  async function save(nextDraft = draft, nextConfidence?: DealConfidence | "") {
    try {
      const probability =
        nextConfidence === undefined
          ? nextDraft.probability
          : nextConfidence === ""
            ? null
            : confidenceValues[nextConfidence];
      if (await onSave({ ...nextDraft, probability })) {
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
    formatNok(items.reduce((sum, c) => sum + BigInt(c.amountOre ?? "0"), 0n));
  const codes = [
    ...new Set(
      live
        .map((c) => data.seasons.find((s) => s.id === c.seasonId)?.code ?? c.seasonCode)
        .filter((v): v is string => Boolean(v)),
    ),
  ];
  const company = data.organizations.find((o) => o.id === deal.organizationId);
  const season = data.seasons.find((s) => s.id === amountSeason(deal, data.seasons));
  const fieldLabel = (name: Field) =>
    name === "Deal value" && deal.opportunityKind === "grant" ? "Grant value" : name;
  const values: Record<Field, string> = {
    Contact: deal.contactName || deal.contactEmail || "Set contact",
    Company: company?.name ?? deal.organizationName,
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
      : deal.stage === "lost" ? "Not set" : unsetConfidenceLabel,
    "Follow-up date": deal.followUpOn ?? "Set follow-up date",
    "Sponsor level": deal.sponsorLevel
      ? (sponsorLevelLabels[deal.sponsorLevel] ?? deal.sponsorLevel)
      : "Set sponsor level",
    Season: season?.code ?? "Set season",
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
    "Contact",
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
  const edit = (name: Field, children?: ReactNode) => {
    if (name === "Deal value" || name === "In-kind value") {
      if (deal.stage === "won")
        return (
          <button
            type="button"
            className="min-h-6 text-left"
            disabled={busy}
            aria-label={`Review ${fieldLabel(name)} for ${dealLabel(deal)}`}
            onClick={onWonEdit}
          >
            {children ?? values[name]}
          </button>
        );
      return (
        <DealAmount
          deal={deal}
          seasons={data.seasons}
          cash={name === "Deal value"}
          label={fieldLabel(name)}
          busy={busy}
          onSave={onSave}
          onInvalid={onInvalid}
        />
      );
    }
    if (name === "Assignee" && deal.stage !== "won")
      return (
        <DealAssignee
          members={members}
          value={deal.ownerMemberId ?? ""}
          label={`Edit Assignee for ${dealLabel(deal)}`}
          disabled={busy}
          onChange={(id) => void onSave({ ...editableDeal(deal), ownerMemberId: id || null })}
          className="min-h-6 w-auto max-w-full border-0 bg-transparent p-0 shadow-none dark:bg-transparent [&>svg]:hidden"
        >
          {children ??
            (deal.ownerMemberId ? (
              <AssigneeAvatars
                assigneeIds={[deal.ownerMemberId]}
                members={members}
                showNames
                showNamesAtAllSizes
              />
            ) : (
              "Unassigned"
            ))}
        </DealAssignee>
      );
    if (name === "Season" && deal.stage !== "won")
      return (
        <SearchableSelect
          label={`Edit Season for ${dealLabel(deal)}`}
          value={season?.id ?? ""}
          options={[
            ...(!live.length ? [{ value: "", label: "Set season" }] : []),
            ...data.seasons.map((s) => ({ value: s.id, label: s.code })),
          ]}
          onChange={(id) => {
            const input = editableDeal(deal);
            // A single-season draft follows its card. Switching a multi-year
            // agreement selects the amount to edit without reallocating funds.
            if (id && new Set(live.map((c) => c.seasonId)).size === 1)
              input.contributions = input.contributions.map((c) => ({ ...c, seasonId: id }));
            void onSave({ ...input, seasonId: id || null });
          }}
          placeholder="Set season"
          searchPlaceholder="Search seasons…"
          disabled={busy}
          className="min-h-6 w-auto border-0 bg-muted px-1.5 py-0 text-xs shadow-none [&>svg]:hidden"
        />
      );
    if (name === "Follow-up date")
      return (
        <DatePicker
          label={`Edit Follow-up date for ${dealLabel(deal)}`}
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
            aria-label={`Edit ${fieldLabel(name)} for ${dealLabel(deal)}`}
            title={values[name]}
            className={
              children
                ? "inline-flex min-h-6 min-w-0 max-w-full items-center rounded-md text-left hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring"
                : `rounded text-left break-words hover:underline focus-visible:outline focus-visible:outline-2 ${values[name].startsWith("Set ") || values[name] === "Unassigned" || values[name] === "Not estimated" ? "text-muted-foreground" : (name === "Sponsor level" && deal.sponsorLevel) || name === "Confidence" ? "" : "text-foreground"} ${name === "Sponsor level" && deal.sponsorLevel ? `rounded-full border px-2 py-0.5 text-xs ${sponsorPillColor(deal.sponsorLevel)}` : name === "Confidence" ? `rounded-full border px-2 py-0.5 text-xs ${dealConfidencePillColor(deal)}` : ""} ${name === "Season" && season ? "bg-muted px-1.5 py-0.5 text-foreground" : ""}`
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
                    <Badge variant="outline" className={undefinedPillColor}>{unsetConfidenceLabel}</Badge>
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
                <SelectItem value="unset">
                  <Badge variant="outline" className={undefinedPillColor}>{unsetConfidenceLabel}</Badge>
                </SelectItem>
              </SelectContent>
            </Select>
          )}
          {name === "Company" && (
            <SearchableSelect
              label="Company"
              value={draft.organizationId}
              options={data.organizations.map((o) => ({ value: o.id, label: o.name }))}
              placeholder="Choose a company"
              searchPlaceholder="Search companies…"
              onChange={(id) => {
                if (id !== draft.organizationId)
                  setDraft({
                    ...draft,
                    organizationId: id,
                    ...emptyContact,
                    title:
                      draft.opportunityKind === "grant"
                        ? draft.title
                        : (data.organizations.find((o) => o.id === id)?.name ?? draft.title),
                  });
              }}
            />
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
          {(name === "Contact" || name === "Company") && (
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
        companyDomain={company?.domain}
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
              <dd className="flex min-w-0 flex-1 items-center justify-between gap-2">
                {edit(name)}
                {(name === "Company" || (name === "Contact" && deal.contactId)) && (
                  <Link
                    className="shrink-0 text-xs underline underline-offset-4"
                    to={
                      name === "Company"
                        ? recordUrl("company", deal.organizationId)
                        : recordUrl("contact", deal.contactId!)
                    }
                  >
                    View {name.toLowerCase()}
                  </Link>
                )}
              </dd>
            </div>
          );
        })}
      {codes.length > 1 && deal.stage !== "won" && (
        <div className="text-xs text-muted-foreground">
          Values shown for {season?.code}. Agreement total includes all seasons.
        </div>
      )}
      {deal.stage !== "won" && (
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {["Deal value", ...(deal.opportunityKind === "grant" ? [] : ["In-kind value"])].map((name) => (
            <InlineContributions
              key={name}
              deal={deal}
              seasons={data.seasons}
              cash={name === "Deal value"}
              label={name === "Deal value" ? "cash contributions" : "products and services"}
              busy={busy}
              onSave={onSave}
              onInvalid={onInvalid}
              onWonEdit={onWonEdit}
            >
              {name === "Deal value" ? "Manage cash contributions" : "Manage products and services"}
            </InlineContributions>
          ))}
        </div>
      )}
    </dl>
  );
}
