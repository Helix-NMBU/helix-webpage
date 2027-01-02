// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { CvRequestError } from "../MemberCV/repository";
import { WonDeals } from "./WonDeals";
import type { WonDeal } from "./agreements-repository";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { addDays, osloDate } from "../ProjectManagement/model";
const notify = vi.fn();
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); });
async function section(el: HTMLElement, name: string) { await act(async () => el.querySelector<HTMLButtonElement>(`[role="tab"][data-slot="tabs-trigger"][id$="trigger-${name}"]`)!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))); }
vi.mock("../MemberCV/session",()=>({memberSessionToken:async()=>"test-token"}));
vi.mock("../MemberPlatform/MemberNotifications",()=>({ useNotify: () => notify }));
const access = vi.hoisted(() => ({ financeReviews: false }));
vi.mock("../MemberPlatform/MemberFeatureAccess",async original=>({...await original<typeof import("../MemberPlatform/MemberFeatureAccess")>(),useMemberFeatureAccess:()=>({member:{sponsorPages:access}})}));
it("shows agreed contributions and work, but only links authorized tasks",async()=>{
 const item:WonDeal={ id:'1',title:'Partnership',organizationName:'Acme',startsOn:'2026-08-01',endsOn:'2027-07-31',contactName:'Pat',contactEmail:'pat@example.test',agreementLink:'https://example.test/agreement',contributions:[{id:'c',seasonId:'s',seasonCode:'S27',seasonName:'Season 27',kind:'cash',description:'Cash contribution',amountOre:'125000',invoiceDate:'2026-11-01'},{id:'p',seasonId:'s',seasonCode:'S27',seasonName:'Season 27',kind:'product',description:'Parts',amountOre:'2000',invoiceDate:null}],deliverables:[{id:'d',title:'Logo on car',description:'Side panel',dueDate:'2026-12-01'}],tasks:[{id:'visible',title:'Logo task',status:'todo',kind:'marketing',deliverableId:'d',seasonId:null,contributionId:null,canOpen:true},{id:'private',title:'Invoice task',status:'in_progress',kind:'invoice',deliverableId:null,seasonId:'s',contributionId:'c',canOpen:false}]};
 const el=document.createElement('div'); document.body.append(el); const root=createRoot(el);
 const loadShared=vi.fn().mockResolvedValue({deals:[item]});
 await act(async()=>{root.render(<MemoryRouter><TooltipProvider><WonDeals loadShared={loadShared}/></TooltipProvider></MemoryRouter>)});
 expect(el.textContent).toContain('Acme');
 expect([...el.querySelectorAll('th')].map(th=>th.textContent)).not.toContain('Agreement status');
 expect(el.querySelector('a[aria-label="View agreement for Acme: Partnership"]')?.getAttribute('href')).toBe('/?deal=1');
 expect(el.querySelector(".people-directory-heading")?.textContent).toBe("Agreements1");
 const button=el.querySelector<HTMLAnchorElement>('a[aria-label="View agreement for Acme: Partnership"]')!;
 await act(async()=>button.click());
 expect(el.textContent).toContain('NOK 1\u00a0250,00');

 expect(el.textContent).toContain('Logo on car');
 expect(el.querySelector('a[href="/tasks/visible"]')).not.toBeNull();
 expect(el.querySelector('a[href="/tasks/private"]')).toBeNull();
 await section(el, "contributions");
 expect(el.textContent).toContain('Estimated value: NOK 20,00');
 await section(el, "tasks");
 expect(el.textContent).toContain('Invoice task');
 expect(el.querySelector('a[href="/tasks/private"]')).toBeNull();
 await act(async()=>root.unmount()); el.remove();
});

it("opens an authorized agreement from a task backlink query",async()=>{
 const item:WonDeal={id:"deal-1",title:"Chosen deal",organizationName:"Partner",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",contributions:[],deliverables:[],tasks:[]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>{root.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal-1"]}><WonDeals loadShared={async()=>({deals:[item]})}/></MemoryRouter>);});
 expect(el.querySelector("h1")?.textContent).toBe("Partner");
 expect(el.textContent).toContain("Chosen deal");
 expect(el.textContent).toContain("Back to agreements");
 await act(async()=>root.unmount());el.remove();
});


