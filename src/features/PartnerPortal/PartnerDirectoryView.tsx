import { useEffect, useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@libs/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@libs/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@libs/components/ui/empty";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { partnerRepository } from "./repository";
import { PartnerRequestError } from "./session";
import { ContactLinks, ProfileContent } from "../SponsorWorkspace/DirectoryPanel";
import { distinctDirectoryValues, normalizeDirectoryValue, type SponsorProfileResponse } from "../SponsorWorkspace/directory-types";
import type { PartnerCv, PartnerOrganization } from "./types";

function cvUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("The shared CV is unavailable. Try again.");
  return url.href;
}

type DirectoryProps = {
  organization: PartnerOrganization;
  onAccessLost: (error: PartnerRequestError) => void;
};

function MemberDetails({ member, organization, onAccessLost, refresh }: DirectoryProps & {
  member: PartnerCv;
  refresh: () => void;
}) {
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<SponsorProfileResponse | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(() => () => { ++generation.current; }, []);

  function changeOpen(next: boolean) {
    const current = ++generation.current;
    setOpen(next);
    setDetails(null);
    setPreview("");
    setBusy(false);
    if (!next) return;
    void partnerRepository.profile(organization.id, member.memberId).then(result => {
      if (current === generation.current) setDetails(result);
    }).catch(error => {
      if (current === generation.current) fail(error);
    });
  }

  function fail(error: unknown) {
    changeOpen(false);
    if (error instanceof PartnerRequestError && (error.status === 401 || error.status === 403)) return onAccessLost(error);
    notify("Could not open shared information", error instanceof Error ? error.message : "Try again.", {
      variant: "error", href: null, action: { label: "Refresh members", onClick: refresh },
    });
  }

  async function view() {
    const current = generation.current;
    setBusy(true);
    try {
      const grant = await partnerRepository.view(organization.id, member.memberId);
      if (current === generation.current) setPreview(cvUrl(grant.url));
    } catch (error) {
      if (current === generation.current) fail(error);
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button size="sm">View profile</Button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto [overflow-wrap:anywhere] sm:max-w-3xl">
      <DialogHeader className="min-w-0">
        <DialogTitle>{details?.member.fullName ?? member.fullName}</DialogTitle>
        <DialogDescription>Published information shared with partners.</DialogDescription>
      </DialogHeader>
      {!details ? <p role="status">Loading profile…</p> : <div className="min-w-0 space-y-5">
        {details.member.canViewCv && <div className="space-y-3">
          <Button variant="outline" disabled={busy} onClick={() => preview ? setPreview("") : void view()}>
            {busy ? "Opening CV…" : preview ? "Close CV" : "View CV"}
          </Button>
          {preview && <>
            <a className="block underline underline-offset-4" href={preview} target="_blank" rel="noopener noreferrer">Open CV in a new tab</a>
            <iframe title={`${details.member.fullName}'s shared CV`} referrerPolicy="no-referrer" src={preview} className="h-[55dvh] w-full rounded-md border" />
          </>}
        </div>}
        <ProfileContent profile={details.profile} />
      </div>}
    </DialogContent>
  </Dialog>;
}

const emptyFilters = { field: "", year: "", department: "", skill: "" };
function matches(filter: string, values: string[]) {
  return !filter || values.some(value => normalizeDirectoryValue(value) === normalizeDirectoryValue(filter));
}

function directoryFields(members: PartnerCv[]) {
  return [
    { key: "field", label: "Study programme", values: distinctDirectoryValues(members.map(member => member.fieldOfStudy ?? "")) },
    { key: "year", label: "Graduation year", values: distinctDirectoryValues(members.map(member => String(member.graduationYear ?? ""))) },
    { key: "department", label: "Helix department", values: distinctDirectoryValues(members.flatMap(member => member.departments)) },
    { key: "skill", label: "Skill", values: distinctDirectoryValues(members.flatMap(member => member.skills)) },
  ] as const;
}

export function reconcileDirectoryFilters(filters: typeof emptyFilters, members: PartnerCv[]) {
  const next = { ...filters };
  for (const { key, values } of directoryFields(members)) {
    if (filters[key]) next[key] = values.find(value => matches(filters[key], [value])) ?? "";
  }
  return next;
}

export function PartnerDirectoryView({ organization, onAccessLost }: DirectoryProps) {
  const notify = useNotify();
  const organizationId = organization.id;
  const [members, setMembers] = useState<PartnerCv[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const [downloading, setDownloading] = useState<string | null>(null);
  const requestGeneration = useRef(0);
  const refresh = () => setAttempt(value => value + 1);
  useEffect(() => {
    ++requestGeneration.current;
    let active = true;
    setMembers([]);
    setLoaded(false);
    setLoading(true);
    setDownloading(null);
    void partnerRepository.directory(organizationId).then((result) => {
      if (active) {
        setMembers(result.members);
        setFilters(current => reconcileDirectoryFilters(current, result.members));
        setLoaded(true);
      }
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof PartnerRequestError && (error.status === 401 || error.status === 403)) return onAccessLost(error);
      notify("Could not load members", error instanceof Error ? error.message : "Try again.", {
        id: "partner-directory", variant: "error", href: null,
        action: { label: "Try again", onClick: () => setAttempt((value) => value + 1) },
      });
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; ++requestGeneration.current; };
  }, [organizationId, attempt, notify, onAccessLost]);

  async function download(memberId: string) {
    if (downloading) return;
    const current = requestGeneration.current;
    setDownloading(memberId);
    try {
      // Never cache a signed URL; authorization and current publication are
      // checked again by the server when the partner clicks Download.
      const result = await partnerRepository.download(organizationId, memberId);
      if (current !== requestGeneration.current) return;
      const link = document.createElement("a");
      link.href = cvUrl(result.url);
      link.rel = "noreferrer noopener";
      link.referrerPolicy = "no-referrer";
      link.download = "helix-cv.pdf";
      document.body.append(link);
      link.click();
      link.remove();
    } catch (error) {
      if (current !== requestGeneration.current) return;
      if (error instanceof PartnerRequestError && (error.status === 401 || error.status === 403)) return onAccessLost(error);
      notify("Could not download CV", error instanceof Error ? error.message : "Try again.", { variant: "error", href: null,
        action: { label: "Refresh members", onClick: () => setAttempt((value) => value + 1) } });
    } finally { if (current === requestGeneration.current) setDownloading(null); }
  }

  const fields = directoryFields(members);
  const filtered = members.filter(member => normalizeDirectoryValue(member.fullName).includes(normalizeDirectoryValue(search))
    && matches(filters.field, [member.fieldOfStudy ?? ""]) && matches(filters.year, [String(member.graduationYear ?? "")])
    && matches(filters.department, member.departments) && matches(filters.skill, member.skills));

  return <main className="mx-auto w-full max-w-6xl space-y-8 px-6 py-10">
    <div className="flex flex-wrap items-start justify-between gap-5"><div className="space-y-2">
      <p className="text-sm text-muted-foreground">{organization.name}</p>
      <h1 className="text-3xl font-medium tracking-tight">Talent Directory</h1>
      <p className="text-sm text-muted-foreground">Published profiles and CVs shared by Helix members.</p>
    </div><Button variant="outline" disabled={loading} onClick={refresh}>Refresh members</Button></div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div className="min-w-0 space-y-2"><Label htmlFor="partner-search">Search by name</Label>
        <Input id="partner-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Member name" /></div>
      {fields.map(({ key, label, values }) => <div key={key} className="min-w-0 space-y-2">
        <Label htmlFor={`partner-${key}`}>{label}</Label>
        <Select value={filters[key] ? `value:${filters[key]}` : "all"}
          onValueChange={value => setFilters(current => ({ ...current, [key]: value === "all" ? "" : value.slice(6) }))}>
          <SelectTrigger className="w-full" id={`partner-${key}`}><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All</SelectItem>
            {values.map(value => <SelectItem key={value} value={`value:${value}`}>{value}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>)}
      <Button variant="outline" className="self-end" onClick={() => { setFilters(emptyFilters); setSearch(""); }}>Clear filters</Button>
    </div>
    <section aria-label="Published members" aria-busy={loading}>
      {loading ? <p role="status" className="text-sm text-muted-foreground">Loading members…</p> : loaded && (filtered.length
        ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{filtered.map((member) => <Card key={member.memberId} className="min-w-0 gap-4 [overflow-wrap:anywhere] shadow-none">
          <CardHeader><h2 className="text-base font-medium">{member.fullName}</h2>
            {member.fieldOfStudy && <p className="text-sm text-muted-foreground">{member.fieldOfStudy}</p>}
            {member.graduationYear !== null && <p className="text-sm text-muted-foreground">Graduating {member.graduationYear}</p>}
          </CardHeader>
          {(member.departments.length > 0 || member.skills.length > 0) && <CardContent className="gap-1">
            {member.departments.length > 0 && <p className="text-sm">{member.departments.join(", ")}</p>}
            {member.skills.length > 0 && <p className="text-sm text-muted-foreground">{member.skills.join(" · ")}</p>}
          </CardContent>}
          <CardFooter className="mt-auto flex-col items-start gap-2">
            {(member.contactEmail || member.phone) && <ContactLinks contactEmail={member.contactEmail ?? undefined} phone={member.phone ?? undefined} />}
            <div className="flex flex-wrap gap-2">
              <MemberDetails member={member} organization={organization} onAccessLost={onAccessLost} refresh={refresh} />
              {member.hasPdf && <Button size="sm" variant="outline" disabled={downloading !== null} onClick={() => { void download(member.memberId); }}>
                {downloading === member.memberId ? "Preparing download…" : "Download CV"}</Button>}
            </div>
          </CardFooter></Card>)}</div>
        : <Empty className="min-h-60 border border-solid"><EmptyHeader><EmptyTitle>{members.length ? "No matching members" : "No published profiles yet"}</EmptyTitle>
          <EmptyDescription>{members.length ? "Try another name or change the filters." : "Members will appear here when they publish their profiles."}</EmptyDescription>
        </EmptyHeader></Empty>)}
    </section>
  </main>;
}
