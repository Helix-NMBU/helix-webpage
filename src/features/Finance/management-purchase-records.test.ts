import { describe, expect, it } from "vitest";
import { managementPurchaseRecords, matchesPurchase, sortPurchases } from "./management-purchase-records";
import type { ManagementPurchaseChoices, ManagementPurchaseLine } from "./management-purchase-types";

const line = (id: string, purchaseId: string, values: Partial<ManagementPurchaseLine> = {}): ManagementPurchaseLine => ({
  id, purchaseId, publicRef: `2026-${purchaseId}`, supplierName: "Parts supplier", purchaseDate: "2026-11-01", description: "Steel plates",
  amountNok: "10.00", projectId: null, budgetItemId: null, revision: 0, ...values,
});
const choices: ManagementPurchaseChoices = {
  seasonCode: "S27", items: [], projects: [{ id: "frame", name: "Frame" }, { id: "brakes", name: "Brakes" }],
  purchases: [
    line("1", "0001", { projectId: "frame", amountNok: "100.10" }),
    line("2", "0001", { projectId: "brakes", description: "Bolts", amountNok: "0.95" }),
    line("3", "0002", { supplierName: "Alloy AS", purchaseDate: "2026-12-01", amountNok: "99.00" }),
  ],
  details: [{
    purchaseId: "0001", paymentMethod: "invoice", documentKind: "invoice", documentNumber: "INV-7",
    payment: { status: "unpaid", dueDate: null, paidOn: null },
    invoices: [{ documentId: "d", purchaseId: "0001", purchaseRef: "2026-0001", originalName: "Weld.pdf", backend: "private_storage", transferStatus: "stored", viewerUrl: null }],
  }],
};

describe("management purchase records", () => {
  const records = managementPurchaseRecords(choices);
  it("combines the lines of one purchase", () => {
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({ title: "Steel plates, Bolts", amountNok: "101.05", projects: [{ name: "Frame" }, { name: "Brakes" }], details: { documentNumber: "INV-7" } });
    expect(records[1]).toMatchObject({ projects: [], details: null });
  });
  it.each(["2026-0001", "bolts", "brakes", "inv-7", "weld.pdf"])("finds a purchase by %s", (query) => {
    expect(records.filter((record) => matchesPurchase(record, query)).map(({ id }) => id)).toEqual(["0001"]);
  });
  it("sorts amounts by value and dates chronologically", () => {
    const ids = (key: "amount" | "date" | "supplier", descending: boolean) => sortPurchases(records, { key, descending }).map(({ id }) => id);
    expect(ids("amount", true)).toEqual(["0001", "0002"]);
    expect(ids("date", true)).toEqual(["0002", "0001"]);
    expect(ids("supplier", false)).toEqual(["0002", "0001"]);
  });
});