it("shows a planned invoice for a later season only when no task exists",async()=>{
 const item:WonDeal={id:"deal",title:"Agreement",organizationName:"Partner",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",contributions:[{id:"s27",seasonId:"a",seasonCode:"S27",seasonName:"S27",kind:"cash",description:"",amountOre:"10000",invoiceDate:"2026-11-01"},{id:"s28",seasonId:"b",seasonCode:"S28",seasonName:"S28",kind:"cash",description:"",amountOre:"20000",invoiceDate:"2027-11-01"}],deliverables:[],tasks:[{id:"t",title:"Invoice Partner",status:"todo",kind:"invoice",deliverableId:null,seasonId:"a",contributionId:"s27",canOpen:true}]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>{root.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal"]}><WonDeals loadShared={async()=>({deals:[item]})}/></MemoryRouter>)});
 await section(el, "tasks");
 expect(el.textContent).toContain("Invoice Partner · S28");
 expect(el.textContent).toContain("Planned · NOK 200,00");
 expect(el.textContent).not.toContain("Invoice Partner · S27");
 await act(async()=>root.unmount());el.remove();
});

it("lets Business request a limited Finance review for a mismatched won deal",async()=>{
 const item:WonDeal={id:"deal-review",revision:3,title:"Agreement",organizationName:"Partner",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",contributions:[{id:"cash",seasonId:"a",seasonCode:"S27",seasonName:"S27",kind:"cash",description:"",amountOre:"10000",invoiceDate:"2026-11-01",fundingNeedsReview:true}],deliverables:[],tasks:[]};
 const request=vi.fn().mockResolvedValue({ok:true,json:async()=>({count:1})});vi.stubGlobal("fetch",request);
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal-review"]}><WonDeals loadShared={async()=>({deals:[item],canManage:true})}/></MemoryRouter>));
 const btn=[...el.querySelectorAll("button")].find(b=>b.textContent==="Request Finance review")!;expect(btn).toBeDefined();
 await act(async()=>btn.click());
 expect(request).toHaveBeenCalledWith("/api/partner-deals",expect.objectContaining({method:"POST",body:JSON.stringify({action:"requestFinanceReview",dealId:"deal-review",expectedRevision:3})}));
 await act(async()=>root.unmount());el.remove();vi.unstubAllGlobals();
});

it("labels pending reopening accurately and does not claim an expired agreement is active",async()=>{
 const base:WonDeal={id:"deal",title:"Agreement",organizationName:"Partner",startsOn:"2020-01-01",endsOn:"2021-01-01",contactName:"",contactEmail:"",agreementLink:"",contributions:[],deliverables:[],tasks:[]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal"]}><WonDeals loadShared={async()=>({deals:[base]})}/></MemoryRouter>));
 expect(el.textContent).not.toContain("Active");await act(async()=>root.unmount());el.remove();
 const pending:WonDeal={...base,changes:[{id:"change",kind:"reopening",reason:"Renewed",beforeTerms:{title:"Agreement",contactName:"",contactEmail:"",startsOn:base.startsOn,endsOn:base.endsOn,agreementLink:"",cashChanges:[],inKindChanges:[],deliverableChanges:[]},proposedTerms:{},status:"pending",createdAt:"now",resolvedAt:null,resolutionNote:null}]};
 const second=document.createElement("div");document.body.append(second);const secondRoot=createRoot(second);
 await act(async()=>secondRoot.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal"]}><WonDeals loadShared={async()=>({deals:[pending]})}/></MemoryRouter>));
 expect(second.textContent).toContain("Reopening · Review required");expect(second.textContent).not.toContain("Active");
 await act(async()=>secondRoot.unmount());second.remove();
});

it("offers Finance review during cancellation only for a stale manual item",async()=>{
 const base:WonDeal={id:"deal",revision:4,title:"Agreement",organizationName:"Partner",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",cancelledAt:"now",contributions:[{id:"cash",seasonId:"s",seasonCode:"S27",seasonName:"S27",kind:"cash",description:"",amountOre:"10000",invoiceDate:"2027-01-01",fundingNeedsReview:true}],deliverables:[],tasks:[],changes:[{id:"change",kind:"cancellation",reason:"Ended",beforeTerms:{title:"Agreement",contactName:"",contactEmail:"",startsOn:null,endsOn:null,agreementLink:"",cashChanges:[],inKindChanges:[],deliverableChanges:[]},proposedTerms:{},status:"pending",createdAt:"now",resolvedAt:null,resolutionNote:null}]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal"]}><WonDeals loadShared={async()=>({deals:[base],canManage:true})}/></MemoryRouter>));
 await section(el, "changes");
 expect(el.textContent).not.toContain("Request Finance review");await act(async()=>root.unmount());el.remove();
 const second=document.createElement("div");document.body.append(second);const secondRoot=createRoot(second);const manual={...base,contributions:[{...base.contributions[0],manualHandling:true,manualFinanceReviewed:false}]};
 await act(async()=>secondRoot.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal"]}><WonDeals loadShared={async()=>({deals:[manual],canManage:true})}/></MemoryRouter>));
 await section(second, "changes");
 expect(second.textContent).toContain("Request Finance review");expect(second.textContent).not.toContain("Record manual funding review");await act(async()=>secondRoot.unmount());second.remove();
});

it("summarizes current contributions across seasons and preserves unvalued items",async()=>{
 const item:WonDeal={id:"one",title:"Parts deal",organizationName:"Partner",sponsorLevel:"silver",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",contributions:[
  {id:"a",seasonCode:"S27",seasonName:"S27",kind:"cash",description:"",amountOre:"10000",invoiceDate:null},
  {id:"b",seasonCode:"S28",seasonName:"S28",kind:"cash",description:"",amountOre:"20000",invoiceDate:null},
  {id:"c",seasonCode:"S28",seasonName:"S28",kind:"product",description:"",amountOre:"5000",invoiceDate:null},
  {id:"d",seasonCode:"S28",seasonName:"S28",kind:"service",description:"",amountOre:null,invoiceDate:null},
  {id:"e",seasonCode:"S26",seasonName:"S26",kind:"cash",description:"",amountOre:"90000",invoiceDate:null,retiredAt:"2026-01-01"}],deliverables:[],tasks:[]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><TooltipProvider><WonDeals loadShared={async()=>({deals:[item]})}/></TooltipProvider></MemoryRouter>));
 const table=el.querySelector('table[aria-label="Partner agreements"]')!;
 expect(table.textContent).toContain("S27, S28");expect(table.textContent).toContain("Silver");expect(table.textContent).toContain("NOK 300,00");expect(table.textContent).toContain("NOK 50,00 + unvalued");expect(table.textContent).not.toContain("S26");
 await act(async()=>root.unmount());el.remove();
});

