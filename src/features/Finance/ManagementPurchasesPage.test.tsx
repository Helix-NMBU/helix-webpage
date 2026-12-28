// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ManagementPurchaseChoices } from "./management-purchase-types";

const mocks = vi.hoisted(() => ({ notify: vi.fn(), load: vi.fn() }));
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => mocks.notify }));
vi.mock("../Workspace/WorkspaceContext", () => ({ useWorkspace: () => ({ data: {}, loading: false }) }));
vi.mock("./purchase-access", () => ({ isManagementMember: () => true }));
vi.mock("./management-purchase-repository", () => ({ managementPurchaseRepository: () => ({ load: mocks.load }) }));
vi.mock("./invoice-repository", () => ({ createInvoiceEvidenceApi: () => ({ open: vi.fn(), retry: vi.fn() }) }));
import { clearMemberSessionState } from "../MemberPlatform/member-session-state";
import ManagementPurchasesPage from "./ManagementPurchasesPage";

const line = { budgetItemId: null, revision: 0 };
const choices: ManagementPurchaseChoices = {
  seasonCode: "S27", items: [], projects: [{ id: "frame", name: "Frame" }],
  purchases: [
    { ...line, id: "1", purchaseId: "a", publicRef: "2026-0001", supplierName: "Alloy AS", purchaseDate: "2026-11-01", description: "Steel plates", amountNok: "1500.00", projectId: "frame" },
    { ...line, id: "2", purchaseId: "b", publicRef: "2026-0002", supplierName: "Boltshop", purchaseDate: "2026-12-01", description: "Bolts", amountNok: "20.00", projectId: null },
  ],
  details: [
    { purchaseId: "a", paymentMethod: "invoice", documentKind: "invoice", documentNumber: "INV-7", payment: { status: "unpaid", dueDate: "2026-12-24", paidOn: null },
      invoices: [{ documentId: "d", purchaseId: "a", purchaseRef: "2026-0001", originalName: "Steel.pdf", backend: "private_storage", transferStatus: "stored", viewerUrl: null }] },
    { purchaseId: "b", paymentMethod: "outlay", documentKind: "receipt", documentNumber: null, payment: { status: "reimbursed", dueDate: null, paidOn: "2026-12-05" }, invoices: [] },
  ],
};
let element: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => {
  clearMemberSessionState();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  mocks.notify.mockReset(); mocks.load.mockReset().mockResolvedValue(choices);
  element = document.createElement("div"); document.body.append(element); root = createRoot(element);
});
afterEach(async () => { await act(async () => root.unmount()); element.remove(); vi.unstubAllGlobals(); });
const show = () => act(async () => root.render(<TooltipProvider><MemoryRouter><ManagementPurchasesPage /></MemoryRouter></TooltipProvider>));
const find = (selector: string, text: string) => [...document.querySelectorAll<HTMLElement>(selector)].find((item) => item.textContent?.trim() === text || item.getAttribute("aria-label") === text)!;
const click = (selector: string, text: string) => act(async () => find(selector, text).click());
const titles = () => [...document.querySelectorAll("tbody button")].map((item) => item.textContent);
async function search(value: string) {
  await act(async () => {
    const field = document.querySelector<HTMLInputElement>('input[aria-label="Search purchases"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("shows newest purchases first and sorts by the selected column", async () => {
  await show();
  expect(titles()).toEqual(["Bolts", "Steel plates"]);
  expect(find("th", "Purchase date").getAttribute("aria-sort")).toBe("descending");
  await click("th button", "Amount");
  expect(titles()).toEqual(["Steel plates", "Bolts"]);
  expect(find("th", "Amount").getAttribute("aria-sort")).toBe("descending");
  await click("th button", "Amount");
  expect(titles()).toEqual(["Bolts", "Steel plates"]);
  expect(document.querySelector("tbody")!.textContent).toContain("1 Dec 2026");
  expect(document.querySelector("tbody")!.textContent).toContain("NOK 1\u00a0500,00");
});
it("searches and filters without losing the way back to every purchase", async () => {
  await show();
  await search("frame");
  expect(titles()).toEqual(["Steel plates"]);
  await search("nothing like this");
  expect(document.querySelector("tbody")!.textContent).toBe("No purchases match your filters or search.");
  await search("");
  await click("button", "Filter purchases");
  await click('[role="option"]', "Payment");
  await click('[role="option"]', "Reimbursed");
  expect(titles()).toEqual(["Bolts"]);
  await click("button", "Remove filter for Reimbursed");
  expect(titles()).toHaveLength(2);
});
it("keeps search, filters and sorting after leaving the page, until the session ends", async () => {
  const leave = () => act(async () => root.render(<p>Elsewhere</p>));
  await show();
  await click("th button", "Amount");
  await click("button", "Filter purchases");
  await click('[role="option"]', "Payment");
  await click('[role="option"]', "Reimbursed");
  await leave(); await show();
  expect(titles()).toEqual(["Bolts"]);
  expect(find("th", "Amount").getAttribute("aria-sort")).toBe("descending");
  // A saved value that no longer exists must not hide every record.
  await click("button", "Remove filter for Reimbursed");
  await click("button", "Filter purchases");
  await click('[role="option"]', "Supplier");
  await click('[role="option"]', "Boltshop");
  await search("steel");
  await leave();
  mocks.load.mockResolvedValue({ ...choices, purchases: choices.purchases.slice(0, 1) });
  await show();
  expect(document.querySelector<HTMLInputElement>('input[aria-label="Search purchases"]')!.value).toBe("steel");
  expect(titles()).toEqual(["Steel plates"]);
  expect(localStorage.length + sessionStorage.length).toBe(0);
  await leave(); clearMemberSessionState(); await show();
  expect(document.querySelector<HTMLInputElement>('input[aria-label="Search purchases"]')!.value).toBe("");
});
it("opens the invoice, project and payment details and returns focus to the row", async () => {
  await show();
  const row = find("tbody button", "Steel plates");
  await act(async () => { row.focus(); row.click(); });
  const sheet = document.querySelector('[role="dialog"]')!;
  for (const text of ["2026-0001", "NOK 1\u00a0500,00", "Unpaid", "Alloy AS", "1 Nov 2026", "24 Dec 2026", "INV-7", "Steel.pdf"]) expect(sheet.textContent).toContain(text);
  expect(sheet.querySelector('a[href="/projects/frame"]')?.textContent).toBe("Frame");
  await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(row);
});
it("still lists purchases when the server does not send payment details", async () => {
  mocks.load.mockResolvedValue({ ...choices, details: undefined });
  await show();
  expect(titles()).toHaveLength(2);
  await click("button", "Filter purchases");
  expect(find('[role="option"]', "Payment")).toBeUndefined();
  await click("tbody button", "Bolts");
  expect(document.querySelector('[role="dialog"]')!.textContent).toContain("No project");
});
it("reports a failed load as an error and offers another try", async () => {
  mocks.load.mockRejectedValueOnce(new Error("offline"));
  await show();
  expect(mocks.notify).toHaveBeenCalledWith("Could not load purchases", "Try again.", { variant: "error", href: null });
  await click("button", "Try again");
  expect(titles()).toHaveLength(2);
});
