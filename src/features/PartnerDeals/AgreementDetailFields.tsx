import { useCallback, useEffect, useState } from "react";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { loadAgreementCompanies } from "./agreements-repository";
import { sponsorLevelLabels, sponsorLevels, type OpportunityKind } from "./types";

export type AgreementDetails = {
  organizationId: string;
  ownerMemberId: string | null;
  seasonId: string | null;
  sponsorLevel: string | null;
};
/** Details saved with a change. The names are the ones used at that time. */
export type RecordedDetails = AgreementDetails & {
  organizationName?: string | null;
  ownerName?: string | null;
  seasonCode?: string | null;
};

/** What changed between two recorded versions, ready to show. */
export function changedDetails(before?: RecordedDetails, after?: RecordedDetails) {
  if (!before || !after) return [];
  const level = (value: string | null) => value && (sponsorLevelLabels[value] ?? value);
  return [
    { label: "Company", changed: before.organizationId !== after.organizationId, before: before.organizationName, after: after.organizationName },
    { label: "Assignee", changed: before.ownerMemberId !== after.ownerMemberId, before: before.ownerName, after: after.ownerName },
    { label: "Season", changed: before.seasonId !== after.seasonId, before: before.seasonCode, after: after.seasonCode },
    { label: "Sponsor level", changed: before.sponsorLevel !== after.sponsorLevel, before: level(before.sponsorLevel), after: level(after.sponsorLevel) },
  ].filter(item => item.changed);
}

export function AgreementDetailFields({ value, organizationName, seasonCode, opportunityKind, seasons, onChange }: {
  value: AgreementDetails;
  organizationName: string;
  seasonCode?: string | null;
  opportunityKind?: OpportunityKind;
  seasons: { id: string; code: string; status: string }[];
  onChange: (value: AgreementDetails) => void;
}) {
  const notify = useNotify();
  const members = useWorkspace()?.data?.members ?? [];
  // Keep the saved choices selectable while the lists load, or if they have been closed or removed since.
  const [saved] = useState(value);
  const [companies, setCompanies] = useState([{ id: saved.organizationId, name: organizationName }]);
  const load = useCallback(async () => {
    try {
      const loaded = await loadAgreementCompanies();
      setCompanies(current => loaded.some(item => item.id === saved.organizationId) ? loaded : [...current, ...loaded]);
    } catch (error) {
      notify("Could not load companies", error instanceof Error ? error.message : "Please try again.",
        { variant: "error", href: null, action: { label: "Try again", onClick: () => void load() } });
    }
  }, [notify, saved.organizationId]);
  useEffect(() => { void load(); }, [load]);
  const owners = members.map(member => ({ value: member.id, label: member.name }));
  if (saved.ownerMemberId && !owners.some(option => option.value === saved.ownerMemberId)) owners.unshift({ value: saved.ownerMemberId, label: "Current assignee" });
  const seasonOptions = seasons.filter(season => season.status !== "closed" || season.id === saved.seasonId).map(season => ({ value: season.id, label: season.code }));
  if (saved.seasonId && !seasonOptions.some(option => option.value === saved.seasonId)) seasonOptions.unshift({ value: saved.seasonId, label: seasonCode ?? "Current season" });
  const fields = [
    { label: "Company", key: "organizationId" as const, options: companies.map(item => ({ value: item.id, label: item.name })), placeholder: "Choose a company", search: "Search companies…" },
    { label: "Assignee", key: "ownerMemberId" as const, options: [{ value: "", label: "Unassigned" }, ...owners], placeholder: "Unassigned", search: "Search members…" },
    { label: "Season", key: "seasonId" as const, options: [{ value: "", label: "Not set" }, ...seasonOptions], placeholder: "Not set", search: "Search seasons…" },
    ...(opportunityKind === "grant" ? [] : [{ label: "Sponsor level", key: "sponsorLevel" as const,
      options: [{ value: "", label: "Not set" }, ...sponsorLevels.map(level => ({ value: level as string, label: sponsorLevelLabels[level] }))], placeholder: "Not set", search: "Search levels…" }]),
  ];
  return <div className="grid gap-3 sm:grid-cols-2">
    {fields.map(field => <div className="grid gap-1 text-sm" key={field.key}>
      <span aria-hidden="true">{field.label}</span>
      <SearchableSelect label={field.label} value={value[field.key] ?? ""} options={field.options} placeholder={field.placeholder} searchPlaceholder={field.search}
        onChange={next => { if (next || field.key !== "organizationId") onChange({ ...value, [field.key]: next || null }); }} />
    </div>)}
  </div>;
}
