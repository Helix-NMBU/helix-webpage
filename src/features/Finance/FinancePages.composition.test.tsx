// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { FinanceEntry } from "./FinancePages";

const mocks = vi.hoisted(() => ({ session: {} as Record<string, unknown>, loadPage: vi.fn(), notify: vi.fn() }));
vi.mock("../MemberPlatform/FinanceAccess", () => ({
  FinanceGate: ({ children }: { children: React.ReactNode }) => children,
  useFinanceAccess: () => mocks.session,
}));
vi.mock("./use-budget-review-signals", () => ({useBudgetReviewSignals: () => ({enabled:false,loading:false,data:null})}));
vi.mock("./DepartmentBudgetsPanel", () => ({ DepartmentBudgetsPanel: () => <h2>Department budget submissions</h2> }));
vi.mock("./ProjectBudgetsPanel", () => ({ ProjectBudgetsPanel: () => <h2>Project budgets</h2> }));
vi.mock("./BudgetsPage", () => ({ BudgetsBoard: () => <p>Season budget entries</p> }));
vi.mock("./SpendingPurchases", () => ({ SpendingPurchases: () => <div>Registered purchase cards</div> }));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => mocks.notify }));
const container = document.createElement("div");
let root: ReturnType<typeof createRoot>;
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); mocks.loadPage.mockReset(); });

it.each([false, true])("keeps the budget chart and department cards without the financing section, financing access %s", async financing => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(container); root = createRoot(container);
  mocks.session = {
    access: "allowed", capabilities: { financing }, profiles: [], viewVersion: 1,
    budgets: { viewVersion: 1, budgetStatus: "approved", departments: [] }, financing: null,
    loadPage: mocks.loadPage,
  };
  await act(async () => root.render(<MemoryRouter><FinanceEntry page="budgets" /></MemoryRouter>));
  expect(container.querySelector("h1")?.textContent).toBe("Budgets");
  expect(container.textContent).toContain("Department budgets");
  expect(container.textContent).not.toContain("Review department budgets and plan project costs.");
  expect(container.textContent).not.toContain("Department budget submissions");
  expect(container.textContent).not.toContain("Funding records and bank balance");
  expect(container.textContent).not.toContain("Season budget");
  expect([...container.querySelectorAll("h2")].some(heading=>heading.textContent==="Financing")).toBe(false);
  expect(mocks.loadPage.mock.calls).toEqual(financing ? [["financing"]] : []);
  expect(container.querySelector('[aria-label="Finance sections"]')).toBeNull();
});

it.each([false, true])("shows financing on Income & Spend only with financing access %s", async financing => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(container); root = createRoot(container);
  mocks.session = {
    access: "allowed", capabilities: {financing,purchaseRegister:true}, profiles: [],viewVersion:1,
    overview:{viewVersion:1,budgetStatus:"approved",departments:[],publicEarmarks:[]},financing:null,
    purchases:{viewVersion:1,register:[{status:"registered",totalNok:"100.25",unpaid:false},{status:"registered",totalNok:"250.50",unpaid:true}]},
    loadPage:mocks.loadPage,
  };
  await act(async()=>root.render(<MemoryRouter><FinanceEntry page="overview"/></MemoryRouter>));
  expect(container.querySelector("h1")?.textContent).toBe("Income & Spend");
  expect(container.textContent).toContain("Registered purchase cards");
  expect([...container.querySelectorAll("h2")].some(heading=>heading.textContent==="Financing")).toBe(financing);
  expect(mocks.loadPage.mock.calls).toEqual(financing ? [["financing"]] : []);
  const summary=container.querySelector('[aria-label="Season income and spend"]')!;
  expect(summary.previousElementSibling).toBe(container.querySelector("h1"));
  const spend=summary.querySelector('[aria-labelledby="season-spend-summary-title"]')!;
  expect([...spend.querySelectorAll("dt")].map(row=>row.firstChild?.textContent)).toEqual(["Paid","Unpaid","Total"]);
  expect([...spend.querySelectorAll("dd")].map(row=>row.textContent)).toEqual(["NOK 100,25","NOK 250,50","NOK 350,75"]);
  expect(Boolean(summary.querySelector('[aria-labelledby="season-income-summary-title"]'))).toBe(financing);
  expect(Boolean(summary.querySelector('[aria-label="Loading season income totals"]'))).toBe(financing);
});

