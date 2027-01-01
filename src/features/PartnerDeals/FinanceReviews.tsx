import { ReviewCardsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { Link, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Button } from "@libs/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@libs/components/ui/card";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useMemberAccount } from "../MemberPlatform/MemberAccountContext";
import { financeReviewRepository, type FinanceReview, type FinanceReviewRepository } from "./repository";
import { fundingStatusLabel } from "../Finance/funding";
import type { FundingStatus } from "../Finance/types";
import { formatNok } from "../Finance/money";
import { dateLabel } from "../MemberPlatform/dates";

function reviewFingerprint(item: FinanceReview) {
 return JSON.stringify([item.partner, item.season, item.amountOre, item.manualFunding, item.linkedFunding,
   [...item.candidates].sort((a, b) => a.id.localeCompare(b.id))]);
}

function statusLabel(item: FinanceReview, status: string) {
 return fundingStatusLabel(status as FundingStatus, item.opportunityKind === "grant" ? "grant" : "sponsor_cash");
}

/** A won agreement may correct a record that has not been paid yet. */
function canAlign(item: FinanceReview, status: string) {
 return Boolean(item.agreed) && !item.manualFunding && ["prospect", "applied", "secured"].includes(status);
}
/** Why a record cannot be linked as it is. */
function linkBlocker(item: FinanceReview, candidate: FinanceReview["candidates"][number]) {
 return [
   !item.manualFunding && candidate.amountOre !== item.amountOre ? "Amount differs" : "",
   ["secured", "received"].includes(candidate.status) ? "" : "Not secured",
 ].filter(Boolean).join(" · ");
}

