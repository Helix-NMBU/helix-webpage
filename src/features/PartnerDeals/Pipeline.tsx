import { PipelineSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IconPlus } from "@tabler/icons-react";
import { ScrollArea, ScrollAreaContent, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from "@ui-sdk/react/scroll-area";
import { cn } from "@libs/lib/utils";
import { Button } from "@libs/components/ui/button";
import { Card } from "@libs/components/ui/card";
import { BoardTransfer, BoardTransferCard, BoardTransferColumn } from "@libs/components/ui/board-transfer";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { formatOreNb } from "../Finance/money";
import { InlineDealFields } from "./InlineDealFields";
import { usePipelineScrolling } from "./use-pipeline-scrolling";
import { defaultView, PipelineToolbar } from "./PipelineToolbar";
import { orderPipeline } from "./pipeline-order";
import { matchesPipelineFilters } from "./pipeline-filters";
import { DealComposer } from "./DealComposer";
import { WonBudgetReview } from "./WonBudgetReview";
import { FundingRecovery } from "./FundingRecovery";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { canonicalDepartment } from "../ProjectManagement/departments";
import type { DealView } from "./DealCard";
import { DealPanel } from "./DealPanel";
import { RecordTransfer } from "./RecordTransfer";
import { exportPipeline, importLeads, pipelineTemplate } from "./pipeline-csv";
import { dealCashOre, dealLabel, pipelineSeasonId } from "./deal-presentation";
import { Sheet, SheetContent } from "@libs/components/ui/sheet";
import { pipelineRepository, PipelineError } from "./repository";
import { editableDeal, stageLabels, stages, type Deal, type DealInput, type DealStage, type PipelineData, type PipelineRepository, type OpportunityKind } from "./types";

const stageDot: Record<DealStage, string> = {
  lead: "bg-slate-400",
  contacted: "bg-sky-500",
  discussion: "bg-violet-500",
  proposal: "bg-amber-500",
  won: "bg-emerald-500",
  lost: "bg-rose-500",
};

async function celebrateWin() {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const { default: confetti } = await import("canvas-confetti");
    await confetti({ particleCount: 42, spread: 68, startVelocity: 32, ticks: 85, scalar: 0.8,
      origin: { y: 0.6 }, disableForReducedMotion: true, zIndex: 100 });
  } catch {
    // An optional animation must never turn a confirmed win into a failed save.
  }
}