it("shows Season Income for an authorized income-only reader without requesting or exposing the purchase register", async()=>{
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  document.body.append(container);root=createRoot(container);
  mocks.session={access:"allowed",capabilities:{financing:true,purchaseRegister:false},profiles:[],viewVersion:1,overview:{viewVersion:1,budgetStatus:"absent",departments:[],publicEarmarks:[]},financing:{viewVersion:1,funding:[{id:"received",sourceName:"Grant",fundingType:"grant",status:"received",amountNok:"900.25",receivedDate:"2026-11-24"}],wonIncome:[],parts:[],scenarios:[]},loadPage:mocks.loadPage};
  await act(async()=>root.render(<MemoryRouter><FinanceEntry page="overview"/></MemoryRouter>));
  const summary=container.querySelector('[aria-label="Season income and spend"]')!;
  expect(summary.textContent).toContain("Season Income");
  expect([...summary.querySelectorAll("dd")].map(row=>row.textContent)).toEqual(["NOK 900,25","NOK 0,00","NOK 900,25"]);
  expect(summary.textContent).not.toContain("Season Spend");
  expect(container.textContent).not.toContain("Registered purchase cards");
  expect(mocks.loadPage).not.toHaveBeenCalledWith("purchases");
});

it.each([false, true])("limits the income register and source details to Finance access %s", async purchaseRegister => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(container);
  root = createRoot(container);
  mocks.session = {
    access: "allowed", capabilities: { financing: true, purchaseRegister }, profiles: [], viewVersion: 1,
    financing: { viewVersion: 1, seasonCode: "S27", funding: [], parts: [], scenarios: [], incomeReceipts: {
      receivedNok: "120.00", receivedByDate: [{ receivedDate: "2026-11-20", amountNok: "120.00" }],
      records: [{ id: "124", category: "membership_dues", source: "Member payment batch", amountNok: "120.00",
        receivedOn: "2026-11-20", method: "bank_transfer", reference: "BANK-1", voidReason: null }],
    } },
    loadPage: mocks.loadPage,
  };
  await act(async () => root.render(<MemoryRouter><FinanceEntry page="overview" /></MemoryRouter>));
  expect(container.querySelector('[aria-labelledby="season-income-summary-title"]')?.textContent).toContain("NOK 120,00");
  expect(container.textContent?.includes("Member payment batch")).toBe(purchaseRegister);
  expect([...container.querySelectorAll("button")].some(button => button.textContent === "Register income")).toBe(purchaseRegister);
});

it("restricts bank editing to the mutation capability and removes an open draft on revocation", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(container);
  root = createRoot(container);
  const bankSnapshot = vi.fn(async () => ({ amountNok: "0.00", asOfDate: "2026-10-29", revision: 1 }));
  const setFormDirty = vi.fn();
  const render = async (canWrite: boolean) => {
    mocks.session = {
      access: "allowed", capabilities: { financing: true, draftBudgetItems: canWrite }, profiles: [], viewVersion: 1,
      overview: { viewVersion: 1, budgetStatus: "absent", departments: [], publicEarmarks: [] },
      loadPage: mocks.loadPage, bankSnapshot, setFormDirty,
    };
    await act(async () => root.render(<MemoryRouter><FinanceEntry page="overview" /></MemoryRouter>));
  };
  await render(false);
  expect(bankSnapshot).not.toHaveBeenCalled();
  expect(container.textContent).not.toContain("Update balance");
  await render(true);
  expect(container.textContent).toContain("NOK 0,00");
  await act(async () => [...container.querySelectorAll("button")].find(button => button.textContent === "Update balance")!.click());
  expect(container.querySelector("#bank-amount")).toBe(document.activeElement);
  await render(false);
  expect(container.querySelector("#bank-amount")).toBeNull();
  expect(container.textContent).not.toContain("Combined bank balance");
  expect(setFormDirty).toHaveBeenLastCalledWith("bank-snapshot", false);
});