it("derives deliverable progress from linked marketing tasks, excluding retired work and invoices",async()=>{
 const item:WonDeal={id:"progress",title:"Partnership",organizationName:"Partner",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",contributions:[],deliverables:[{id:"a",title:"First",description:"",dueDate:null},{id:"b",title:"Second",description:"",dueDate:null},{id:"old",title:"Retired",description:"",dueDate:null,retiredAt:"now"}],tasks:[{id:"t1",title:"First task",status:"done",kind:"marketing",deliverableId:"a",seasonId:null,contributionId:null,canOpen:true},{id:"t2",title:"Second task",status:"blocked",kind:"marketing",deliverableId:"b",seasonId:null,contributionId:null,canOpen:false},{id:"invoice",title:"Invoice",status:"done",kind:"invoice",deliverableId:null,seasonId:null,contributionId:null,canOpen:true}]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async()=>root.render(<MemoryRouter><TooltipProvider><WonDeals loadShared={async()=>({deals:[item]})}/></TooltipProvider></MemoryRouter>));
 const row=el.querySelector("tbody tr")!;expect(row.textContent).toContain("1 / 2");expect(row.textContent).toContain("Blocked");expect(row.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("50");
 await act(async()=>el.querySelector<HTMLAnchorElement>('a[aria-label="View agreement for Partner: Partnership"]')!.click());
 expect(el.textContent).toContain("1 of 2 complete");expect(el.textContent).toContain("Second task · Blocked");expect(el.querySelector('a[href="/tasks/t2"]')).toBeNull();
 await act(async()=>root.unmount());el.remove();
});

it("shows missing tier benefits separately from real task progress and keeps retired benefits out of the total", async () => {
 const item: WonDeal = {id:"tier",title:"S27 package",organizationName:"Partner",sponsorLevel:"silver",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",contributions:[{id:"cash",seasonCode:"S27",seasonName:"Season 2027",kind:"cash",description:"",amountOre:"10000",invoiceDate:null}],deliverables:[{id:"logo",title:"Logo on car and website",description:"Agreed placement",dueDate:null},{id:"retired",title:"CV bank access",description:"Removed by agreement",dueDate:null,retiredAt:"2026-11-01"}],tasks:[{id:"task",title:"Install logo",status:"done",kind:"marketing",deliverableId:"logo",seasonId:null,contributionId:null,canOpen:true}]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async () => root.render(<MemoryRouter initialEntries={["/partner-deals?deal=tier"]}><WonDeals loadShared={async () => ({deals:[item]})}/></MemoryRouter>));
 expect(el.textContent).toContain("1 of 7 complete");
 expect(el.textContent).toContain("S27 tier checklist");
 const rows=[...el.querySelectorAll("li")];
 expect(rows.find(row => row.textContent?.includes("LinkedIn partnership post"))?.textContent).toContain("Not recorded");
 expect(rows.find(row => row.textContent?.includes("Logo on car and website"))?.textContent).toContain("Done");
 expect(el.querySelector('[aria-label="Agreement delivery progress"]')?.getAttribute("aria-valuenow")).toBe("14");
 expect(el.querySelector('a[href="/tasks/task"]')).not.toBeNull();
 await act(async () => root.unmount());el.remove();
});


it("shows the primary-season package to a shared viewer without contributions or a season directory", async () => {
 const item: WonDeal = {id:"primary-season",title:"Agreement",organizationName:"Partner",sponsorLevel:"bronze",seasonCode:"S27",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",contributions:[],deliverables:[],tasks:[]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async () => root.render(<MemoryRouter initialEntries={["/partner-deals?deal=primary-season"]}><WonDeals loadShared={async () => ({deals:[item],canManage:false,seasons:[]})}/></MemoryRouter>));
 expect(el.textContent).toContain("0 of 5 complete");
 expect(el.textContent).toContain("Not recorded");
 expect(el.textContent).not.toContain("Manage deliverables");
 expect(el.textContent).not.toContain("CV bank access");
 await act(async () => root.unmount());el.remove();
});

it("keeps grants separate from sponsor packages and planned invoices", async () => {
 const item: WonDeal = {id:"grant",opportunityKind:"grant",title:"Research grant",organizationName:"Foundation",sponsorLevel:"gold",seasonCode:"S27",startsOn:null,endsOn:null,contactName:"",contactEmail:"",agreementLink:"",contributions:[{id:"grant-cash",seasonId:"s27",seasonCode:"S27",seasonName:"Season 2027",kind:"cash",description:"Grant",amountOre:"10000",invoiceDate:null}],deliverables:[],tasks:[]};
 const el=document.createElement("div");document.body.append(el);const root=createRoot(el);
 await act(async () => root.render(<MemoryRouter initialEntries={["/partner-deals?deal=grant"]}><WonDeals loadShared={async () => ({deals:[item]})}/></MemoryRouter>));
 expect(el.textContent).toContain("No deliverables recorded.");
 expect(el.textContent).not.toContain("S27 tier checklist");
 await section(el,"tasks");
 expect(el.textContent).toContain("No tasks recorded.");
 expect(el.textContent).not.toContain("Invoice Foundation");
 await act(async () => root.unmount());el.remove();
});

it("puts agreements that need contact first and keeps the status filter in the address", async () => {
  const today = osloDate();
  const agreement = (name: string, endsOn: string | null): WonDeal => ({ id: name, title: "Partnership", organizationId: name, organizationName: name, startsOn: "2020-01-01", endsOn, contactName: "", contactEmail: "", agreementLink: "", contributions: [], deliverables: [], tasks: [] });
  const deals = [agreement("Active partner", addDays(today, 200)), agreement("Undated partner", null), agreement("Lapsed partner", addDays(today, -3)), agreement("Expiring partner", addDays(today, 45)), { ...agreement("Cancelled partner", addDays(today, 60)), cancelledAt: today }];
  const show = async (address: string) => {
    const el = document.createElement("div"); document.body.append(el); const root = createRoot(el);
    await act(async () => root.render(<MemoryRouter initialEntries={[address]}><TooltipProvider><WonDeals loadShared={async () => ({ deals })} /></TooltipProvider></MemoryRouter>));
    return { el, rows: () => [...el.querySelectorAll("tbody tr")].map(row => [...row.querySelectorAll("td")].slice(1, 3).map(cell => cell.textContent).join(" | ")), close: async () => { await act(async () => root.unmount()); el.remove(); } };
  };
  const all = await show("/partner-deals");
  expect(all.rows()).toEqual([expect.stringMatching(/^Expiring soon \| \d+ \w+ \d{4}$/), expect.stringMatching(/^Expired \| \d+ \w+ \d{4}$/), "Active | Missing", expect.stringMatching(/^Active \| \d/), expect.stringMatching(/^Cancelled \| \d/)]);
  await all.close();
  const filtered = await show("/partner-deals?status=expiring");
  expect(filtered.rows()).toEqual([expect.stringMatching(/^Expiring soon \| \d+ \w+ \d{4}$/)]);
  expect(filtered.el.querySelector("tbody a")?.getAttribute("href")).toContain("status=expiring");
  await act(async () => filtered.el.querySelector<HTMLButtonElement>('button[aria-label="Remove filter for Expiring soon"]')!.click());
  expect(filtered.rows()).toHaveLength(5);
  await filtered.close();
  const missing = await show("/partner-deals?status=no_end_date");
  expect(missing.rows()).toEqual(["Active | Missing"]);
  await missing.close();
});

it("keeps an open amendment through a window refresh but still catches a colleague's change", async () => {
  const item: WonDeal = { id: "deal", revision: 2, title: "Agreement", organizationName: "Partner", startsOn: null, endsOn: null, contactName: "", contactEmail: "", agreementLink: "", contributions: [], deliverables: [], tasks: [] };
  const loadShared = vi.fn().mockResolvedValue({ deals: [item], canManage: true });
  const request = vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ error: "This agreement changed. Reload it before continuing." }) });
  vi.stubGlobal("fetch", request);
  const el = document.createElement("div"); document.body.append(el); const root = createRoot(el);
  await act(async () => root.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal"]}><WonDeals loadShared={loadShared} /></MemoryRouter>));
  await section(el, "changes");
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent === label)!;
  const reason = () => [...document.querySelectorAll("label")].find(node => node.textContent?.startsWith("Reason"))?.querySelector("textarea");
  const focus = () => act(async () => { window.dispatchEvent(new Event("focus")); });
  await act(async () => button("Propose amendment").click());
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(reason()!, "Keep my draft"); reason()!.dispatchEvent(new Event("input", { bubbles: true })); });

  loadShared.mockResolvedValue({ deals: [{ ...item, revision: 3, title: "Changed by a colleague" }], canManage: true });
  await focus();
  expect(reason()?.value).toBe("Keep my draft");
  loadShared.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await focus();
  expect(reason()?.value).toBe("Keep my draft");
  await act(async () => button("Save proposed amendment").click());
  expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({ expectedRevision: 2, reason: "Keep my draft" });
  expect(reason()?.value).toBe("Keep my draft");

  loadShared.mockRejectedValueOnce(new CvRequestError("You do not have access to partner agreements.", 403));
  await focus();
  expect(reason()).toBeUndefined();
  expect(document.body.textContent).not.toContain("Partner");
  await act(async () => root.unmount()); el.remove(); vi.unstubAllGlobals();
});

