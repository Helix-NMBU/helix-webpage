// @vitest-environment happy-dom
import { MemoryRouter } from "react-router-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { FinanceReviews } from "./FinanceReviews";
import type { FinanceReviewRepository } from "./repository";
const notify=vi.fn();
vi.mock("../MemberPlatform/MemberNotifications",()=>({useNotify:()=>notify}));
const candidate={id:"fund",revision:4,reference:"F-S27-100",status:"secured",amountOre:"10000",expectedDate:null};
it("keeps a review confirmation on focus until its candidate changes",async()=>{
 const review={id:"review",partner:"Acme",season:"S27",amountOre:"10000",linkedFunding:null,candidates:[candidate]};
 const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([review]),resolve:vi.fn()};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 try {
  await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
  await act(async()=>el.querySelector<HTMLButtonElement>('[role="checkbox"]')!.click());
  await act(async()=>window.dispatchEvent(new Event("focus")));
  expect(el.querySelector('[role="checkbox"]')?.getAttribute("data-state")).toBe("checked");
  vi.mocked(repo.load).mockResolvedValue([{...review,candidates:[{...candidate,revision:5}]}]);
  await act(async()=>window.dispatchEvent(new Event("focus")));
  expect(el.querySelector('[role="checkbox"]')?.getAttribute("data-state")).toBe("unchecked");
 } finally { await act(async()=>root.unmount());el.remove(); }
});
it("lets Finance link only an eligible selected candidate",async()=>{
 const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([{id:"review",partner:"Acme",season:"S27",amountOre:"10000",candidates:[candidate]}]),resolve:vi.fn().mockResolvedValue(undefined)};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 expect(el.textContent).toContain("Acme · S27");
 await act(async()=>[...el.querySelectorAll("button")].find(b=>b.textContent==="Link this record")!.click());
 expect(repo.resolve).toHaveBeenCalledWith("review","link","fund",4,undefined);
 await act(async()=>root.unmount());el.remove();
});
it("requires explicit confirmation for separate funding",async()=>{
 const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([{id:"review",partner:"Acme",season:"S27",amountOre:"10000",candidates:[candidate]}]),resolve:vi.fn().mockResolvedValue(undefined)};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 const approve=[...el.querySelectorAll("button")].find(b=>b.textContent==="Approve separate funding")!;
 expect(approve.disabled).toBe(true);await act(async()=>el.querySelector<HTMLButtonElement>('[role="checkbox"]')!.click());expect(approve.disabled).toBe(false);
 await act(async()=>approve.click());expect(repo.resolve).toHaveBeenCalledWith("review","separate",undefined,undefined,[candidate]);
 await act(async()=>root.unmount());el.remove();
});
it("does not render review data when access is denied",async()=>{
 const repo:FinanceReviewRepository={load:vi.fn().mockRejectedValue(new Error("Access denied")),resolve:vi.fn()};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 expect(el.textContent).not.toContain("Acme");expect(notify).toHaveBeenCalledWith("Could not load Finance reviews","Access denied",expect.objectContaining({variant:"error"}));
 await act(async()=>root.unmount());el.remove();
});

it("lets Finance remove a mismatched linked draft record with its revision",async()=>{
 const linked={id:"old-fund",revision:9,reference:"F-S27-200",status:"secured",amountOre:"25000"};
 const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([{id:"review",partner:"Acme",season:"S27",amountOre:"10000",candidates:[],linkedFunding:linked}]),resolve:vi.fn().mockResolvedValue(undefined)};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 expect(el.textContent).toContain("F-S27-200");
 await act(async()=>[...el.querySelectorAll("button")].find(b=>b.textContent==="Remove mismatched link")!.click());
 expect(repo.resolve).toHaveBeenCalledWith("review","unlink","old-fund",9,undefined);
 await act(async()=>root.unmount());el.remove();
});

it("lets Finance verify corrected won-deal funding without unlinking it",async()=>{
 const linked={id:"fund",revision:10,reference:"F-S27-300",status:"secured",amountOre:"10000",matchesAgreement:true,canUnlink:false};
 const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([{id:"review",partner:"Acme",season:"S27",amountOre:"10000",candidates:[],linkedFunding:linked}]),resolve:vi.fn().mockResolvedValue(undefined)};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 expect(el.textContent).not.toContain("Remove mismatched link");
 await act(async()=>[...el.querySelectorAll("button")].find(b=>b.textContent==="Confirm corrected funding")!.click());
 expect(repo.resolve).toHaveBeenCalledWith("review","verified","fund",10,undefined);
 await act(async()=>root.unmount());el.remove();
});

it("directs Finance to correct an active won-deal record instead of unlinking it",async()=>{
 const linked={id:"fund",revision:10,reference:"F-S27-300",status:"secured",amountOre:"20000",matchesAgreement:false,canUnlink:false};
 const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([{id:"review",partner:"Acme",season:"S27",amountOre:"10000",candidates:[],linkedFunding:linked}]),resolve:vi.fn()};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 const {MemoryRouter}=await import("react-router-dom");
 await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 expect(el.textContent).toContain("Correct the existing record");expect(el.querySelector('a[href="/finance/funding"]')).not.toBeNull();
 expect(el.textContent).not.toContain("Remove mismatched link");
 await act(async()=>root.unmount());el.remove();
});

it("keeps manually reviewed funding linked and offers correction in Financing",async()=>{
 const linked={id:"fund",revision:10,reference:"F-S27-300",status:"received",amountOre:"9000",matchesAgreement:false,canUnlink:false};
 const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([{id:"review",manualFunding:true,partner:"Acme",season:"S27",amountOre:"15000",candidates:[],linkedFunding:linked}]),resolve:vi.fn()};
 const {MemoryRouter}=await import("react-router-dom");const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 expect(el.querySelector('a[href="/finance/funding"]')).not.toBeNull();expect(el.textContent).not.toContain("Remove mismatched link");expect(el.textContent).not.toContain("Approve separate funding");
 await act(async()=>root.unmount());el.remove();
});
it("lets Finance restore the original manual funding link without requiring the later agreement amount",async()=>{
 const original={...candidate,amountOre:"9000",status:"received"};const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([{id:"review",manualFunding:true,partner:"Acme",season:"S27",amountOre:"15000",candidates:[original],linkedFunding:null}]),resolve:vi.fn().mockResolvedValue(undefined)};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 await act(async()=>[...el.querySelectorAll("button")].find(b=>b.textContent==="Link this record")!.click());expect(repo.resolve).toHaveBeenCalledWith("review","link","fund",4,undefined);
 await act(async()=>root.unmount());el.remove();
});

it("guides Finance to find the original record when the manual link is missing",async()=>{
 const repo:FinanceReviewRepository={load:vi.fn().mockResolvedValue([{id:"review",manualFunding:true,partner:"Acme",season:"S27",amountOre:"15000",candidates:[],linkedFunding:null}]),resolve:vi.fn()};
 const {MemoryRouter}=await import("react-router-dom");const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><FinanceReviews repository={repo}/></MemoryRouter>));
 expect(el.textContent).toContain("Find or restore the original funding record");expect(el.querySelector('a[href="/finance/funding"]')).not.toBeNull();expect(el.textContent).not.toContain("Approve separate funding");
 await act(async()=>root.unmount());el.remove();
});
