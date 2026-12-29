// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { AgreementChanges, type AgreementChange } from "./AgreementChanges";
import { WonDeals } from "./WonDeals";
import type { WonDeal } from "./agreements-repository";

const notify = vi.fn();
const companies = vi.hoisted(() => vi.fn());
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => notify }));
vi.mock("../MemberCV/session", () => ({ memberSessionToken: async () => "test" }));
vi.mock("../Workspace/WorkspaceContext", () => ({ useWorkspace: () => ({ data: { members: [{ id: "alex", name: "Alex Example" }, { id: "kim", name: "Kim Example" }] } }) }));
vi.mock("./agreements-repository", async original => ({ ...await original<typeof import("./agreements-repository")>(), loadAgreementCompanies: companies }));

const deal = { id: "deal", revision: 2, title: "Original", contactName: "", contactEmail: "", startsOn: null, endsOn: null, agreementLink: "", cancelledAt: null, changes: [] as AgreementChange[], contributions: [], deliverables: [],
  organizationId: "old", organizationName: "Old Co", ownerMemberId: "alex", seasonId: "s27", seasonCode: "S27", sponsorLevel: "silver" };
const seasons = [{ id: "s26", code: "S26", status: "closed" }, { id: "s27", code: "S27", status: "active" }];
let cleanup = async () => {};

beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); companies.mockResolvedValue([{ id: "old", name: "Old Co" }, { id: "new", name: "New Co" }]); });
afterEach(async () => { await cleanup(); vi.unstubAllGlobals(); notify.mockReset(); });

async function render(element: React.ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(element));
  cleanup = async () => { await act(async () => root.unmount()); el.remove(); };
}
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find(el => el.textContent === label)!;
const field = (label: string) => document.querySelector<HTMLButtonElement>(`[role="combobox"][aria-label="${label}"]`);
async function choose(label: string, option: string) {
  await act(async () => field(label)!.click());
  const item = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(el => el.textContent === option)!;
  await act(async () => item.click());
}
async function save() {
  const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "change" }) });
  vi.stubGlobal("fetch", request);
  const reason = [...document.querySelectorAll("label")].find(el => el.textContent?.startsWith("Reason"))!.querySelector("textarea")!;
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(reason, "Wrong record"); reason.dispatchEvent(new Event("input", { bubbles: true })); });
  await act(async () => button("Save proposed amendment").click());
  return JSON.parse(request.mock.calls[0][1].body).terms;
}

it("proposes corrected details and never offers a closed season", async () => {
  await render(<AgreementChanges deal={deal} canManage seasons={seasons} onReload={() => {}} />);
  await act(async () => button("Propose amendment").click());
  await act(async () => field("Season")!.click());
  expect([...document.querySelectorAll('[role="option"]')].map(el => el.textContent)).toEqual(["Not set", "S27"]);
  await act(async () => field("Season")!.click());
  await choose("Company", "New Co");
  await choose("Assignee", "Kim Example");
  await choose("Sponsor level", "Not set");
  expect((await save()).details).toEqual({ organizationId: "new", ownerMemberId: "kim", seasonId: "s27", sponsorLevel: null });
});

it("clears the old company's contact, and restores it with the company", async () => {
  await render(<AgreementChanges deal={{ ...deal, contactName: "Pat", contactEmail: "pat@example.test" }} canManage seasons={seasons} onReload={() => {}} />);
  await act(async () => button("Propose amendment").click());
  const email = () => document.querySelector<HTMLInputElement>('input[type="email"]')!.value;
  await choose("Company", "New Co");
  expect(email()).toBe("");
  await choose("Company", "Old Co");
  expect(email()).toBe("pat@example.test");
});

it("leaves details out when they are unchanged, and hides sponsor level for grants", async () => {
  await render(<AgreementChanges deal={{ ...deal, opportunityKind: "grant" }} canManage seasons={seasons} onReload={() => {}} />);
  await act(async () => button("Propose amendment").click());
  expect(field("Sponsor level")).toBeNull();
  expect(await save()).not.toHaveProperty("details");
});

it("keeps the current company and offers a retry when companies do not load", async () => {
  companies.mockRejectedValueOnce(new Error("Offline"));
  await render(<AgreementChanges deal={deal} canManage seasons={seasons} onReload={() => {}} />);
  await act(async () => button("Propose amendment").click());
  expect(field("Company")!.textContent).toBe("Old Co");
  await act(async () => notify.mock.calls[0][2].action.onClick());
  await choose("Company", "New Co");
  expect(field("Company")!.textContent).toBe("New Co");
});

it("shows the names recorded with a correction", async () => {
  const terms = { ...deal, cashChanges: [], inKindChanges: [], deliverableChanges: [] };
  const before = { organizationId: "old", organizationName: "Old Co", ownerMemberId: null, ownerName: null, seasonId: "s27", seasonCode: "S27", sponsorLevel: "silver" };
  await render(<AgreementChanges deal={{ ...deal, changes: [{ id: "c", kind: "amendment", reason: "Wrong record", status: "resolved", createdAt: "now", resolvedAt: "now", resolutionNote: "Checked",
    beforeTerms: { ...terms, details: before }, proposedTerms: { ...terms, details: { ...before, organizationId: "new", organizationName: "New Co", sponsorLevel: "gold" } } }] }} canManage={false} onReload={() => {}} />);
  expect(document.querySelector("dl")!.textContent).toBe("CompanyPrevious: Old CoUpdated: New CoSponsor levelPrevious: SilverUpdated: Gold");
});

it("offers Finance review for closed-season cash until it is requested", async () => {
  const change = { id: "c", kind: "cancellation" as const, reason: "Ended", beforeTerms: { ...deal, cashChanges: [], inKindChanges: [], deliverableChanges: [] }, proposedTerms: {}, status: "pending" as const, createdAt: "now", resolvedAt: null, resolutionNote: null };
  const cash = { id: "cash", seasonId: "s26", seasonCode: "S26", seasonName: "S26", kind: "cash" as const, description: "", amountOre: "10000", invoiceDate: null };
  const agreement: WonDeal = { ...deal, cancelledAt: "now", tasks: [], contributions: [cash], changes: [change] };
  const show = (item: WonDeal) => render(<MemoryRouter initialEntries={["/partner-deals?deal=deal"]}><TooltipProvider><WonDeals loadShared={async () => ({ deals: [item], canManage: true, seasons })} /></TooltipProvider></MemoryRouter>);
  await show(agreement);
  expect(button("Request Finance review")).toBeDefined();
  await cleanup();
  await show({ ...agreement, changes: [{ ...change, manualItems: [{ kind: "cash", itemId: "cash" }] }] });
  expect(button("Request Finance review")).toBeUndefined();
});