export function SponsorPipeline({repository}:{repository?:PipelineRepository}) {
 const pipelineRoot = useRef<HTMLElement>(null);
 const boardScroller = useRef<HTMLDivElement>(null);
 const [initialView, setInitialView] = useState<DealView>("agreement");
 const detailOpener = useRef<HTMLButtonElement | null>(null);
 const [selectedId, setSelectedId] = useState<string | null>(null);
 const [createStage, setCreateStage] = useState<DealStage>("lead");
 const [pendingWonInput, setPendingWonInput] = useState<DealInput | null>(null);
 const editorOpener = useRef<HTMLButtonElement | null>(null);
 const pendingEditorFocus = useRef(false);
 const busyRef = useRef(false);
 const editorSubmit = useRef<HTMLButtonElement>(null);
 const detailStageControl = useRef<HTMLButtonElement>(null);
 const detailTriggerId = useRef<string | null>(null);
 const cardTriggers = useRef(new Map<string, HTMLButtonElement>());
 const arrival = useRef<{ id: string; stage: DealStage } | null>(null);
 const [view,setView] = useState(defaultView);
 function changeView(patch: Partial<typeof defaultView>) {
   setView(previous => ({ ...previous, ...patch }));
 }
 function expandColumn(stage: DealStage) {
   setView(previous => previous.collapsedColumns.includes(stage)
     ? {...previous, collapsedColumns:previous.collapsedColumns.filter(s => s !== stage)}
     : previous);
 }
 const [kind,setKind]=useState<OpportunityKind>("deal");
 const repo=useMemo(()=>repository??pipelineRepository(),[repository]); const requestVersion=useRef(0);
 const [latestConflict,setLatestConflict]=useState<Deal|null>(null); const [data,setData]=useState<PipelineData|null>(null); const [failed,setFailed]=useState(false); const [editor,setEditor]=useState<Deal|null|undefined>(undefined); const [confirm,setConfirm]=useState<Deal|null>(null); const [busy,setBusy]=useState(false); const [reviewFunding,setReviewFunding]=useState(false);
 usePipelineScrolling(pipelineRoot, boardScroller, Boolean(data));
 useLayoutEffect(() => {
   const destination = arrival.current;
   if (!destination || !data?.deals.some(d => d.id === destination.id && d.stage === destination.stage)) return;
   arrival.current = null;
   expandColumn(destination.stage);
   if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
   const card = cardTriggers.current.get(destination.id)?.closest("[data-pipeline-card]");
   card?.animate?.([{ scale: 1.025, translate: "0 -5px" }, { scale: 1, translate: "0 0" }],
     { duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
 }, [data]);
 busyRef.current=busy;
 useEffect(()=>{if(!busy&&pendingEditorFocus.current){pendingEditorFocus.current=false;editorOpener.current?.focus();}},[busy]);
 const selectedRef=useRef(selectedId);selectedRef.current=selectedId; const confirmRef=useRef(confirm);confirmRef.current=confirm;
 const workspace=useWorkspace()?.data;
 const members = useMemo(() => {
   const business = new Set(workspace?.departments
     ?.filter(team => canonicalDepartment(team.name) === "Business & Marketing")
     .flatMap(team => team.memberIds));
   return workspace?.members.map(member => ({ ...member, business: business.has(member.id) })) ?? [];
 }, [workspace]);
 const { t } = useMemberLanguage();
 const notify=useNotify(); const navigate=useNavigate();
 const report=useCallback((error:unknown,title:string)=>{const denied=error instanceof PipelineError&&[401,403].includes(error.status);if(denied){setData(null);setFailed(true);setEditor(undefined);setConfirm(null);setSelectedId(null);setLatestConflict(null);setPendingWonInput(null);}notify(title,error instanceof Error?error.message:"Please try again.",{variant:"error",href:null,...(error instanceof PipelineError&&error.status===401?{action:{label:"Sign in",onClick:()=>navigate("/login")}}:{})});},[navigate,notify]);
 const refresh=useCallback(async()=>{const version=++requestVersion.current;setFailed(false);try{const result=await repo.load();if(version===requestVersion.current){setData(result);return result;}}catch(error){if(version===requestVersion.current){setFailed(true);report(error,"Could not load pipeline");}}},[repo,report]);
 useEffect(()=>{void refresh();const load=()=>void refresh();window.addEventListener("focus",load);return()=>{requestVersion.current++;window.removeEventListener("focus",load);};},[refresh]);
 const [search,setSearch]=useSearchParams();
 const [defaults,setDefaults]=useState<Pick<DealInput,"organizationId"|"contactId"|"contactName"|"contactEmail">>();
 useEffect(()=>{
   if(!data)return;
   const id=search.get("deal"), organizationId=search.get("company"), contactId=search.get("contact");
   if(!id&&!organizationId)return;
   const deal=data.deals.find(d=>d.id===id);
   if(deal?.stage==="won"){
     navigate(`/partner-deals?deal=${encodeURIComponent(deal.id)}`,{replace:true});
     return;
   }
   const contact=data.contacts?.find(c=>c.id===contactId&&c.organizationId===organizationId);
   if(deal){
     setKind(deal.opportunityKind??"deal");
     detailTriggerId.current=deal.id;
     setInitialView("agreement");
     detailOpener.current = null;
     setSelectedId(deal.id);
   }
   else if(!id&&organizationId&&data.organizations.some(org=>org.id===organizationId)&&(!contactId||contact)){
     setCreateStage("lead");
     setDefaults({organizationId,contactId:contact?.id??null,contactName:contact?.name??"",contactEmail:contact?.email??""});
     setEditor(null);
   } else notify("Record unavailable","Return to the directory and choose a current record.",{variant:"error",href:null});
   const next=new URLSearchParams(search);
   for(const key of ["deal","company","contact"])next.delete(key);
   setSearch(next,{replace:true});
 },[data,search,setSearch,navigate,notify]);
 async function reviewLatest(id:string,edit:boolean){
  const version=++requestVersion.current;
  try {const next=await repo.load();if(version!==requestVersion.current)return;setData(next);const latest=next.deals.find(item=>item.id===id);
   if(!latest){notify("Deal unavailable","Your edits are still open. Copy them before closing, then check access or ask a project manager.",{variant:"error",href:null});return;}
   if(edit && selectedRef.current===id)setLatestConflict(latest);else if(confirmRef.current?.id===id)setConfirm(latest);
  }catch(error){if(version===requestVersion.current)report(error,"Could not load latest deal");}
 }
 async function save(input:DealInput,keepEditorOpen=false){setBusy(true);try{
  const result = await repo.save(input);
  if (result?.followUpUnavailable) {
   notify(t("Follow-up saved without a reminder"), t("The assignee cannot see this follow-up in My tasks. Choose someone with Pipeline access."), { variant: "warning", href: null });
  }
  if(input.opportunityKind)setKind(input.opportunityKind);if(!keepEditorOpen)setEditor(undefined);await refresh();return true;}catch(error){if(error instanceof PipelineError&&error.status===409&&/this deal changed/i.test(error.message)&&input.id){const id=input.id;const edit=selectedId===id;notify("Deal changed", "Your edits are kept. Review the latest saved deal before trying again.",{variant:"warning",href:null,action:{label:"Review latest",onClick:()=>void reviewLatest(id,edit)}});}else report(error,"Could not save deal");return false;}finally{setBusy(false);}}
 async function createOpportunity(input: DealInput, stage: DealStage, createMore: boolean, companyName: string) {
  if (stage === "won") {
   setPendingWonInput(input);
   setReviewFunding(false);
   setConfirm({ ...input, id: "new", revision: 0, organizationName: companyName, stage: "proposal" });
   return true;
  }
  return save(input, createMore);
 }
 function addToColumn(stage: DealStage, trigger: HTMLButtonElement) {
  setDefaults(undefined);
  editorOpener.current = trigger;
  setCreateStage(stage);
  setEditor(null);
 }
 async function createPartner(name:string){setBusy(true);try{const id=await repo.createOrganization(name);await refresh();return id;}catch(error){report(error,"Could not add partner");return null;}finally{setBusy(false);}}

 async function move(deal:Deal,stage:DealStage){if(busy||deal.stage===stage)return;if(deal.stage==="won"){notify("Won deal cannot be moved","Review the agreement before changing a won deal.",{variant:"warning",href:null});return;}if(stage==="won"){editorOpener.current=null;detailTriggerId.current=deal.id;setReviewFunding(false);setConfirm(deal);return;}
  arrival.current = { id: deal.id, stage };
  if (!await save(editableDeal(deal, stage))) arrival.current = null;
 }
 async function requestFinanceReview() { if(!confirm)return;setBusy(true);try{await repo.requestFinanceReview(confirm.id,confirm.revision);setConfirm(null);await refresh();}catch(error){report(error,"Could not request Finance review");}finally{setBusy(false);} }
 async function win(){if(!confirm)return;let target=confirm;setBusy(true);try{
  if (pendingWonInput) {
   const saved = await repo.save(pendingWonInput);
   if (!saved?.id) {
    setPendingWonInput(null);
    setEditor(undefined);
    setConfirm(null);
    await refresh();
    throw new Error("The saved opportunity could not be identified. Reload the pipeline before trying again.");
   }
   target = { ...confirm, id: saved.id };
   setPendingWonInput(null);
   setEditor(undefined);
   setConfirm(target);
   const latest = await refresh();
   const created = latest?.deals.find(deal => deal.id === saved.id);
   if (!created) throw new Error("The opportunity was saved in Proposal sent. Reload it before confirming.");
   target = created;
   setConfirm(created);
  }
  await repo.confirmWon(target.id,target.revision);
  arrival.current = { id: target.id, stage: "won" };
  setConfirm(null);
  void celebrateWin();
  await refresh();}catch(error){
  if(error instanceof PipelineError && ["funding_possible_duplicate","funding_mismatch"].includes(error.code ?? "")) {
   notify("Review existing funding", data?.canReviewFunding ? "Funding needs review before confirming this deal." : "Request a limited review from Finance before confirming.", {variant:"warning",href:null,...(data?.canReviewFunding ? {action:{label:"Review funding",onClick:()=>setReviewFunding(true)}} : {action:{label:"Request review",onClick:()=>void requestFinanceReview()}})});
  } else if(error instanceof PipelineError&&error.status===409&&/this deal changed/i.test(error.message)) {const id=target.id;notify("Deal changed","Review the latest agreement before confirming.",{variant:"warning",href:null,action:{label:"Review latest",onClick:()=>void reviewLatest(id,false)}});} else report(error,"Could not confirm deal");
 }finally{setBusy(false);}}
 if(!data) return failed
   ? <Button variant="outline" className="self-start" onClick={() => void refresh()}>{t("Try again")}</Button>
   : <PipelineSkeleton />;
 const selectedDeal = data.deals.find(deal => deal.id === selectedId);
 const visibleDeals = orderPipeline(data.deals.filter(deal =>
   matchesPipelineFilters(deal,kind,view.filters,workspace?.viewerId) &&
   (!view.seasonId || view.seasonId === pipelineSeasonId(deal))
 ), view.sorts, members);
 const groups = stages.map(stage => [stage, visibleDeals.filter(deal => deal.stage === stage)] as const);
 const dealsById = new Map(data.deals.map(deal => [deal.id, deal]));
 const canMove = (id: string) => {
   const deal = dealsById.get(id);
   return data.canManage && !!deal && deal.stage !== "won" && !busy && !confirm;
 };
 return <main ref={pipelineRoot} aria-label="Pipeline" className="-m-4 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
 <PipelineToolbar view={view} change={changeView} kind={kind} setKind={setKind} seasons={data.seasons}
   canFilterMine={Boolean(workspace?.viewerId)} busy={busy} canManage={data.canManage}
   onCreate={trigger => addToColumn("lead", trigger)}
   transfer={<RecordTransfer kind={kind} title={kind === "deal" ? "deals" : "grants"}
     canImport={data.canManage && !busy}
     description="New records start in Lead. Use existing company names and season codes. Values are optional."
     template={pipelineTemplate(kind)}
     parse={source => importLeads(source,kind,data)}
     preview={({input,summary}) => <>{kind === "grant" && input.title+" · "}{summary}</>}
     saveRecord={({input}) => repo.save(input)}
     refresh={refresh} onDenied={() => { setData(null); setFailed(true); }}
     exportCsv={visibleDeals.length ? () => exportPipeline(groups.flatMap(([,deals])=>deals),kind,data.seasons) : undefined}
   />} />
 <p className="sr-only" id="pipeline-instructions">{kind==="grant"?"Drag a grant between columns, or open a card to change its stage. Moving to Approved requires confirmation.":"Drag a deal between columns, or open a card to change its stage. Moving to Won requires confirmation."} To move a focused card, press Space, then Left or Right, then Space again.</p>
 <ScrollArea type="scroll" scrollHideDelay={900} aria-label="Pipeline columns" className="m-3 mb-0 min-h-0 min-w-0 flex-1">
 <BoardTransfer
   render={<ScrollAreaViewport />}
   ref={boardScroller}
   lists={Object.fromEntries(groups.map(([stage, deals]) => [stage, deals.map(deal => deal.id)]))}
   canMove={canMove}
   columnLabel={column => kind==="grant"&&column==="won"?"Approved":stageLabels[stages.find(stage => stage === column) ?? "lead"]}
   onMove={(id, column) => {
     const deal = dealsById.get(id);
     const stage = stages.find(value => value === column);
     if (deal && stage) void move(deal, stage);
   }}
   role="region"
   aria-label={kind==="grant"?"Grants pipeline board":"Pipeline board"}
   aria-describedby="pipeline-instructions"
   tabIndex={0}
   className="h-full w-full overscroll-x-contain"
 >
   <ScrollAreaContent className="flex h-full gap-3 pb-3">
   {groups.map(([stage, deals]) => {
     const collapsed = view.collapsedColumns.includes(stage);
     const label = kind === "grant" && stage === "won" ? "Approved" : stageLabels[stage];
     return (
     <BoardTransferColumn
       key={stage}
       value={stage}
       data-pipeline-column=""
       aria-label={label}
       className={cn("flex min-h-0 shrink-0 flex-col overflow-hidden rounded-lg bg-[#f0f0f1] transition-colors dark:bg-[#0d0d0f] data-over:bg-accent data-over:ring-2 data-over:ring-inset data-over:ring-primary dark:data-over:bg-accent",
         collapsed ? "w-12 p-2" : "w-80 p-3")}
     >
       <div className={cn("flex shrink-0 items-center gap-2", collapsed ? "flex-col" : "mb-3")}>
         <h2 className="text-sm font-semibold">
           <button type="button" aria-expanded={!collapsed}
             onClick={() => collapsed ? expandColumn(stage) : changeView({collapsedColumns:[...view.collapsedColumns,stage]})}
             className={cn("flex items-center gap-2 rounded hover:text-primary focus-visible:outline-2 focus-visible:outline-ring", collapsed && "py-1 [writing-mode:vertical-rl]")}>
             <span className={`size-2 shrink-0 rounded-full ${stageDot[stage]}`} aria-hidden />
             {label}
             {stage === "won" && <span aria-hidden>🎉</span>}
           </button>
         </h2>
         <span className="text-xs tabular-nums text-muted-foreground" aria-label={`${deals.length} ${kind === "grant" ? "grants" : "deals"}`}>{deals.length}</span>
         <MemberIconButton icon={IconPlus} size="icon-xs" className={collapsed ? "" : "ml-auto"} disabled={busy || !data.canManage}
           label={kind === "grant" ? "Add grant to {stage}" : "Add deal to {stage}"}
           values={{stage:label}}
           onClick={event => addToColumn(stage, event.currentTarget)} />
       </div>
       {!collapsed && <>
       <ScrollArea type="scroll" scrollHideDelay={900} aria-label={`${label} cards`} className="min-h-0 flex-1">
         <ScrollAreaViewport data-pipeline-cards="" tabIndex={0} role="region" aria-label={`${label} cards`} className="h-full w-full overscroll-y-contain rounded-md focus-visible:outline-2 focus-visible:outline-ring">
           <ScrollAreaContent className="flex min-h-full flex-col gap-2 px-0.5 py-1 pr-2">
         {deals.map(deal => {
           return (
           <BoardTransferCard
             key={deal.id}
             value={deal.id}
             movable={canMove(deal.id)}
             render={<Card />}
             data-pipeline-card=""
             data-slot="card"
             role="article"
             aria-label={dealLabel(deal)}
             className="min-w-0 shrink-0 gap-0 rounded-2xl bg-[color-mix(in_oklab,var(--card)_62%,var(--muted))] py-0 ring-foreground/10 transition-[box-shadow,opacity] motion-reduce:transition-none hover:ring-foreground/20 dark:shadow-sm data-movable:touch-pan-y data-movable:cursor-grab data-movable:active:cursor-grabbing data-dragging:opacity-35 focus-visible:outline-2 focus-visible:outline-ring"
           >
             <InlineDealFields
               deal={deal} data={data} members={members} busy={busy || !data.canManage} onSave={save}
               onWonEdit={() => navigate(`/partner-deals?deal=${encodeURIComponent(deal.id)}`)}
               onInvalid={message => notify("Check deal details", message, {variant:"error", href:null})}
               card={{
                 fields:view.collapsedCards ? [] : view.fields,
                 triggerRef:node => { if (node) cardTriggers.current.set(deal.id, node); else cardTriggers.current.delete(deal.id); },
                 onOpen:(view, trigger) => {
                   detailOpener.current = trigger;
                   detailTriggerId.current = deal.id;
                   setInitialView(view);
                   setLatestConflict(null);
                   setSelectedId(deal.id);
                 },
                 onMove:stage => void move(deal,stage),
               }}
             />
           </BoardTransferCard>
           );
         })}
           </ScrollAreaContent>
         </ScrollAreaViewport>
         <ScrollAreaScrollbar orientation="vertical" className="w-1.5 rounded-full opacity-0 transition-opacity duration-300 data-visible:opacity-100 motion-reduce:transition-none">
           <ScrollAreaThumb className="w-full rounded-full bg-muted-foreground/50" />
         </ScrollAreaScrollbar>
       </ScrollArea>
       <div className="shrink-0 pt-4">
         <p aria-label={`${label} cash total`} className="border-t border-border/60 pt-3 text-right text-sm font-medium tabular-nums">
           Value: NOK {formatOreNb(deals.reduce((total, deal) => total + dealCashOre(deal), 0n))}
         </p>
       </div>
       </>}
     </BoardTransferColumn>
     );
   })}
   </ScrollAreaContent>
 </BoardTransfer>
 <ScrollAreaScrollbar orientation="horizontal" className="h-1.5 rounded-full opacity-0 transition-opacity duration-300 data-visible:opacity-100 motion-reduce:transition-none">
   <ScrollAreaThumb className="h-full rounded-full bg-muted-foreground/50" />
 </ScrollAreaScrollbar>
 </ScrollArea>
 <Sheet open={!!selectedDeal} onOpenChange={open => { if (!open) {setSelectedId(null);setLatestConflict(null);} }}>
   <SheetContent onEscapeKeyDown={event => { if (event.target instanceof Element && event.target.closest("[data-inline-deal-editor]")) event.preventDefault(); }} className="gap-0 overflow-hidden data-[side=right]:w-full data-[side=right]:sm:max-w-lg" onCloseAutoFocus={event => { event.preventDefault(); (detailOpener.current?.isConnected ? detailOpener.current : cardTriggers.current.get(detailTriggerId.current ?? ""))?.focus(); }}>
     {selectedDeal && <DealPanel repo={repo} report={report} initialView={initialView} key={selectedDeal.id} deal={selectedDeal} data={data} members={members} busy={busy} onSave={save} onMove={stage => void move(selectedDeal, stage)} stageControlRef={detailStageControl} latestConflict={latestConflict} onDismissConflict={() => setLatestConflict(null)} onWonEdit={() => notify("Review agreement changes", "Changes to a won deal need review.", { variant: "warning", href: null, action: { label: "Open agreement", onClick: () => navigate(`/partner-deals?deal=${encodeURIComponent(selectedDeal.id)}`) } })} onInvalid={message => notify("Check deal details", message, { variant: "error", href: null })} onChanged={async () => { await refresh(); }} />}
   </SheetContent>
 </Sheet>
 {editor===null&&<DealComposer defaultSeasonId={view.seasonId || undefined} defaults={defaults} kind={kind} defaultStage={createStage} data={data} members={members} busy={busy} submitRef={editorSubmit} onReturnFocus={() => { if (!confirmRef.current) {if(busyRef.current)pendingEditorFocus.current=true;else editorOpener.current?.focus();} }} onClose={() => setEditor(undefined)} onSave={createOpportunity} onCreatePartner={createPartner} onInvalid={message => notify("Check deal details", message, { variant: "error", href: null })} />}

 {confirm&&<Dialog open onOpenChange={open=>{if(!open&&!busy){setConfirm(null);setReviewFunding(false);setPendingWonInput(null);}}}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" onCloseAutoFocus={event => { event.preventDefault(); const target = editorSubmit.current ?? detailStageControl.current ?? editorOpener.current ?? cardTriggers.current.get(detailTriggerId.current ?? ""); target?.focus(); }}><DialogHeader><DialogTitle>{confirm.opportunityKind==="grant"?"Confirm grant as approved":"Confirm deal as won"}</DialogTitle><DialogDescription>{confirm.opportunityKind==="grant"?`Confirm that ${confirm.organizationName} has awarded this funding. No invoicing task will be created.`:`Confirm that ${confirm.organizationName} has agreed to this deal. The agreed work and financing will be prepared for the relevant teams.`}</DialogDescription></DialogHeader><div className="grid gap-3 text-sm"><p className="font-medium">{dealLabel(confirm)}</p><div><span className="font-medium">Contributions</span>{confirm.contributions.length?<ul className="mt-1 list-disc pl-5">{confirm.contributions.map((c,i)=><li key={i}>{data.seasons.find(s=>s.id===c.seasonId)?.code??"Season"}: {c.kind}{c.amountOre?` · NOK ${formatOreNb(BigInt(c.amountOre))}`:""}{c.description?` · ${c.description}`:""}</li>)}</ul>:<p className="text-muted-foreground">None recorded</p>}</div><div><span className="font-medium">Deliverables</span>{confirm.deliverables.length?<ul className="mt-1 list-disc pl-5">{confirm.deliverables.map((d,i)=><li key={i}><span>{d.title}</span>{d.description&&<p>{d.description}</p>}<p>Owner: {d.ownerMemberId?(members.find(m=>m.id===d.ownerMemberId)?.name??"Member not available"):"Unassigned"} · Due: {d.dueDate??"Not specified"}</p></li>)}</ul>:<p className="text-muted-foreground">None recorded</p>}</div>{data.canReviewFunding && confirm.contributions.some(c=>c.kind==="cash"&&c.id) && <div className="space-y-4"><Button type="button" variant="outline" onClick={()=>setReviewFunding(!reviewFunding)}>{reviewFunding?"Hide funding review":"Review existing funding"}</Button>{reviewFunding&&confirm.contributions.filter(c=>c.kind==="cash"&&c.id).map(c=><div key={c.id} className="rounded-md border p-3"><p className="mb-3 text-sm font-medium">{data.seasons.find(s=>s.id===c.seasonId)?.code??"Season"}</p><FundingRecovery contributionId={c.id!}/></div>)}</div>}</div><WonBudgetReview key={`${confirm.id}:${confirm.revision}`} deal={confirm} isNew={!!pendingWonInput} busy={busy} onConfirm={()=>void win()} onReviewLatest={()=>void reviewLatest(confirm.id,false)}>{!data.canReviewFunding && confirm.contributions.some(c=>c.kind==="cash"&&c.id) && <Button type="button" variant="outline" disabled={busy} onClick={()=>void requestFinanceReview()}>Request Finance review</Button>}<Button variant="outline" disabled={busy} onClick={()=>{setConfirm(null);setReviewFunding(false);setPendingWonInput(null);}}>Cancel</Button></WonBudgetReview></DialogContent></Dialog>}
 </main>;
}
export default SponsorPipeline;
