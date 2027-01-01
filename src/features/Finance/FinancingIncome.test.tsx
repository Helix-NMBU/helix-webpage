// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { FinancingIncome } from "./FinancingIncome";
import type { IncomeReceipt } from "./income-receipts";
import { funding } from "./budget-dashboard.test-support";
import type { FinancingView } from "./types";

vi.mock("../MemberPlatform/FinanceAccess", () => ({ useFinanceAccess: () => ({}) }));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => vi.fn() }));
const container = document.createElement("div");
let root: ReturnType<typeof createRoot>;
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
it("shows financing without linking to the manual funding editor", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(container); root = createRoot(container);
  const financing: FinancingView = { viewVersion: 1, seasonCode: "S27", parts: [], scenarios: [], funding: [funding("Grant", "2000.00", "2026-11-22")],
    wonIncome: [false, true].map((sent, index) => ({ contributionId: String(index), dealId: String(index), sourceName: sent ? "Invoiced partner" : "New partner", title: "Vehicle partnership", amountNok: "1000.00", fundingId: null, invoiceSent: sent, invoiceSentOn: sent ? "2026-11-21" : null, plannedInvoiceDate: null })) };
  financing.wonIncome!.push({ ...financing.wonIncome![0], contributionId: "grant", opportunityKind: "grant", sourceName: "Grant award" });
  await act(async () => root.render(<MemoryRouter><FinancingIncome financing={financing} /></MemoryRouter>));
  expect(container.querySelector('a[href="/finance/funding"]')).toBeNull();
  expect(container.textContent).toContain("Ready to invoice"); expect(container.textContent).toContain("Awaiting payment"); expect(container.textContent).toContain("Invoice sent");
  expect([...container.querySelectorAll("ul")].map(list => [list.getAttribute("aria-label"), list.children.length])).toEqual([["Deals", 2], ["Grants", 2]]);
  const source = container.querySelector('a[href="/partner-deals?deal=0"]');
  expect(source?.textContent).toBe("Vehicle partnership");
  expect(source?.closest("h4")?.parentElement?.textContent).toBe("Vehicle partnershipNew partner");
  expect(container.querySelector('time[datetime="2026-11-22"]')?.textContent).toBe("22 Nov 2026");
});

it("lists registered payments in their group, keeps voided ones out of the totals and searches every group", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(container); root = createRoot(container);
  const receipt = (id: string, category: IncomeReceipt["category"], voidReason: string | null = null): IncomeReceipt =>
    ({ id, category, source: `Payer ${id}`, amountNok: "100.00", receivedOn: "2026-11-20", method: "vipps", reference: `REF-${id}`, voidReason });
  const receipts = [receipt("void", "sales", "Entered twice"), receipt("hoodie", "sales"), receipt("fee", "membership_dues")];
  const financing: FinancingView = { viewVersion: 1, seasonCode: "S27", parts: [], scenarios: [], funding: [] };
  await act(async () => root.render(<MemoryRouter><FinancingIncome financing={financing} receipts={receipts} seasonCode="S27" /></MemoryRouter>));
  const headings = () => [...container.querySelectorAll("h3")].map(heading => heading.textContent);
  expect(headings()).toEqual(["Deals 0", "Grants 0", "Sales 1NOK 100,00 received", "Member fees 1NOK 100,00 received"]);
  expect(container.querySelector('ul[aria-label="Sales"]')!.textContent).toContain("Entered twice");
  expect([...container.querySelectorAll('button[aria-label^="Actions for"]')].map(button => button.getAttribute("aria-label"))).toEqual(["Actions for Payer hoodie", "Actions for Payer fee"]);

  const sales = container.querySelectorAll<HTMLButtonElement>("h3 button")[2];
  await act(async () => sales.click());
  expect(sales.getAttribute("aria-expanded")).toBe("false");
  const search = container.querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "ref-hoodie");
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(headings()).toEqual(["Sales 1NOK 100,00 received"]);
  expect(container.textContent).toContain("Payer hoodie");
});
it("shows only the total of registered payments without access to the register", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.append(container); root = createRoot(container);
  const financing: FinancingView = { viewVersion: 1, seasonCode: "S27", parts: [], scenarios: [], funding: [], incomeReceipts: { receivedNok: "250.00", receivedByDate: [] } };
  await act(async () => root.render(<MemoryRouter><FinancingIncome financing={financing} /></MemoryRouter>));
  expect(container.textContent).toContain("Other registered paymentsNOK 250,00");
  expect(container.querySelector("button[aria-haspopup]")).toBeNull();
});
