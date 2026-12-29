import { ReviewCardsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { Link, useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Button } from "@libs/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@libs/components/ui/card";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useMemberAccount } from "../MemberPlatform/MemberAccountContext";
import { financeReviewRepository, type FinanceReview, type FinanceReviewRepository } from "./repository";
import { formatNok } from "../Finance/money";
import { dateLabel } from "../MemberPlatform/dates";

function reviewFingerprint(item: FinanceReview) {
 return JSON.stringify([item.partner, item.season, item.amountOre, item.manualFunding, item.linkedFunding,
   [...item.candidates].sort((a, b) => a.id.localeCompare(b.id))]);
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
 async function resolve(item: FinanceReview, mode: "link" | "unlink" | "separate" | "verified", fundingId?: string, revision?: number) {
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
 {visibleItems?.map(item=><Card key={item.id} data-review-id={item.id} tabIndex={-1} role="region" aria-label={`${item.partner} · ${item.season}`} className="scroll-mt-4 focus-visible:outline-2 focus-visible:outline-ring"><CardHeader><CardTitle>{item.partner} · {item.season}</CardTitle></CardHeader><CardContent className="space-y-4"><p>Agreed cash: {formatNok(BigInt(item.amountOre))}</p>{item.linkedFunding && <div className="space-y-2 rounded-md border p-3"><p>Linked record: {item.linkedFunding.reference} · {item.linkedFunding.status} · {formatNok(BigInt(item.linkedFunding.amountOre))}</p>{item.linkedFunding.matchesAgreement ? <Button type="button" variant="outline" disabled={busy} onClick={()=>void resolve(item,"verified",item.linkedFunding!.id,item.linkedFunding!.revision)}>{item.manualFunding?"Confirm reviewed funding":"Confirm corrected funding"}</Button> : item.linkedFunding.canUnlink===false ? <p>Correct the existing record in <Link to="/finance/funding" className="underline">Financing</Link>, then return here.</p> : <Button type="button" variant="outline" disabled={busy} onClick={()=>void resolve(item,"unlink",item.linkedFunding!.id,item.linkedFunding!.revision)}>Remove mismatched link</Button>}</div>}<ul className="space-y-2">{item.candidates.map(c=><li className="rounded-md border p-3" key={c.id}><p>{c.reference} · {c.status} · {formatNok(BigInt(c.amountOre))}</p>{c.expectedDate&&<p>Expected payment: {dateLabel(c.expectedDate)}</p>}<Button type="button" variant="outline" disabled={busy||Boolean(item.linkedFunding)||(!item.manualFunding&&c.amountOre!==item.amountOre)||!["secured","received"].includes(c.status)} onClick={()=>void resolve(item,"link",c.id,c.revision)}>Link this record</Button></li>)}</ul>{item.manualFunding&&!item.linkedFunding&&item.candidates.length===0&&<p>Find or restore the original funding record in <Link to="/finance/funding" className="underline">Financing</Link>, then return here.</p>}{!item.manualFunding&&<><label className="flex gap-2 text-sm"><Checkbox checked={approved[item.id] === reviewFingerprint(item)} onCheckedChange={value=>setApproved(previous=>({...previous,[item.id]:value===true ? reviewFingerprint(item) : ""}))}/><span>I reviewed these records and confirm this deal needs separate funding.</span></label><Button type="button" variant="outline" disabled={busy||Boolean(item.linkedFunding)||approved[item.id] !== reviewFingerprint(item)||item.candidates.length===0} onClick={()=>void resolve(item,"separate")}>Approve separate funding</Button></>}</CardContent></Card>)}
 </main>;
}
export default FinanceReviews;
