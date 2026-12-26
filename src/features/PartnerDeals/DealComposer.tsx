import { DealContactFields, emptyContact } from "./DealContactFields";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type Ref,
} from "react";
import { Badge } from "@libs/components/ui/badge";
import { Button } from "@libs/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@libs/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@libs/components/ui/popover";
import { DealAssignee, type PipelineMember } from "./DealAssignee";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@libs/components/ui/select";
import { Switch } from "@libs/components/ui/switch";
import { Textarea } from "@libs/components/ui/textarea";
import { parseNokToOre } from "../Finance/money";
import {
  confidenceLabels,
  confidenceValues,
  dealConfidences,
  type DealConfidence,
} from "./confidence";
import { withTierDeliverables } from "./sponsor-tier-terms";
import {
  sponsorLevelLabels,
  sponsorLevels,
  stageLabels,
  stages,
  type DealInput,
  type DealStage,
  type OpportunityKind,
  type PipelineData,
} from "./types";

import {
  confidencePillColor,
  dealPropertyPill,
  sponsorPillColor,
} from "./deal-pill-styles";

const chipClass = `${dealPropertyPill} bg-muted/40`;

function PropertyChoice({
  label,
  value,
  options,
  onChange,
  color,
}: {
  label: string;
  color?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        size="sm"
        aria-label={label}
        className={`${chipClass} ${color ?? ""}`}
      >
        <SelectValue>
          {options.find((option) => option.value === value)?.label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {label === "Sponsor level" && option.value !== "__none__" ? (
              <Badge
                variant="outline"
                className={sponsorPillColor(option.value)}
              >
                {option.label}
              </Badge>
            ) : label === "Confidence" && option.value !== "__none__" ? (
              <Badge
                variant="outline"
                className={confidencePillColor(
                  confidenceValues[option.value as DealConfidence],
                )}
              >
                {option.label}
              </Badge>
            ) : (
              option.label
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type Props = {
  kind: OpportunityKind;
  defaultStage: DealStage;
  defaultSeasonId?: string;
  defaults?: Pick<DealInput, "organizationId" | "contactId" | "contactName" | "contactEmail">;
  data: PipelineData;
  members: PipelineMember[];
  busy: boolean;
  submitRef?: Ref<HTMLButtonElement>;
  onClose: () => void;
  onReturnFocus: () => void;
  onSave: (
    input: DealInput,
    stage: DealStage,
    createMore: boolean,
    companyName: string,
  ) => Promise<boolean>;
  onCreatePartner: (name: string) => Promise<string | null>;
  onInvalid: (message: string) => void;
};

export function DealComposer({
  kind,
  defaultStage,
  defaultSeasonId,
  defaults,
  data,
  members,
  busy,
  submitRef,
  onClose,
  onReturnFocus,
  onSave,
  onCreatePartner,
  onInvalid,
}: Props) {
  const id = useId();
  const companyTrigger = useRef<HTMLButtonElement>(null);
  const titleInput = useRef<HTMLTextAreaElement>(null);
  const pendingFocus = useRef(false);
  const saving = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [stage, setStage] = useState(defaultStage);
  const [companyId, setCompanyId] = useState(defaults?.organizationId ?? "");
  const [contact, setContact] = useState<typeof emptyContact>({
    contactId: defaults?.contactId ?? null,
    contactName: defaults?.contactName ?? "",
    contactEmail: defaults?.contactEmail ?? "",
  });
  const [newCompany, setNewCompany] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [companyOpen, setCompanyOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [seasonId, setSeasonId] = useState(
    defaultSeasonId ?? data.seasons.find((season) => season.status === "active")?.id ?? "",
  );
  const [amount, setAmount] = useState("");
  const [confidence, setConfidence] = useState<DealConfidence | "">("");
  const [sponsorLevel, setSponsorLevel] = useState("");
  const [createMore, setCreateMore] = useState(false);
  const disabled = busy || submitting;
  const grant = kind === "grant";
  const kindLabel = grant ? "grant" : "deal";
  const company =
    newCompany ||
    data.organizations.find((organization) => organization.id === companyId)
      ?.name ||
    companyName;
  const searchName = search.trim();
  const canCreateCompany =
    searchName.length > 0 &&
    !data.organizations.some(
      (organization) =>
        organization.name.trim().toLowerCase() === searchName.toLowerCase(),
    );
  const labelForStage = (value: DealStage) =>
    grant && value === "won" ? "Approved" : stageLabels[value];
  const amountLabel = grant ? "Grant value" : "Deal value";

  useEffect(() => {
    if (pendingFocus.current && !disabled) {
      pendingFocus.current = false;
      (titleInput.current ?? companyTrigger.current)?.focus();
    }
  }, [disabled]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving.current || disabled) return;
    try {
      if (grant && !title.trim()) throw new Error(`Enter a ${kindLabel} name.`);
      if (!companyId && !newCompany)
        throw new Error("Choose or add a company.");
      if (contact.contactEmail.trim() && !/^[^\s@]+@[^\s@]+$/.test(contact.contactEmail.trim()))
        throw new Error("Enter a valid contact email.");
      const parsed = parseNokToOre(amount);
      if (amount.trim() && (parsed === null || parsed <= 0n))
        throw new Error("Enter a positive value, or leave it empty.");
      if (parsed !== null && !seasonId)
        throw new Error("Choose a season for the contribution.");
      saving.current = true;
      setSubmitting(true);
      let organizationId = companyId;
      if (newCompany) {
        const created = await onCreatePartner(newCompany);
        if (!created) return;
        organizationId = created;
        setCompanyId(created);
        setCompanyName(newCompany);
        setNewCompany("");
      }
      const keepOpen = createMore && stage !== "won";
      const saved = await onSave(
        withTierDeliverables(
          {
            opportunityKind: kind,
            organizationId,
            title: grant ? title.trim() : company,
            stage: stage === "won" ? "proposal" : stage,
            seasonId: seasonId || null,
            ownerMemberId: ownerId || null,
            sponsorLevel: grant ? null : sponsorLevel || null,
            probability: confidence ? confidenceValues[confidence] : null,
            contactId: contact.contactId,
            contactName: contact.contactName.trim(),
            contactEmail: contact.contactEmail.trim(),
            startsOn: null,
            endsOn: null,
            agreementLink: "",
            negotiationNotes: grant ? "" : notes.trim(),
            contributions:
              parsed === null
                ? []
                : [
                    {
                      seasonId,
                      kind: "cash",
                      description: "",
                      amountOre: parsed.toString(),
                      invoiceDate: null,
                    },
                  ],
            deliverables: [],
            partnerNotes: "",
          },
          data,
        ),
        stage,
        keepOpen,
        company || "",
      );
      if (saved && keepOpen) {
        pendingFocus.current = true;
        setTitle("");
        setNotes("");
        setAmount("");
      }
    } catch (error) {
      onInvalid(
        error instanceof Error
          ? error.message
          : "Check the opportunity details.",
      );
    } finally {
      saving.current = false;
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !disabled) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90svh] gap-0 overflow-y-auto rounded-2xl bg-card p-0 sm:max-w-3xl"
        showCloseButton={!disabled}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (titleInput.current ?? companyTrigger.current)?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onReturnFocus();
        }}
      >
        <DialogHeader className="px-6 pb-2 pt-5 pr-16">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-medium tracking-wide text-muted-foreground">
              HELIX
            </span>
            <span aria-hidden="true" className="text-muted-foreground">
              /
            </span>
            <DialogTitle className="text-sm font-normal">
              New {kindLabel}
            </DialogTitle>
          </div>
          <DialogDescription className="sr-only">
            Add a {kindLabel} to {labelForStage(stage)}. Choose a company. Other properties are optional.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void submit(event)} noValidate>
          <fieldset disabled={disabled}>
            <div className="space-y-2 px-6 pb-2 pt-4">
              {grant && <><Label htmlFor="new-opportunity-title" className="sr-only">
                Grant name
              </Label>
              <Textarea
                ref={titleInput}
                id="new-opportunity-title"
                required
                maxLength={200}
                rows={1}
                placeholder="Grant name"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                className="min-h-9 resize-none border-0 bg-transparent p-0 text-xl font-medium shadow-none focus-visible:ring-0 md:text-xl dark:bg-transparent"
              /></>}
              {!grant && <><Label htmlFor="new-opportunity-notes" className="sr-only">
                Negotiation notes
              </Label>
              <Textarea
                id="new-opportunity-notes"
                rows={3}
                maxLength={2000}
                placeholder="Add notes…"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="min-h-24 resize-y border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
              /></>}
            </div>
            <div className="flex flex-wrap items-center gap-2 px-6 py-3">
              <PropertyChoice
                label="Stage"
                value={stage}
                options={stages.map((value) => ({
                  value,
                  label: labelForStage(value),
                }))}
                onChange={(value) => setStage(value as DealStage)}
              />
              <Popover
                open={companyOpen}
                onOpenChange={(open) => {
                  setCompanyOpen(open);
                  if (open) setSearch("");
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    ref={companyTrigger}
                    aria-label="Company"
                    className={chipClass}
                    title={company || "Company (required)"}
                  >
                    <span className="truncate">{company || "Company"}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-80 p-0"
                  aria-label="Choose a company"
                >
                  <Command label="Company">
                    <CommandInput
                      aria-label="Search or add a company"
                      placeholder="Search or add a company…"
                      maxLength={200}
                      value={search}
                      onValueChange={setSearch}
                    />
                    <CommandList>
                      <CommandEmpty>No companies found.</CommandEmpty>
                      <CommandGroup>
                        {data.organizations.map((organization) => (
                          <CommandItem
                            key={organization.id}
                            value={organization.id}
                            keywords={[organization.name]}
                            onSelect={() => {
                              if (companyId !== organization.id) setContact(emptyContact);
                              setCompanyId(organization.id);
                              setCompanyName(organization.name);
                              setNewCompany("");
                              setCompanyOpen(false);
                            }}
                          >
                            {organization.name}
                          </CommandItem>
                        ))}
                        {canCreateCompany && (
                          <CommandItem
                            value="__new_company__"
                            keywords={[searchName]}
                            onSelect={() => {
                              setContact(emptyContact);
                              setNewCompany(searchName);
                              setCompanyId("");
                              setCompanyOpen(false);
                            }}
                          >
                            Create company "{searchName}"
                          </CommandItem>
                        )}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <DealAssignee
                label="Helix owner"
                members={members}
                value={ownerId}
                onChange={setOwnerId}
                className={`${chipClass} [&_svg]:hidden`}
              />
              <PropertyChoice
                label="Deal season"
                value={seasonId || "__none__"}
                options={[
                  { value: "__none__", label: "Season" },
                  ...data.seasons.map((season) => ({
                    value: season.id,
                    label: season.code,
                  })),
                ]}
                onChange={(value) =>
                  setSeasonId(value === "__none__" ? "" : value)
                }
              />
              <label className={`${chipClass} flex items-center focus-within:ring-1 focus-within:ring-ring`}>
                NOK
                <Input
                  id={`${id}-amount`}
                  aria-label={amountLabel}
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder={amountLabel}
                  className="h-6 w-24 border-0 p-0 text-xs tabular-nums shadow-none focus-visible:ring-0 md:text-xs dark:bg-transparent"
                />
              </label>
              <PropertyChoice
                label="Confidence"
                value={confidence || "__none__"}
                color={confidencePillColor(
                  confidence ? confidenceValues[confidence] : null,
                )}
                options={[
                  { value: "__none__", label: "Confidence" },
                  ...dealConfidences.map((value) => ({
                    value,
                    label: confidenceLabels[value],
                  })),
                ]}
                onChange={(value) =>
                  setConfidence(
                    value === "__none__" ? "" : (value as DealConfidence),
                  )
                }
              />
              {!grant && (
                <PropertyChoice
                  label="Sponsor level"
                  value={sponsorLevel || "__none__"}
                  color={sponsorPillColor(sponsorLevel)}
                  options={[
                    { value: "__none__", label: "Sponsor level" },
                    ...sponsorLevels.map((value) => ({
                      value,
                      label: sponsorLevelLabels[value],
                    })),
                  ]}
                  onChange={(value) =>
                    setSponsorLevel(value === "__none__" ? "" : value)
                  }
                />
              )}
            </div>
            {companyId && (
              <div className="grid gap-3 px-6 pb-3 sm:grid-cols-2">
                <DealContactFields data={data} value={{ organizationId: companyId, ...contact }} onChange={setContact} />
              </div>
            )}
            <div className="flex items-center justify-end gap-4 px-6 pb-5 pt-3">
              {stage !== "won" && (
                <div className="flex items-center gap-2">
                  <Switch
                    id={`${id}-create-more`}
                    checked={createMore}
                    onCheckedChange={setCreateMore}
                  />
                  <Label
                    htmlFor={`${id}-create-more`}
                    className="text-xs font-normal text-muted-foreground"
                  >
                    Create more
                  </Label>
                </div>
              )}
              <Button
                ref={submitRef}
                type="submit"
                className="rounded-full"
                disabled={
                  disabled || (grant && !title.trim()) || (!companyId && !newCompany)
                }
              >
                {stage === "won"
                  ? grant
                    ? "Review as approved"
                    : "Review as won"
                  : `Create ${kindLabel}`}
              </Button>
            </div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  );
}