export function FinanceReviews({repository}:{repository?:FinanceReviewRepository}) {
 const account = useMemberAccount();
 const [params] = useSearchParams();
 const selectedReview = params.get("review");
 const main = useRef<HTMLElement>(null);
 const revealed = useRef("");
 const repo = useMemo(() => repository ?? financeReviewRepository(), [repository, account?.email]);
 const notify = useNotify();
 const generation = useRef(0);
 const active = useRef(false);
 const saving = useRef(false);
 const pending = useRef<Promise<void> | null>(null);
 const current = useRef(account?.email);
 current.current = account?.email;
 const [items, setItems] = useState<FinanceReview[] | null>(null);
 const [itemsOwner, setItemsOwner] = useState<string | undefined>(undefined);
 const [busy, setBusy] = useState(false);
 const [loading, setLoading] = useState(true);
 // A confirmation applies to the exact terms and candidate revisions reviewed.
 const [approved, setApproved] = useState<Record<string, string>>({});
 const load = useCallback((): Promise<void> => {
   const email = account?.email;
   if (!active.current || email !== current.current) return Promise.resolve();
   if (pending.current) return pending.current;
   const id = ++generation.current;
   setLoading(true);
   const run = repo.load().then(next => {
     if (!active.current || id !== generation.current || email !== current.current) return;
     if (!Array.isArray(next)) throw new Error("The review response was incomplete. Reload reviews.");
     setItemsOwner(email);
     setItems(next);
     setApproved(previous => Object.fromEntries(next.flatMap(item =>
       previous[item.id] === reviewFingerprint(item) ? [[item.id, previous[item.id]]] : [])));
   }).catch((error: unknown) => {
     if (!active.current || id !== generation.current || email !== current.current) return;
     const status = error && typeof error === "object" && "status" in error ? error.status : 0;
     if (status === 401 || status === 403) { setItems(null); setApproved({}); }
     notify("Could not load Finance reviews", error instanceof Error ? error.message : "Please try again.", {
       variant: "error", href: null, action: { label: "Try again", onClick: () => void load() },
     });
   }).finally(() => {
     if (pending.current === run) pending.current = null;
     if (active.current && id === generation.current && email === current.current) setLoading(false);
   });
   pending.current = run;
   return run;
 }, [repo, notify, account?.email]);
 useEffect(() => {
   active.current = true;
   setItems(null);
   setApproved({});
   revealed.current = "";
   void load();
   const onFocus = () => { if (!saving.current) void load(); };
   window.addEventListener("focus", onFocus);
   return () => { active.current = false; generation.current++; pending.current = null; window.removeEventListener("focus", onFocus); };
 }, [load]);
 async function resolve(item: FinanceReview, mode: "link" | "unlink" | "separate" | "verified" | "align", fundingId?: string, revision?: number) {
   if (saving.current) return;
   saving.current = true;
   const id = ++generation.current;
   pending.current = null;
   const email = account?.email;
   setBusy(true);
   try {
     await repo.resolve(item.id, mode, fundingId, revision, mode === "separate" ? item.candidates : undefined);
     if (!active.current || id !== generation.current || email !== current.current) return;
     setApproved(previous => { const next = { ...previous }; delete next[item.id]; return next; });
     await load();
   } catch (error) {
     if (active.current && id === generation.current && email === current.current) {
       setApproved({});
       const status = error && typeof error === "object" && "status" in error ? error.status : 0;
       if (status === 401 || status === 403) setItems(null);
       notify("Could not resolve Finance review", error instanceof Error ? error.message : "Please try again.", {
         variant: "error", href: null, action: { label: "Reload reviews", onClick: () => void load() },
       });
     }
   } finally {
     saving.current = false;
     if (active.current && email === current.current) { setBusy(false); setLoading(false); }
   }
 }
 const visibleItems = itemsOwner === account?.email ? items : null;
 useEffect(() => {
   const key = `${account?.email}:${selectedReview}`;
   if (!selectedReview || !visibleItems || revealed.current === key) return;
   const target = Array.from(main.current?.querySelectorAll<HTMLElement>("[data-review-id]") ?? [])
     .find(node => node.dataset.reviewId === selectedReview);
   if (!target) return;
   revealed.current = key;
   target.focus({ preventScroll: true });
   target.scrollIntoView?.({ block: "nearest" });
 }, [selectedReview, visibleItems, account?.email]);
 return <main ref={main} className="mx-auto w-full max-w-4xl space-y-5"><h1 className="sr-only">Sponsor funding reviews</h1>
 {!visibleItems&&loading&&<ReviewCardsSkeleton label="Loading funding reviews" />}
 {visibleItems?.length===0&&<p className="text-sm text-muted-foreground">No reviews are waiting.</p>}
 {visibleItems?.map(item => {
   const grant = item.opportunityKind === "grant";
   const agreed = formatNok(BigInt(item.amountOre));
   const linked = item.linkedFunding;
   const row = (record: { reference: string; status: string; amountOre: string }, note: ReactNode, action: ReactNode) => <>
     <div className="min-w-0 flex-1">
       <p><span className="font-medium">{record.reference}</span><span className="text-muted-foreground"> · {statusLabel(item, record.status)}</span></p>
       {note && <p className="text-xs text-muted-foreground">{note}</p>}
     </div>
     <p className="shrink-0 tabular-nums">{formatNok(BigInt(record.amountOre))}</p>
     {action}
   </>;
   const button = (label: string, disabled: boolean, onClick: () => void) =>
     <Button type="button" size="sm" variant="outline" disabled={busy || disabled} onClick={onClick}>{label}</Button>;
   return <Card key={item.id} data-review-id={item.id} tabIndex={-1} role="region" aria-label={`${item.partner} · ${item.season}`} className="scroll-mt-4 gap-4 focus-visible:outline-2 focus-visible:outline-ring">
     <CardHeader className="flex items-start justify-between gap-4">
       <div>
         <CardTitle>{item.partner}</CardTitle>
         <p className="text-xs text-muted-foreground">{grant ? "Grant" : "Deal"} · {item.season}</p>
       </div>
       <p className="text-right font-medium tabular-nums">{agreed}<span className="block text-xs font-normal text-muted-foreground">{grant ? "Approved" : "Agreed"}</span></p>
     </CardHeader>
     <CardContent className="space-y-3 text-sm">
       {linked && <div className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2">{row(linked,
         linked.matchesAgreement ? "Linked" : linked.canUnlink !== false || canAlign(item, linked.status) ? "Linked · Does not match"
           : <>Correct the existing record in <Link to="/finance/funding" className="underline">Financing</Link>, then return here.</>,
         linked.matchesAgreement ? button(item.manualFunding ? "Confirm reviewed funding" : "Confirm corrected funding", false, () => void resolve(item, "verified", linked.id, linked.revision))
           : canAlign(item, linked.status) ? button(`Update to ${agreed}`, false, () => void resolve(item, "align", linked.id, linked.revision))
             : linked.canUnlink !== false && button("Remove mismatched link", false, () => void resolve(item, "unlink", linked.id, linked.revision)))}</div>}
       {item.candidates.length > 0 && <ul className="divide-y rounded-lg border">{item.candidates.map(record => {
         const blocker = linkBlocker(item, record);
         const align = Boolean(blocker) && canAlign(item, record.status);
         const expected = record.expectedDate ? `Expected payment: ${dateLabel(record.expectedDate)}` : "";
         return <li key={record.id} className="flex flex-wrap items-center gap-3 px-3 py-2">{row(record,
           [align ? `Becomes ${agreed} · Secured` : blocker, expected].filter(Boolean).join(" · "),
           align ? button("Use this record", Boolean(linked), () => void resolve(item, "align", record.id, record.revision))
             : button("Link this record", Boolean(linked) || Boolean(blocker), () => void resolve(item, "link", record.id, record.revision)))}</li>;
       })}</ul>}
       {item.manualFunding && !linked && item.candidates.length === 0 && <p>Find or restore the original funding record in <Link to="/finance/funding" className="underline">Financing</Link>, then return here.</p>}
       {!item.manualFunding && !linked && <div className="flex flex-wrap items-center justify-between gap-3">
         {item.candidates.length > 0
           ? <label className="flex items-center gap-2"><Checkbox checked={approved[item.id] === reviewFingerprint(item)} onCheckedChange={value => setApproved(previous => ({ ...previous, [item.id]: value === true ? reviewFingerprint(item) : "" }))} /><span>None of these is this {grant ? "grant" : "deal"}</span></label>
           : <p className="text-muted-foreground">No matching records.</p>}
         {button("Approve separate funding", item.candidates.length > 0 && approved[item.id] !== reviewFingerprint(item), () => void resolve(item, "separate"))}
       </div>}
     </CardContent>
   </Card>;
 })}
 </main>;
}
export default FinanceReviews;