it.each([
  { pending: true, reviewer: true, text: "Open funding reviews", href: "/finance/sponsor-reviews" },
  { pending: true, reviewer: false, text: "Finance is reviewing it.", href: null },
  { pending: false, reviewer: true, text: "Ask Finance to review the funding record.", href: null },
])("explains funding that needs review (pending $pending, reviewer $reviewer)", async ({ pending, reviewer, text, href }) => {
  access.financeReviews = reviewer;
  const item: WonDeal = { id: "deal", title: "Agreement", organizationName: "Partner", startsOn: null, endsOn: null, contactName: "", contactEmail: "", agreementLink: "", contributions: [{ id: "cash", seasonId: "s", seasonCode: "S27", seasonName: "S27", kind: "cash", description: "", amountOre: "10000", invoiceDate: null, fundingNeedsReview: true }], deliverables: [], tasks: [], financeReviews: pending ? [{ contributionId: "cash", status: "pending" }] : [] };
  const el = document.createElement("div"); document.body.append(el); const root = createRoot(el);
  await act(async () => root.render(<MemoryRouter initialEntries={["/partner-deals?deal=deal"]}><WonDeals loadShared={async () => ({ deals: [item] })} /></MemoryRouter>));
  await section(el, "contributions");
  expect(el.textContent).toContain(text);
  expect(el.querySelector('a[href^="/finance"]')?.getAttribute("href") ?? null).toBe(href);
  await act(async () => root.unmount()); el.remove(); access.financeReviews = false;
});
