import { loadLocalFinanceViews, loadLocalProjectBudgetFinancials } from './local-finance-read';
import { createLocalProjectBudgetRepository } from "./project-budget-local";
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFinanceApi } from "./repository";
import { createLocalProjectPurchaseRepository } from "./project-purchase-local";
import { loadLocalSeasonFinancialSummary } from "../ProjectManagement/season-financials-local";
import {
  fundingFixture,
  fundingRole,
} from "./funding-application.test-support";
import { osloToday } from "./money";
import type { PurchaseInput } from "./types";
const gates = vi.hoisted(() => ({
  local: true,
  signedIn: true,
  finance: true,
  season: true,
}));
vi.mock("../MemberPlatform/local-mode", () => ({
  isLocalMemberMode: () => gates.local,
  localMemberSignedIn: () => gates.signedIn,
  localMemberAccount: { email: "alex@example.invalid" },
}));
vi.mock("../MemberPlatform/member-access-api", () => ({
  localMemberHasFinancials: () => gates.finance,
  localMemberHasSeasonOverview: () => gates.season,
  localMemberHasPartnerSpace: () => true,
}));
const binding = {
  projectId: "00000000-0000-4000-8000-000000000100",
  responsibleDepartmentId: "00000000-0000-4000-8000-000000000300",
};
async function registration(
  itemId: string | null,
  amountNok = "60.00",
  paymentMethod: PurchaseInput["paymentMethod"] = "team_account",
  documentKind: PurchaseInput["documentKind"] = paymentMethod === "invoice"
    ? "invoice"
    : "receipt",
) {
  const repo = createLocalProjectPurchaseRepository(),
    context = await repo.load(binding),
    uploadId = await repo.upload(
      binding,
      new File(["%PDF-1.4"], "Invoice.pdf", { type: "application/pdf" }),
    );
  return repo.mutate({
    action: "registerProjectPurchase",
    ...binding,
    requestId: crypto.randomUUID(),
    purchase: {
      buyerName: "Buyer",
      supplierName: "Supplier",
      paymentMethod,
      refundPhone: paymentMethod === "outlay" ? "12345678" : null,
      purchaseDate: osloToday(),
      invoiceDueDate:
        paymentMethod === "invoice" || documentKind === "invoice"
          ? osloToday()
          : null,
      justification: "Materials for the project",
      documentKind,
      uploadIds: [uploadId],
      lines: [
        {
          systemId: context.systems[0].id,
          budgetItemId: itemId,
          unbudgeted: !itemId,
          description: "Frame materials",
          quantity: "3",
          amountNok,
        },
      ],
    },
  });
}
beforeEach(() => {
  localStorage.clear();
  Object.assign(gates, {
    local: true,
    signedIn: true,
    finance: true,
    season: true,
  });
  window.history.replaceState(
    {},
    "",
    "/?budgetRole=head_of_finance&financeRole=head_of_finance",
  );
});
const api = () => createFinanceApi({ current: null });
async function consistentVersion() {
  const client = api(),
    version = (await client.version()).viewVersion;
  expect((await client.capabilities()).viewVersion).toBe(version);
  expect((await client.overview()).viewVersion).toBe(version);
  expect((await client.budgets()).viewVersion).toBe(version);
  expect((await client.purchases()).viewVersion).toBe(version);
  expect((await client.financing()).viewVersion).toBe(version);
  expect(loadLocalSeasonFinancialSummary().viewVersion).toBe(version);
  return version;
}
describe("canonical local Finance repository", () => {
  it("refreshes all consumers on approval, award, release, purchase, completion and evidence retry without moving bank cash", async () => {
    const client = api();
    await client.mutate({
      action: "setBankSnapshot",
      requestId: crypto.randomUUID(),
      expectedRevision: 0,
      amountNok: "987.65",
      asOfDate: osloToday(),
    });
    const bank = await client.bankSnapshot();
    const before = await consistentVersion();
    const { repository, budgets, app, budget } = await fundingFixture();
    fundingRole("head_of_finance");
    const afterApproval = await consistentVersion();
    expect(afterApproval).toBeGreaterThan(before);
    let result = await repository.mutate({
      action: "linkFundingApplicationEntry",
      requestId: crypto.randomUUID(),
      applicationId: app.id,
      expectedRevision: app.revision,
      entryId: budget.approvedVersion!.entries[0].entryId,
      expectedBudgetRevision: budget.revision,
    });
    result = await repository.mutate({
      action: "recordFundingAward",
      requestId: crypto.randomUUID(),
      applicationId: app.id,
      expectedRevision: result.revision,
      awardDate: osloToday(),
      awardReference: "AWARD",
    });
    const afterAward = await consistentVersion();
    expect(afterAward).toBeGreaterThan(afterApproval);
    expect(
      (await client.budgets()).departments.flatMap((d) =>
        d.systems.flatMap((s) => s.items),
      )[0].priority,
    ).toBe("P0");
    const awarded = await repository.detail(app.id);
    await repository.mutate({
      action: "releaseFundingObligation",
      requestId: crypto.randomUUID(),
      applicationId: app.id,
      expectedRevision: result.revision,
      obligationId: awarded.links[0].id,
      reason: "Funding conditions changed",
    });
    expect(await consistentVersion()).toBeGreaterThan(afterAward);
    const registered = await registration(
      budget.approvedVersion!.entries[0].entryId,
    );
    const afterPurchase = await consistentVersion();
    expect(
      (await client.budgets()).departments.flatMap((d) =>
        d.systems.flatMap((s) => s.items),
      )[0],
    ).toMatchObject({ actualNok: "60.00", completion: "partial" });
    const current = await budgets.detail(budget.id);
    await createLocalProjectPurchaseRepository().complete({
      action: "setProjectBudgetCompletion",
      requestId: crypto.randomUUID(),
      projectBudgetId: current.id,
      expectedRevision: current.revision,
      entryId: current.approvedVersion!.entries[0].entryId,
      complete: true,
      reason: "All materials received",
    });
    expect(await consistentVersion()).toBeGreaterThan(afterPurchase);
    const recovery = await client.recovery(),
      evidence = recovery.invoiceTransfers![0];
    const beforeRetry = await consistentVersion();
    await client.mutate({
      action: "retryInvoiceTransfer",
      requestId: crypto.randomUUID(),
      documentId: evidence.documentId,
      expectedRevision: evidence.transferRevision,
    });
    expect(await consistentVersion()).toBeGreaterThan(beforeRetry);
    expect((await client.purchases()).register?.[0]).toMatchObject({
      id: registered.id,
      totalNok: "60.00",
    });
    expect(await client.bankSnapshot()).toEqual(bank);
  });
  it("exposes actual-only registration before any header and strips private purchase/funding details from Season Overview", async () => {
    fundingRole("head_of_finance");
    await registration(null, "85.25");
    const view = await api().overview();
    expect(view).toMatchObject({
      budgetStatus: "draft",
      approvedOn: null,
      approvedPresence: { projectBudgets: false, legacyBudget: false },
      hasRecordedActuals: true,
    });
    expect((await api().budgets()).choices.items).toEqual([]);
    gates.finance = false;
    const summary = loadLocalSeasonFinancialSummary();
    expect(summary).toMatchObject({
      budgetStatus: "draft",
      actualNok: "85.25",
      moneyFlow: { status: "available", moneyOutNok: "85.25" },
      plannedNok: "0.00",
      canOpenFinancials: false,
    });
    const text = JSON.stringify(summary);
    for (const secret of [
      "Invoice.pdf",
      "Buyer",
      "Supplier",
      "documentId",
      "uploadIds",
      "refundAccount",
      "earmarkSources",
      "applicationId",
    ])
      expect(text).not.toContain(secret);
    await expect(api().overview()).rejects.toMatchObject({ status: 403 });
    gates.season = false;
    expect(() => loadLocalSeasonFinancialSummary()).toThrow();
  });
  it("settles, reverses and voids once, keeping evidence/payment history independent of explicit completion", async () => {
    const { budgets, budget } = await fundingFixture();
    fundingRole("head_of_finance");
    const entryId = budget.approvedVersion!.entries[0].entryId,
      registered = await registration(entryId, "60.00", "invoice"),
      client = api();
    let row = (await client.purchases()).register![0];
    expect(row.unpaid).toBe(true);
    const paid = {
      action: "markInvoicePaid",
      requestId: crypto.randomUUID(),
      purchaseId: row.id,
      expectedRevision: row.revision,
      paidOn: osloToday(),
    };
    const paidResult = await client.mutate(paid);
    expect(await client.mutate(paid)).toEqual(paidResult);
    expect((await client.purchases(undefined, true)).register).toEqual([]);
    expect(
      (await budgets.detail(budget.id)).approvedVersion!.entries[0].actualNok,
    ).toBe("60.00");
    row = (await client.purchases()).register![0];
    await client.mutate({
      action: "unmarkInvoicePaid",
      requestId: crypto.randomUUID(),
      purchaseId: row.id,
      expectedRevision: row.revision,
    });
    expect((await client.purchases()).unpaidCount).toBe(1);
    let current = await budgets.detail(budget.id);
    await createLocalProjectPurchaseRepository().complete({
      action: "setProjectBudgetCompletion",
      requestId: crypto.randomUUID(),
      projectBudgetId: current.id,
      expectedRevision: current.revision,
      entryId,
      complete: true,
      reason: "Complete",
    });
    row = (await client.purchases()).register![0];
    const before = await consistentVersion(),
      voidAction = {
        action: "voidPurchase",
        requestId: crypto.randomUUID(),
        purchaseId: registered.id,
        expectedRevision: row.revision,
        reason: "Duplicate registration",
      };
    const result = await client.mutate(voidAction);
    expect(await client.mutate(voidAction)).toEqual(result);
    expect(await consistentVersion()).toBe(before + 1);
    current = await budgets.detail(budget.id);
    expect(current.approvedVersion!.entries[0]).toMatchObject({
      actualNok: "0.00",
      completion: "not_purchased",
    });
    row = (await client.purchases()).register![0];
    expect(row).toMatchObject({
      status: "voided",
      unpaid: false,
      invoice: { paid: false },
      documents: [{ originalName: "Invoice.pdf" }],
    });
    expect((await client.purchases(undefined, true)).register).toEqual([]);
  });
  it("reviews original discrepancy facts independently of refunds, with recoverable validation and stale-revision errors", async () => {
    fundingRole("head_of_finance");
    await registration(null, "25.00", "outlay");
    const client = api();
    let row = (await client.purchases()).register![0];
    const before = await consistentVersion();
    const invalid = {
      action: "markRefundPaid",
      requestId: crypto.randomUUID(),
      purchaseId: row.id,
      expectedRevision: row.revision,
      paidOn: "invalid",
    };
    await expect(client.mutate(invalid)).rejects.toMatchObject({ status: 400 });
    expect(await consistentVersion()).toBe(before);
    const mark = {
      ...invalid,
      requestId: crypto.randomUUID(),
      paidOn: osloToday(),
    };
    await client.mutate(mark);
    await expect(
      client.mutate({ ...mark, requestId: crypto.randomUUID() }),
    ).rejects.toMatchObject({ status: 409 });
    row = (await client.purchases()).register![0];
    expect(row.reimbursement?.paid).toBe(true);
    expect(row.exceptions[0].reviewStatus).toBe("open");
    const review = {
      action: "reviewException",
      requestId: crypto.randomUUID(),
      reviewId: row.exceptions[0].id,
      reason: "Incurred emergency repair recorded",
    };
    const reviewed = await client.mutate(review);
    expect(await client.mutate(review)).toEqual(reviewed);
    const next = (await client.purchases()).register![0];
    expect(next.exceptions[0]).toMatchObject({
      reviewStatus: "reviewed",
      reason: review.reason,
      facts: row.exceptions[0].facts,
    });
    expect(next.revision).toBe(row.revision);
    expect(next.totalNok).toBe("25.00");
    await client.mutate({
      action: "unmarkRefundPaid",
      requestId: crypto.randomUUID(),
      purchaseId: next.id,
      expectedRevision: next.revision,
    });
    expect((await client.purchases()).register![0].unpaid).toBe(true);
    gates.finance = false;
    await expect(client.mutate(review)).rejects.toMatchObject({ status: 403 });
  });

  it.each([
    ["team_account", "receipt", false, false],
    ["team_account", "invoice", true, false],
    ["invoice", "receipt", true, false],
    ["invoice", "invoice", true, false],
    ["outlay", "receipt", false, true],
    ["outlay", "invoice", true, true],
  ] as const)(
    "retains database payment obligations for %s with %s evidence",
    async (paymentMethod, documentKind, hasInvoice, hasRefund) => {
      fundingRole("head_of_finance");
      await registration(null, "35.00", paymentMethod, documentKind);
      const client = api();
      let row = (await client.purchases()).register![0];
      expect(!!row.invoice).toBe(hasInvoice);
      expect(!!row.reimbursement).toBe(hasRefund);
      expect(row.unpaid).toBe(hasInvoice || hasRefund);
      expect((await client.purchases()).unpaidCount).toBe(
        hasInvoice || hasRefund ? 1 : 0,
      );
      const mark = async (action: string) => {
        await client.mutate({
          action,
          requestId: crypto.randomUUID(),
          purchaseId: row.id,
          expectedRevision: row.revision,
          paidOn: osloToday(),
        });
        row = (await client.purchases()).register![0];
      };
      if (hasInvoice) {
        await mark("markInvoicePaid");
        expect(row.invoice?.paid).toBe(true);
        expect(row.unpaid).toBe(hasRefund);
      }
      if (hasRefund) {
        await mark("markRefundPaid");
        expect(row.reimbursement?.paid).toBe(true);
      }
      expect(row.unpaid).toBe(false);
      expect((await client.purchases(undefined, true)).register).toEqual([]);
      expect(
        (await client.overview()).departments.reduce(
          (sum, dep) => sum + Number(dep.actualNok),
          0,
        ),
      ).toBe(35);
      if (hasInvoice) {
        await mark("unmarkInvoicePaid");
        expect(row.unpaid).toBe(true);
        expect(row.reimbursement?.paid ?? false).toBe(hasRefund);
      }
    },
  );

  it("retains an editor's original revision when global evidence freshness advances", async () => {
    const { budgets, budget } = await fundingFixture();
    fundingRole("head_of_finance");
    await registration(budget.approvedVersion!.entries[0].entryId);
    let current = await budgets.detail(budget.id);
    await budgets.mutate({
      action: "requestProjectBudgetChanges",
      requestId: crypto.randomUUID(),
      projectBudgetId: current.id,
      expectedRevision: current.revision,
      reason: "New quote",
    });
    fundingRole("project_lead");
    const editor = await budgets.detail(budget.id),
      original = editor.revision;
    fundingRole("head_of_finance");
    const doc = (await api().recovery()).invoiceTransfers![0];
    await api().mutate({
      action: "retryInvoiceTransfer",
      requestId: crypto.randomUUID(),
      documentId: doc.documentId,
      expectedRevision: doc.transferRevision,
    });
    expect((await budgets.detail(budget.id)).revision).toBe(original);
    fundingRole("project_lead");
    const entry = editor.pendingVersion!.entries[0];
    await budgets.mutate({
      action: "saveProjectBudgetEntry",
      requestId: crypto.randomUUID(),
      projectBudgetId: editor.id,
      expectedRevision: original,
      entry: { ...entry, plannedNok: "1100.00" },
    });
    await expect(
      budgets.mutate({
        action: "saveProjectBudgetEntry",
        requestId: crypto.randomUUID(),
        projectBudgetId: editor.id,
        expectedRevision: original,
        entry: { ...entry, plannedNok: "1200.00" },
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it("refuses reads, processing and local data access after either dedicated-mode gate is lost", async () => {
    const client = api();
    gates.finance = false;
    await expect(
      client.mutate({
        action: "voidPurchase",
        requestId: crypto.randomUUID(),
        purchaseId: "any",
        expectedRevision: 0,
        reason: "x",
      }),
    ).rejects.toMatchObject({ status: 403 });
    gates.finance = true;
    gates.signedIn = false;
    expect(() => loadLocalSeasonFinancialSummary()).toThrow();
    gates.signedIn = true;
    gates.local = false;
    expect(() => loadLocalSeasonFinancialSummary()).toThrow();
  });
});

it("keeps the project summary spending aligned with registered, unbudgeted and voided actuals", async () => {
  const { budget } = await fundingFixture();
  fundingRole("head_of_finance");
  const entryId = budget.approvedVersion!.entries[0].entryId;
  const registered = await registration(entryId, "60.00");
  await registration(null, "25.25");
  const budgets = createLocalProjectBudgetRepository();
  const summary = (await budgets.load({ projectId: binding.projectId })).budgets[0];
  expect(summary).toMatchObject({ actualNok: "85.25", unbudgetedNok: "25.25" });
  const row = (await api().purchases()).register!.find(purchase => purchase.id === registered.id)!;
  await api().mutate({ action: "voidPurchase", purchaseId: row.id, expectedRevision: row.revision, requestId: crypto.randomUUID(), reason: "Duplicate purchase" });
  expect((await budgets.load({ projectId: binding.projectId })).budgets[0]).toMatchObject({ actualNok: "25.25", unbudgetedNok: "25.25" });
  expect(await budgets.detail(budget.id)).toMatchObject({ actualNok: "25.25", unbudgetedNok: "25.25" });
});

it("persists a manually supplied Drive reference in purchases and budget entries without changing costs or upload jobs", async () => {
  const fixture = await fundingFixture();
  const saved = await registration(fixture.budget.approvedVersion!.entries[0].entryId, "120.00", "invoice");
  const client = api(), before = await client.purchases(), row = before.register!.find(purchase=>purchase.id===saved.id)!;
  const previous = localStorage.getItem("helix-project-purchases-local-v1")!;
  const beforeEvidence = JSON.parse(previous).evidence;
  const change = {action:"linkPurchaseInvoice" as const,requestId:crypto.randomUUID(),purchaseId:row.id,expectedRevision:row.revision,viewerUrl:"https://drive.google.com/open?id=manual-invoice-file"};
  await client.mutate(change); const replay = await client.mutate(change); expect(replay.ok).toBe(true);
  const after=(await client.purchases()).register!.find(purchase=>purchase.id===row.id)!;
  expect(after).toMatchObject({totalNok:row.totalNok,unpaid:row.unpaid,revision:row.revision+1});
  expect(after.invoice).toEqual(row.invoice);
  expect((await fixture.budgets.detail(fixture.budget.id)).approvedVersion!.entries[0].invoices?.some(invoice => invoice.documentId === `purchase:${row.id}`)).toBe(true);
  expect(after.documents.find(document=>document.id===`purchase:${row.id}`)).toMatchObject({viewerUrl:"https://drive.google.com/file/d/manual-invoice-file/view",transferStatus:"stored",canRetry:false});
  expect(JSON.parse(localStorage.getItem("helix-project-purchases-local-v1")!).evidence).toEqual(beforeEvidence);
  expect((await client.mutate({action:"downloadDocument",documentId:`purchase:${row.id}`,requestId:crypto.randomUUID()})).viewerUrl).toBe("https://drive.google.com/file/d/manual-invoice-file/view");
  await expect(client.mutate({...change,requestId:crypto.randomUUID()})).rejects.toMatchObject({status:409});
  const correction={...change,requestId:crypto.randomUUID(),expectedRevision:after.revision,viewerUrl:"https://drive.google.com/file/d/corrected-invoice/view"};
  await client.mutate(correction);expect((await client.mutate(correction)).ok).toBe(true);
  const corrected=(await client.purchases()).register!.find(purchase=>purchase.id===row.id)!;
  expect(corrected).toMatchObject({totalNok:row.totalNok,unpaid:row.unpaid,revision:after.revision+1});
  expect(corrected.documents.find(document=>document.id===`purchase:${row.id}`)?.viewerUrl).toBe(correction.viewerUrl);
  expect((await client.mutate({action:"downloadDocument",documentId:`purchase:${row.id}`,requestId:crypto.randomUUID()})).viewerUrl).toBe(correction.viewerUrl);
  const detail=await fixture.budgets.detail(fixture.budget.id);
  expect(detail.approvedVersion!.entries[0].invoices?.find(invoice=>invoice.documentId===`purchase:${row.id}`)?.viewerUrl).toBe(correction.viewerUrl);
  const stored=JSON.parse(localStorage.getItem("helix-project-purchases-local-v1")!);
  expect(stored.evidence).toEqual(beforeEvidence);
  expect(stored.audit.at(-1)).toMatchObject({previousInvoiceUrl:"https://drive.google.com/file/d/manual-invoice-file/view",invoiceUrl:correction.viewerUrl});
  window.history.replaceState({},"","/?financeRole=business");
  await expect(client.mutate({...change,requestId:crypto.randomUUID(),expectedRevision:after.revision})).rejects.toMatchObject({status:403});
});

it('counts Management costs before allocation and after linking each line to a project',async()=>{
  const {budget,system}=await fundingFixture();
  const purchase:PurchaseInput={buyerName:'Alex Example',supplierName:'Supplier',paymentMethod:'team_account',purchaseDate:osloToday(),justification:'Management material purchase',documentKind:'receipt',uploadIds:['00000000-0000-4000-8000-000000009911'],lines:[{systemId:'',projectId:null,budgetItemId:null,unbudgeted:true,description:'Materials',quantity:'1',amountNok:'12.34'}]};
  const record={id:'00000000-0000-4000-8000-000000009910',publicRef:'2026-M001',projectId:'',responsibleDepartmentId:'',requesterMemberId:null,purchase};
  localStorage.setItem('helix-project-purchases-local-v1',JSON.stringify({records:{[record.id]:record}}));
  expect(loadLocalFinanceViews(0).purchases.register.find(row=>row.id===record.id)?.totalNok).toBe('12.34');
  expect(loadLocalProjectBudgetFinancials(budget.projectId).actualNok).toBe('0.00');
  record.purchase.lines[0].projectId=budget.projectId;
  localStorage.setItem('helix-project-purchases-local-v1',JSON.stringify({records:{[record.id]:record}}));
  expect(loadLocalProjectBudgetFinancials(budget.projectId)).toEqual({actualNok:'12.34',unbudgetedNok:'12.34'});
  Object.assign(record.purchase.lines[0],{systemId:system.id,budgetItemId:budget.approvedVersion!.entries[0].budgetItemId,unbudgeted:false});
  localStorage.setItem('helix-project-purchases-local-v1',JSON.stringify({records:{[record.id]:record}}));
  // Linking updates the approved entry's stored actual in the local purchase repository.
  const budgetState=JSON.parse(localStorage.getItem('helix-project-budgets-local-v1')!);
  budgetState.budgets.find((item:{id:string})=>item.id===budget.id).approvedVersion.entries[0].actualNok='12.34';
  localStorage.setItem('helix-project-budgets-local-v1',JSON.stringify(budgetState));
  expect(loadLocalProjectBudgetFinancials(budget.projectId)).toEqual({actualNok:'12.34',unbudgetedNok:'0.00'});
});

it("keeps a dated zero across clients and rejects stale and unauthorized local updates", async () => {
  const first = createFinanceApi({ current: null });
  const second = createFinanceApi({ current: null });
  expect(await first.bankSnapshot()).toBeNull();
  const change = { action: "setBankSnapshot", requestId: crypto.randomUUID(), expectedRevision: 0, amountNok: "0.00", asOfDate: "2026-10-05" };
  await first.mutate(change);
  expect(await second.bankSnapshot()).toMatchObject({ amountNok: "0.00", revision: 1 });
  await expect(second.mutate({ ...change, requestId: crypto.randomUUID() })).rejects.toMatchObject({ status: 409 });
  gates.finance = false;
  await expect(first.bankSnapshot()).rejects.toMatchObject({ status: 403 });
  await expect(second.mutate({ ...change, expectedRevision: 1, amountNok: "10.00" })).rejects.toMatchObject({ status: 403 });
  expect(loadLocalSeasonFinancialSummary().bank).toMatchObject({
    status: "available", snapshot: { amountNok: "0.00", asOfDate: change.asOfDate },
  });
});
