import { fundingStatusLabel } from "../Finance/funding";
import type { FundingStatus } from "../Finance/types";
import { agreementUrl } from "./deal-presentation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Card, CardContent } from "@libs/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { sponsorLevelLabels } from "./types";
import { loadAgreements, type AgreementContribution, type SharedAgreements, type WonDeal } from "./agreements-repository";
import { agreementStages, agreementStageLabels, stagedAgreements } from "./agreement-stage";
import { AgreementStageBadge, useDaysLeftLabel } from "./AgreementStageBadge";
import { ProgressRing } from "../ProjectManagement/ProgressRing";
import { CvRequestError } from "../MemberCV/repository";
import { memberSessionToken } from "../MemberCV/session";
import { useMemberAccount } from "../MemberPlatform/MemberAccountContext";
import { useMemberFeatureAccess } from "../MemberPlatform/MemberFeatureAccess";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { AgreementChanges } from "./AgreementChanges";
import { ManualFundingReview } from "./ManualFundingReview";
import { Badge } from "@libs/components/ui/badge";
import { DirectoryHeader } from "../MemberPlatform/DirectoryHeader";
import { AgreementDetailSkeleton, AgreementsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { NoResults, Search } from "../Workspace/DirectoryComponents";
import { DirectoryFilterMenu } from "../Workspace/DirectoryViewControls";
import "../Workspace/people-directory.css";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@libs/components/ui/tabs";
import { AgreementDeliverables } from "./AgreementDeliverables";
import { missingTierDeliverables, tierDeliverables } from "./tier-deliverables";
import { formatNok } from "../Finance/money";
import { dateLabel } from "../MemberPlatform/dates";
import { osloDate } from "../ProjectManagement/model";
import { IconProgress, IconX } from "@tabler/icons-react";

const statusNames: Record<string, string> = { backlog: "Backlog", todo: "To do", in_progress: "In progress", blocked: "Blocked", done: "Done", cancelled: "Cancelled" };
function amount(value: string | null) {
  if (!value || !/^\d+$/.test(value)) return "Not specified";
  return formatNok(BigInt(value));
}
function contributionTotal(contributions: AgreementContribution[], cash: boolean) {
  const items = contributions.filter(c => !c.retiredAt && (cash ? c.kind === "cash" : c.kind !== "cash"));
  if (!items.length) return "—";
  const valued = items.filter(c => c.amountOre !== null && /^\d+$/.test(c.amountOre));
  if (!valued.length) return "Not estimated";
  const total = amount(valued.reduce((sum, c) => sum + BigInt(c.amountOre!), 0n).toString());
  return valued.length < items.length ? `${total} + unvalued` : total;
}
function deliverableProgress(deal: WonDeal, templates: readonly { title: string; description: string }[] = []) {
  const items = deal.deliverables.filter(d => !d.retiredAt);
  const linked = items.map(item => deal.tasks.filter(task => task.kind === "marketing" && task.deliverableId === item.id));
  const done = linked.filter(tasks => tasks.length > 0 && tasks.every(task => task.status === "done")).length;
  const unrecorded = missingTierDeliverables(templates, deal.deliverables).length;
  const missing = linked.filter(tasks => !tasks.length).length;
  const total = items.length + unrecorded;
  const statuses = linked.flat().map(task => task.status);
  const status = !total ? "No deliverables" : statuses.includes("blocked") ? "Blocked" : unrecorded ? "Not recorded" : missing ? "Tasks not linked" : done === total ? "Done" : statuses.some(value => value === "in_progress" || value === "done") ? "In progress" : statuses.every(value => value === "cancelled") ? "Cancelled" : statuses.every(value => value === "todo" || value === "backlog") ? "To do" : "Needs review";
  return { total, done, percent: total ? Math.round(done / total * 100) : 0, status };
}
/** A cancellation or reopening that still waits for review. */
function pendingReview(deal: WonDeal) {
  const kind = deal.cancelledAt ? "cancellation" : "reopening";
  if (!deal.changes?.some(change => change.kind === kind && change.status === "pending")) return null;
  return deal.cancelledAt ? "Cancellation · Review required" : "Reopening · Review required";
}
/** Closed-season cash that Finance has not been asked to review for the pending cancellation or reopening. */
function closedSeasonReviewMissing(deal: WonDeal, seasons: { id: string; status: string }[]) {
  const change = deal.changes?.find(item => item.status === "pending" && item.kind !== "amendment");
  if (!change) return false;
  const settled = change.kind === "cancellation" ? ["received", "deleted", "rejected"] : ["secured", "received"];
  return deal.contributions.some(item => item.kind === "cash" && !item.retiredAt
    && seasons.find(season => season.id === item.seasonId)?.status === "closed"
    && !settled.includes(item.fundingStatus ?? "")
    && !change.manualItems?.some(manual => manual.kind === "cash" && manual.itemId === item.id));
}
/** An outage says nothing about access. Any other failure may mean that access has ended. */
function isOutage(error: unknown) {
  return error instanceof TypeError || (error instanceof CvRequestError && (error.status >= 500 || error.status === 429));
}
export function WonDeals({ loadShared }: { loadShared?: () => Promise<SharedAgreements> }) {
  const { t, language } = useMemberLanguage();
  const daysLeft = useDaysLeftLabel();
  const notify = useNotify();
  const [failed, setFailed] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const previousDeal = useRef<string | null>(null);
  const account = useMemberAccount();
  const owner = useRef<string | null>(null);
  const generation = useRef(0);
  const [deals, setDeals] = useState<WonDeal[] | null>(null);
  const [seasons,setSeasons]=useState<{id:string;code:string;status:string}[]>([]);
  const [canManage,setCanManage]=useState(false); const canReviewFunding=useMemberFeatureAccess().member?.sponsorPages.financeReviews===true;
  const [search, setSearch] = useSearchParams();
  const [query, setQuery] = useState("");
  const [detailTab, setDetailTab] = useState("deliverables");
  const selected = search.get("deal");
  function agreementSearch(id: string) {
    const next = new URLSearchParams(search);
    next.set("deal", id);
    return `?${next}`;
  }
  function setSelected(id: string | null) {
    setDetailTab("deliverables");
    setSearch(previous => { const next = new URLSearchParams(previous); if (id) next.set("deal", id); else next.delete("deal"); return next; });
  }
  const load = useCallback(async () => {
    const current = ++generation.current;
    setFailed(false);
    // Keep the open agreement mounted while it refreshes, so an unfinished form survives.
    try {
      const result = await (loadShared ? loadShared() : loadAgreements(owner));
      if (generation.current === current) { setDeals(result.deals);setCanManage(result.canManage===true);setSeasons(result.seasons??[]); }
    } catch (error) {
      if (generation.current !== current) return;
      if (!isOutage(error)) setDeals(null);
      setFailed(true);
      notify("Could not load agreements", error instanceof Error ? error.message : "Please try again.", { variant: "error", action: { label: "Try again", onClick: () => { void load(); } } });
    }
  }, [loadShared, notify]);
  useEffect(() => {
    owner.current = null; setDeals(null); void load();
    const onFocus = () => { void load(); };
    window.addEventListener("focus", onFocus);
    return () => { generation.current++; window.removeEventListener("focus", onFocus); };
  }, [load, account?.email]);
  const today = osloDate();
  const staged = stagedAgreements(deals ?? [], today);
  const selectedAgreement = staged.find(item => item.agreement.id === selected);
  const deal = selectedAgreement?.agreement;
  const stageFilter = agreementStages.find(stage => stage === search.get("status")) ?? "all";
  function setStageFilter(value: string) {
    setSearch(previous => { const next = new URLSearchParams(previous); if (value === "all") next.delete("status"); else next.set("status", value); return next; }, { replace: true });
  }
  useEffect(() => {
    if (!deals || selected === previousDeal.current) return;
    if (selected) back.current?.focus();
    else if (previousDeal.current) document.getElementById("agreement-" + previousDeal.current)?.focus();
    previousDeal.current = selected;
  }, [deals, selected]);
  const term = query.trim().toLowerCase();
  const visibleDeals = staged.filter(({ agreement: item, stage }) => (stageFilter === "all" || stage === stageFilter) &&
    [item.organizationName, item.title, sponsorLevelLabels[item.sponsorLevel ?? ""] ?? ""]
      .some(value => value.toLowerCase().includes(term)));
  const templates = deal && deal.opportunityKind !== "grant" ? tierDeliverables(deal.sponsorLevel, [...deal.contributions.filter(item => !item.retiredAt).map(item => item.seasonCode), deal.seasonCode ?? seasons.find(season => season.id === deal.seasonId)?.code ?? ""]) : [];
  const progress = deal ? deliverableProgress(deal, templates) : null;
  async function requestReview() {
    if (!deal || deal.revision === undefined) return;
    const requestGeneration = generation.current;
    try {
      const token = await memberSessionToken(owner);
      const response = await fetch("/api/partner-deals",{method:"POST",cache:"no-store",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({action:"requestFinanceReview",dealId:deal.id,expectedRevision:deal.revision})});
      const body = await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(typeof body.error==="string"?body.error:"Please try again.");
      if(requestGeneration!==generation.current)return;
      notify("Finance review requested","Finance can review the affected funding.",{variant:"success",href:null});
      await load();
    } catch(error) { if(requestGeneration!==generation.current)return; notify("Could not request Finance review",error instanceof Error?error.message:"Please try again.",{variant:"error",href:null,action:{label:"Reload agreement",onClick:()=>void load()}}); }
  }

  if (!deals && !failed) return selected
    ? <AgreementDetailSkeleton />
    : <AgreementsSkeleton />;
  if (!deal) return (
    <section className="people-directory" aria-label={t("Agreements")}>
      {!selected && <DirectoryHeader title={t("Agreements")} count={deals ? visibleDeals.length : undefined} />}
      {failed && !deals ? <Button variant="outline" className="m-4 self-start" onClick={() => void load()}>{t("Try again")}</Button> : <>
        <div className="people-directory-toolbar">
          <Search label={t("Search agreements")} value={query} onChange={setQuery} />
          {stageFilter !== "all" && <Button variant="secondary" size="sm" className="h-7 rounded-full"
            aria-label={t("Remove filter for {value}", { value: t(agreementStageLabels[stageFilter]) })} onClick={() => setStageFilter("all")}>
            {t(agreementStageLabels[stageFilter])}<IconX aria-hidden="true" />
          </Button>}
          <div className="ml-auto">
            <DirectoryFilterMenu label="Filter agreements" alignOffset={0} options={{ status: stageFilter }}
              filters={[{ key: "status", label: t("Status"), icon: IconProgress, choices: [{ value: "all", label: t("All statuses") }, ...agreementStages.map(value => ({ value, label: t(agreementStageLabels[value]) }))] }]}
              onChange={(_, value) => setStageFilter(value)} onReset={() => setStageFilter("all")} />
          </div>
        </div>
        <Table aria-label={t("Partner agreements")}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Company")}</TableHead>
              <TableHead>{t("Status")}</TableHead>
              <TableHead>{t("Season")}</TableHead>
              <TableHead>{t("Sponsor level")}</TableHead>
              <TableHead className="text-right">{t("Deal value")}</TableHead>
              <TableHead className="text-right whitespace-normal">{t("In-kind value")}</TableHead>
              <TableHead>{t("Deliverables")}</TableHead>
              <TableHead>{t("Delivery status")}</TableHead>
              <TableHead>{t("Progress")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleDeals.map(({ agreement: item, stage }) => {
              const seasonCodes = [...new Set(item.contributions.filter(c => !c.retiredAt).map(c => c.seasonCode).filter(Boolean))];
              const season = item.seasonCode ?? seasons.find(season => season.id === item.seasonId)?.code ?? "";
              const templates = tierDeliverables(item.opportunityKind === "grant" ? null : item.sponsorLevel, [...seasonCodes, season]);
              const progress = deliverableProgress(item, templates);
              return <TableRow key={item.id} className="relative focus-within:bg-muted/50">
                <TableCell className="min-w-48 whitespace-normal wrap-anywhere">
                  <Link id={"agreement-" + item.id} to={{ search: agreementSearch(item.id) }}
                    aria-label={t("View agreement for {name}: {title}", { name: item.organizationName, title: item.title })}
                    onClick={() => setDetailTab("deliverables")}
                    className="rounded-sm font-medium after:absolute after:inset-0 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                    {item.organizationName}
                  </Link>
                  <div className="mt-0.5 text-xs text-muted-foreground">{item.title}</div>
                </TableCell>
                <TableCell>
                  <AgreementStageBadge stage={stage} />
                  {item.endsOn && stage !== "cancelled" && <div className="mt-1 text-xs text-muted-foreground tabular-nums">
                    {stage === "expiring" || stage === "expired" ? daysLeft(item.endsOn, today) : t("Until {date}", { date: dateLabel(item.endsOn, language) })}
                  </div>}
                </TableCell>
                <TableCell className="text-muted-foreground">{seasonCodes.join(", ") || season || "—"}</TableCell>
                <TableCell className="text-muted-foreground">{item.sponsorLevel ? (sponsorLevelLabels[item.sponsorLevel] ?? item.sponsorLevel) : "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{contributionTotal(item.contributions, true)}</TableCell>
                <TableCell className="text-right tabular-nums">{contributionTotal(item.contributions, false)}</TableCell>
                <TableCell className="tabular-nums">{progress.done} / {progress.total}</TableCell>
                <TableCell>{t(progress.status)}</TableCell>
                <TableCell>{progress.total ? <ProgressRing {...progress} label={item.organizationName + " deliverables"} unit="deliverables" showTotal={false} /> : "—"}</TableCell>
              </TableRow>;
            })}
            {!visibleDeals.length && <NoResults columns={9}>
              {deals?.length ? t(stageFilter === "all" ? "No agreements match your search." : "No agreements match your search and filter.") : t("No partner agreements yet.")}
            </NoResults>}
          </TableBody>
        </Table>
      </>}
    </section>
  );

  return <section className="mx-auto w-full max-w-5xl space-y-6 p-2" aria-labelledby="won-deals-heading">
      <Button ref={back} variant="outline" type="button" onClick={() => setSelected(null)}>{t("Back to agreements")}</Button>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="space-y-2"><div className="flex flex-wrap items-center gap-2"><h1 id="won-deals-heading" className="text-3xl font-semibold tracking-tight">{deal.organizationName}</h1>{deal.sponsorLevel ? <Badge variant="secondary">{sponsorLevelLabels[deal.sponsorLevel] ?? deal.sponsorLevel}</Badge> : null}<AgreementStageBadge stage={selectedAgreement.stage} />{pendingReview(deal) ? <Badge variant="outline">{pendingReview(deal)}</Badge> : null}</div><p className="text-muted-foreground">{deal.title}</p><p className="text-sm text-muted-foreground">{deal.startsOn ? dateLabel(deal.startsOn, language) : "Start not specified"} – {deal.endsOn ? dateLabel(deal.endsOn, language) : "End not specified"}{deal.endsOn && (selectedAgreement.stage === "expiring" || selectedAgreement.stage === "expired") ? ` · ${daysLeft(deal.endsOn, today)}` : ""}</p></div>
        {agreementUrl(deal.agreementLink) ? <Button variant="outline" asChild><a href={agreementUrl(deal.agreementLink)!} target="_blank" rel="noreferrer">Open agreement</a></Button> : null}
      </div>
      <dl className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-5"><dt className="text-sm text-muted-foreground">Cash contribution</dt><dd className="mt-2 text-xl font-semibold tabular-nums">{contributionTotal(deal.contributions, true)}</dd></div>
        <div className="rounded-xl border bg-card p-5"><dt className="text-sm text-muted-foreground">Products and services</dt><dd className="mt-2 text-xl font-semibold tabular-nums">{contributionTotal(deal.contributions, false)}</dd></div>
        <div className="rounded-xl border bg-card p-5"><dt className="text-sm text-muted-foreground">Contact</dt><dd className="mt-2 font-medium">{deal.contactName || "Not specified"}</dd>{deal.contactEmail ? <dd className="mt-1 break-all text-sm text-muted-foreground"><a href={`mailto:${deal.contactEmail}`} className="hover:underline">{deal.contactEmail}</a></dd> : null}</div>
      </dl>
        {canManage && (closedSeasonReviewMissing(deal, seasons) || deal.contributions.some(c=>c.kind==="cash"&&!c.retiredAt&&c.fundingNeedsReview&&!deal.financeReviews?.some(review=>review.contributionId===c.id&&review.status==="pending")&&(!c.manualHandling||!c.manualFinanceReviewed)&&(!deal.cancelledAt||(c.manualHandling&&deal.changes?.some(change=>change.kind==="cancellation"&&change.status==="pending"))))) && <Button type="button" variant="outline" onClick={()=>void requestReview()}>Request Finance review</Button>}

      <Tabs value={detailTab} onValueChange={setDetailTab} className="gap-5">
        <TabsList variant="line" aria-label="Agreement sections" className="w-full justify-start overflow-x-auto border-b pb-2">
          <TabsTrigger value="deliverables" className="flex-none px-3">Deliverables{progress?.total ? ` (${progress.done}/${progress.total})` : ""}</TabsTrigger>
          <TabsTrigger value="contributions" className="flex-none px-3">Contributions</TabsTrigger>
          <TabsTrigger value="tasks" className="flex-none px-3">Tasks</TabsTrigger>
          <TabsTrigger value="changes" className="flex-none px-3">Changes{deal.changes?.some(change => change.status === "pending") ? " · Review required" : ""}</TabsTrigger>
        </TabsList>
        <TabsContent value="deliverables"><AgreementDeliverables key={deal.id} deal={deal} templates={templates} onManage={canManage ? () => setDetailTab("changes") : undefined} /></TabsContent>
        <TabsContent value="contributions"><Card><CardContent>
        <div><h2 className="font-semibold">Contributions</h2>{deal.contributions.length ? <ul className="mt-2 space-y-2">{deal.contributions.map(c => <li key={c.id} className="rounded-md border p-3"><span>{c.seasonName} ({c.seasonCode}) · {c.kind === "cash" ? "Cash" : c.kind === "product" ? "Product" : "Service"}</span><p>{c.description}</p><p>{c.kind === "cash" ? amount(c.amountOre) : `Estimated value: ${amount(c.amountOre)}`}</p>{c.retiredAt&&<p>Retired; historical records retained.</p>}{c.invoiceDate ? <p>Invoice sent: {dateLabel(c.invoiceDate)}</p> : null}{c.manualHandling&&<p>Changes to this contribution were handled manually; the original financial record was preserved at that time.</p>}{c.manualReviewNote&&<p>Manual funding review: {c.manualReviewNote}</p>}{c.fundingStatus&&<p>Funding status: {fundingStatusLabel(c.fundingStatus as FundingStatus,deal.opportunityKind==="grant"?"grant":"sponsor_cash")}</p>}{c.fundingNeedsReview&&<p>Funding needs review. {!deal.financeReviews?.some(review=>review.contributionId===c.id&&review.status==="pending")?"Ask Finance to review the funding record.":canReviewFunding?<Link to="/finance/sponsor-reviews" className="underline">Open funding reviews</Link>:"Finance is reviewing it."}</p>}{canManage&&!deal.cancelledAt&&c.manualHandling&&c.fundingNeedsReview&&c.manualFinanceReviewed&&c.manualReviewToken&&<ManualFundingReview dealId={deal.id} revision={deal.revision??0} contributionId={c.id} reviewToken={c.manualReviewToken} onReload={()=>void load()}/>}</li>)}</ul> : <p>No contributions recorded.</p>}</div>
        </CardContent></Card></TabsContent>
        <TabsContent value="tasks"><Card><CardContent>
        <div><h2 className="font-semibold">Tasks</h2>{deal.tasks.length || (deal.opportunityKind!=="grant" && deal.contributions.some(c => c.kind === "cash" && !c.retiredAt && c.seasonId && !deal.tasks.some(t => (t.kind === "invoice" || t.kind === "finance_review") && t.contributionId === c.id))) ? <ul className="mt-2 space-y-2">{deal.tasks.map(t => <li key={t.id} className="rounded-md border p-3">{t.canOpen ? <Link to={`/tasks/${t.id}`} className="underline">{t.title}</Link> : <span>{t.title}</span>}<span> · {statusNames[t.status] ?? t.status}</span></li>)}{deal.contributions.filter(c => deal.opportunityKind!=="grant" && c.kind === "cash" && !c.retiredAt && c.seasonId && !deal.tasks.some(t => (t.kind === "invoice" || t.kind === "finance_review") && t.contributionId === c.id)).map(c => <li key={`planned-${c.id}`} className="rounded-md border p-3"><p>Invoice {deal.organizationName} · {c.seasonName}</p><p>{c.manualHandling?"Handled manually":deal.cancelledAt||deal.changes?.some(change=>change.status==="pending")?"Paused":"Planned"} · {amount(c.amountOre)}</p></li>)}</ul> : <p>No tasks recorded.</p>}</div>
        </CardContent></Card></TabsContent>
        <TabsContent value="changes"><Card><CardContent>        <AgreementChanges key={deal.id} deal={{opportunityKind:deal.opportunityKind,organizationId:deal.organizationId,organizationName:deal.organizationName,ownerMemberId:deal.ownerMemberId,seasonId:deal.seasonId,seasonCode:deal.seasonCode,sponsorLevel:deal.sponsorLevel,id:deal.id,revision:deal.revision??0,title:deal.title,contactName:deal.contactName,contactEmail:deal.contactEmail,startsOn:deal.startsOn,endsOn:deal.endsOn,agreementLink:deal.agreementLink,cancelledAt:deal.cancelledAt??null,changes:deal.changes??[],financeReviews:deal.financeReviews??[],contributions:deal.contributions,deliverables:deal.deliverables}} tierTemplates={templates} canManage={canManage} seasons={seasons} onReload={()=>void load()}/></CardContent></Card></TabsContent>
      </Tabs>
  </section>;
}
