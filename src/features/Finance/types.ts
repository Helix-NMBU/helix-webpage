import type { IncomeInput, IncomeReceipts } from "./income-receipts.js";
import type { FinanceInvoiceRecoveryRow, InvoiceEvidenceSummary } from "./invoice-types.js";
import type { InvoiceStorageBackend, InvoiceTransferStatus, OrdinaryBudgetPriority, ProjectBudgetCompletion, ProjectBudgetInvoiceReference } from "./project-budget-types.js";
export const FINANCE_PROFILES = ["business", "finance", "head_of_finance"] as const;
export type FinanceProfile = (typeof FINANCE_PROFILES)[number];

export type FinanceCapabilitySet = {
  publicBudgets: boolean;
  publicEarmarks: boolean;
  registerActual: boolean;
  ownRequests: boolean;
  financing: boolean;
  manageFunding: boolean;
  purchaseRegister: boolean;
  filesAndRefunds: boolean;
  paymentsVoidReview: boolean;
  draftBudgetItems: boolean;
  permittedImports: boolean;
  createBudget: boolean;
  approveBudget: boolean;
  protectedBudgetEdits: boolean;
  decideRequests: boolean;
};

export type FinanceFieldError = {
  field: string;
  message: string;
  line?: number;
};

export type FinanceWarning = { message: string };

export type BudgetItemPriority = "P1" | "P2" | "P3" | "P4" | "EM";
/** Read projection only; manual entry validation retains BudgetItemPriority. */
export type EffectiveBudgetItemPriority = BudgetItemPriority | "P0";
export type FinanceApprovalPresence = { legacyBudget: boolean; projectBudgets: boolean };
export type BudgetItemReuse = "new" | "reuse" | "inspect" | "consumable";
export type BudgetItemStatus = "planned" | "active" | "done" | "cancelled";
export type BudgetStatus = "draft" | "approved";
export type SeasonStatus = "planning" | "active" | "closed";
export type FundingType = "sponsor_cash" | "grant" | "membership" | "other";
export type FundingStatus = "prospect" | "applied" | "secured" | "received" | "rejected" | "deleted";
export type FundingConfidence = "high" | "medium" | "low";
export type PaymentMethod = "team_account" | "outlay" | "invoice";
export type PurchaseStatus = "registered" | "voided";
export type DocumentKind = "receipt" | "invoice";
export type RequestStatus = "draft" | "submitted" | "rejected" | "approved" | "closed" | "cancelled";
export type RequestDecisionKind = "approved" | "rejected";
export type ExceptionKind = "missing_approval" | "overrun" | "line_mismatch" | "dated_before_approval" | "budget_overrun" | "unbudgeted";
export type OutboxStatus = "pending" | "sent" | "failed" | "uncertain";

export type FinanceCapabilitiesResponse = {
  memberId: string;
  viewVersion: number;
  profiles: FinanceProfile[];
  capabilities: FinanceCapabilitySet;
  seasonCode: string | null;
  /** Retained as null for clients predating retirement of the amount-based policy. */
  approvalThresholdNok: null;
  today: string;
};

export type FinanceVersionResponse = {
  viewVersion: number;
  unchanged?: boolean;
};

export type PublicEarmarkSummary = {
  id: string;
  publicRef: string;
  purpose: string;
  amountNok: string;
  usedNok: string;
  leftNok: string;
  mustReturnNok: string;
  spendBy: string | null;
  systemName: string | null;
};

export type OverviewSystemSummary = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  plannedNok: string;
  actualNok: string;
  differenceNok: string;
  usedFraction: string | null;
  commitmentNok: string;
  unbudgetedNok: string;
};

export type PublicDepartmentSummary = {
  departmentKey: string;
  name: string;
  plannedNok: string;
  actualNok: string;
  differenceNok: string;
  usedFraction: string | null;
  commitmentNok: string;
  unbudgetedNok: string;
  systems: OverviewSystemSummary[];
};

export type PermittedEarmarkSource = {
  id: string;
  sourceName: string;
  conditions: string | null;
};

export type PublicOverview = {
  viewVersion: number;
  seasonCode: string | null;
  budgetStatus: "absent" | BudgetStatus;
  approvedOn: string | null;
  approvedPresence?: FinanceApprovalPresence;
  hasRecordedActuals?: boolean;
  departments: PublicDepartmentSummary[];
  publicEarmarks: PublicEarmarkSummary[];
  scenarios?: FundingScenario[];
  earmarkSources?: PermittedEarmarkSource[];
};

export type PublicBudgetItem = {
  /** Accounting department; systemId retains physical identity. */
  allocationDepartmentKey?: string;
  id: string;
  publicRef: string;
  systemId: string;
  systemCode: string;
  description: string;
  category: string;
  plannedNok: string;
  effectivePlanNok: string;
  actualNok: string;
  differenceNok: string;
  priority: EffectiveBudgetItemPriority;
  ordinaryPriority?: OrdinaryBudgetPriority | null;
  approved?: boolean;
  source?: "legacy" | "project";
  projectBudgetId?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  responsibleDepartmentId?: string | null;
  approvedVersionId?: string | null;
  externalCoverage?: { id: string; source: string; amountNok: string };
  completion?: ProjectBudgetCompletion;
  invoices?: ProjectBudgetInvoiceReference[];
  reuseStatus: BudgetItemReuse;
  expectedPurchaseDate: string | null;
  status: BudgetItemStatus;
  revision: number;
  earmarked: boolean;
  earmarkPurpose: string | null;
  earmarkAmountNok: string | null;
  commitmentNok?: string;
  usedFraction?: string | null;
  earmarkId?: string | null;
  earmarkSourceName?: string | null;
  earmarkConditions?: string | null;
  note?: string | null;
  ownerEmail?: string | null;
};

export type UnallocatedBudgetItem = {
  id: string;
  publicRef: string;
  note: string | null;
  revision: number;
  actualNok: string;
};

export type PublicSystemBudget = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  plannedNok: string;
  actualNok: string;
  differenceNok: string;
  unbudgetedNok: string;
  commitmentNok?: string;
  usedFraction?: string | null;
  unbudgetedItemId: string | null;
  unbudgetedPublicRef: string | null;
  unallocated?: UnallocatedBudgetItem;
  items: PublicBudgetItem[];
};

export type PublicDepartmentBudget = {
  departmentKey: string;
  name: string;
  plannedNok: string;
  actualNok: string;
  differenceNok: string;
  unbudgetedNok: string;
  commitmentNok?: string;
  usedFraction?: string | null;
  systems: PublicSystemBudget[];
};

export type BudgetChoiceSystem = {
  id: string;
  code: string;
  name: string;
  departmentKey: string;
  active: boolean;
  unbudgetedItemId: string | null;
  unbudgetedPublicRef: string | null;
};

export type BudgetChoiceItem = {
  id: string;
  publicRef: string;
  description: string;
  systemId: string;
  status: BudgetItemStatus;
};

export type BudgetChoices = {
  systems: BudgetChoiceSystem[];
  items: BudgetChoiceItem[];
};

export type BudgetEarmarkChoice = {
  id: string;
  publicRef: string;
  purpose: string;
  amountNok: string;
  sourceName: string;
};

export type PublicBudgets = {
  viewVersion: number;
  seasonCode: string | null;
  budgetStatus: "absent" | BudgetStatus;
  approvedOn: string | null;
  approvedPresence?: FinanceApprovalPresence;
  hasRecordedActuals?: boolean;
  revision: number;
  departments: PublicDepartmentBudget[];
  choices: BudgetChoices;
  earmarkChoices?: BudgetEarmarkChoice[];
};

export type OwnRequestSummary = {
  id: string;
  publicRef: string;
  status: RequestStatus;
  plannedDate: string | null;
  approvedNok: string | null;
  fulfilledNok: string;
  remainingNok: string;
  releasedNok: string;
};

export type PurchaseInvoiceState = {
  dueDate: string | null;
  paid: boolean;
  paidOn: string | null;
};

export type PurchaseReimbursementState = {
  paid: boolean;
  paidOn: string | null;
};

export type PurchaseRegisterLine = {
  id: string;
  publicRef: string;
  systemName: string;
  itemName: string | null;
  description: string;
  amountNok: string;
  allocationNok: string;
};

export type PurchaseRegisterDocument = {
  id: string;
  publicRef: string;
  kind: DocumentKind;
  documentNumber: string | null;
  originalName: string;
  backend?: InvoiceStorageBackend;
  transferStatus?: InvoiceTransferStatus;
  transferRevision?: number | null;
  viewerUrl?: string | null;
  canRetry?: boolean;
};

export type PurchaseExceptionReview = {
  id: string;
  kind: ExceptionKind;
  reviewStatus: "open" | "reviewed";
  facts: Record<string, unknown>;
  reason: string | null;
  actorMemberId: string | null;
  reviewedAt: string | null;
};

export type FinancePurchaseSummary = {
  departmentId?: string | null;
  departmentName?: string | null;
  projectId?: string | null;
  projectName?: string | null;
  id: string;
  publicRef: string;
  status: PurchaseStatus;
  buyerName: string;
  supplierName: string;
  requesterMemberId: string | null;
  requesterName: string | null;
  paymentMethod: PaymentMethod;
  purchaseDate: string;
  justification: string;
  documentKind: DocumentKind;
  documentNumber: string | null;
  revision: number;
  voidReason: string | null;
  totalNok: string;
  refundAccount: string | null;
  refundPhone: string | null;
  unpaid: boolean;
  invoice: PurchaseInvoiceState | null;
  reimbursement: PurchaseReimbursementState | null;
  lines: PurchaseRegisterLine[];
  documents: PurchaseRegisterDocument[];
  exceptions: PurchaseExceptionReview[];
};

export type RequestDraftLine = {
  budgetItemId: string;
  description: string;
  estimatedNok: string;
};

export type RequestDecisionRecord = {
  revisionId: string;
  revisionNumber: number;
  decision: RequestDecisionKind;
  reason: string;
  actorMemberId: string;
  decidedAt: string;
};

export type RequestRevisionRecord = {
  id: string;
  revisionNumber: number;
  supplierName: string;
  justification: string;
  plannedDate: string;
  lateReason: string | null;
  submittedAt: string;
  lines: Array<{
    id: string;
    budgetItemId: string;
    description: string;
    estimatedNok: string;
    approvedNok: string | null;
  }>;
  decision: RequestDecisionRecord | null;
};

export type OwnRequestDetail = {
  id: string;
  publicRef: string;
  status: RequestStatus;
  revision: number;
  supplierName: string | null;
  justification: string | null;
  plannedDate: string | null;
  lateReason: string | null;
  closeReason: string | null;
  releasedNok: string;
  draftLines: RequestDraftLine[];
  submittedRevisionId: string | null;
  approvedRevisionId: string | null;
  revisions: RequestRevisionRecord[];
  approvedNok: string | null;
  fulfilledNok: string;
  remainingNok: string;
  fulfillments?: RequestFulfillmentSummary[];
};

export type HeadDecisionQueueItem = {
  id: string;
  publicRef: string;
  requesterMemberId: string;
  revisionId: string;
  revisionNumber: number;
  supplierName: string;
  justification: string;
  plannedDate: string;
  lateReason: string | null;
  totalEstimatedNok: string;
  submittedAt: string;
  lines: Array<{
    id: string;
    budgetItemId: string;
    budgetItemPublicRef: string;
    budgetItemDescription: string;
    systemName: string;
    description: string;
    estimatedNok: string;
  }>;
};

export type FinanceRequestContext = {
  id: string;
  publicRef: string;
  status: RequestStatus;
  supplierName: string | null;
  plannedDate: string | null;
  requesterMemberId: string;
};

export type PurchasesView = {
  viewVersion: number;
  ownRequests: OwnRequestSummary[];
  register?: FinancePurchaseSummary[];
  unpaidCount?: number;
  detail?: OwnRequestDetail;
  decisionQueue?: HeadDecisionQueueItem[];
  requestContext?: FinanceRequestContext[];
  choices?: BudgetChoices;
};

export type FundingRecord = {
  id: string;
  publicRef: string;
  sourceName: string;
  ownerName: string;
  fundingType: FundingType;
  amountNok: string;
  status: FundingStatus;
  confidence: FundingConfidence | null;
  expectedDate: string | null;
  receivedDate: string | null;
  ownerEmail: string | null;
  reportingRequired: boolean;
  agreementLink: string | null;
  note: string | null;
  revision: number;
  earmarkedNok: string;
  unrestrictedNok: string;
  linkedItemCount: number;
};

export type FundingLinkedItem = {
  id: string;
  publicRef: string;
  description: string;
  systemId: string;
  systemCode: string;
  systemName: string;
  status: BudgetItemStatus;
};

export type FundingPartRecord = {
  id: string;
  publicRef: string;
  fundingId: string;
  purpose: string;
  amountNok: string;
  spendBy: string | null;
  conditions: string | null;
  revision: number;
  usedNok: string;
  leftNok: string;
  mustReturnNok: string;
  overdue: boolean;
  systemName: string | null;
  linkedItems: FundingLinkedItem[];
};

export type FundingScenario = {
  key: "downside" | "current" | "full";
  label: string;
  eligibleFundingNok: string;
  earmarkedNok: string;
  unrestrictedNok: string;
  needNok: string;
  restrictedCoverNok: string;
  generalNeedNok: string;
  shortfallNok: string;
};

export type PipelineIncomeRecord = {
  contributionId: string;
  fundingId: string | null;
  amountNok: string;
  confidence: "low" | "medium" | "high" | null;
  invoiceDate: string | null;
};

export type WonIncomeRecord = {
  opportunityKind?: "deal" | "grant";
  contributionId: string;
  dealId: string;
  title: string;
  sourceName: string;
  amountNok: string;
  fundingId: string | null;
  /** Not linked yet, while a received record from the same payer may be this money. */
  mayBeReceived?: boolean;
  plannedInvoiceDate: string | null;
  invoiceSent: boolean;
  invoiceSentOn: string | null;
};

export type FinancingView = {
  viewVersion: number;
  seasonCode: string | null;
  funding: FundingRecord[];
  parts: FundingPartRecord[];
  scenarios: FundingScenario[];
  pipelineForecast?: PipelineIncomeRecord[];
  wonIncome?: WonIncomeRecord[];
  incomeReceipts?: IncomeReceipts;
};

export type FinanceUnchanged = { unchanged: true; viewVersion: number };

export type FinanceReadResponse =
  | FinanceCapabilitiesResponse
  | FinanceVersionResponse
  | PublicOverview
  | PublicBudgets
  | PurchasesView
  | FinancingView
  | FinanceUnchanged;

export type BudgetItemInput = {
  systemId: string;
  description: string;
  category: string;
  plannedNok: string;
  priority: BudgetItemPriority;
  reuseStatus: BudgetItemReuse;
  expectedPurchaseDate?: string | null;
  ownerEmail?: string | null;
  status?: BudgetItemStatus;
  note?: string | null;
  earmarkId?: string | null;
  reason?: string | null;
};

export type FundingInput = {
  sourceName: string;
  ownerName: string;
  fundingType: FundingType;
  amountNok: string;
  status: FundingStatus;
  confidence?: FundingConfidence | null;
  expectedDate?: string | null;
  receivedDate?: string | null;
  ownerEmail?: string | null;
  reportingRequired?: boolean;
  agreementLink?: string | null;
  note?: string | null;
};

export type FundingPartInput = {
  fundingId: string;
  purpose: string;
  amountNok: string;
  spendBy?: string | null;
  conditions?: string | null;
};

export type PurchaseLineInput = {
  projectId?: string | null;
  systemId: string;
  budgetItemId?: string | null;
  unbudgeted?: boolean;
  requestLineId?: string | null;
  description: string;
  quantity: string;
  amountNok: string;
};

export type PurchaseRecoveryContextInput = {
  requestRecordId: string;
  requestLineId?: string | null;
};

export type PurchaseInput = {
  buyerName: string;
  supplierName: string;
  paymentMethod: PaymentMethod;
  purchaseDate: string;
  justification: string;
  documentKind: DocumentKind;
  documentNumber?: string | null;
  invoiceDueDate?: string | null;
  refundAccount?: string | null;
  refundPhone?: string | null;
  requestRecordId?: string | null;
  forceDirect?: boolean;
  recoveryContext?: PurchaseRecoveryContextInput | null;
  lines: PurchaseLineInput[];
  uploadIds: string[];
};

export type RequestFulfillmentSummary = {
  publicRef: string;
  purchaseDate: string;
  totalNok: string;
  lines: Array<{ description: string; amountNok: string }>;
};

export type RequestLineInput = {
  budgetItemId: string;
  description: string;
  estimatedNok: string;
};

export type RequestInput = {
  supplierName: string;
  justification: string;
  plannedDate: string;
  lateReason?: string | null;
  lines: RequestLineInput[];
};

type MutationBase = { requestId: string; expectedRevision?: number };

export type BankSnapshot = { amountNok: string; asOfDate: string; updatedAt: string; revision: number };

export type FinanceMutation =
  | (MutationBase & IncomeInput & { action: "registerIncome"; seasonCode: string })
  | (MutationBase & { action: "voidIncome"; seasonCode: string; receiptId: string; reason: string })
  | (MutationBase & { action: "setBankSnapshot"; amountNok: string; asOfDate: string })
  | (MutationBase & { action: "createBudget" })
  | (MutationBase & { action: "approveBudget"; reason?: string })
  | (MutationBase & { action: "addItem"; item: BudgetItemInput; reason?: string })
  | (MutationBase & { action: "editItem"; itemId: string; patch: Partial<BudgetItemInput>; reason?: string })
  | (MutationBase & { action: "cancelItem"; itemId: string; reason?: string })
  | (MutationBase & { action: "restoreItem"; itemId: string; reason?: string })
  | (MutationBase & { action: "ensureUnallocated"; systemId: string })
  | (MutationBase & { action: "previewImport"; departmentKey: string; csv: string })
  | (MutationBase & { action: "importItems"; departmentKey: string; csv: string; previewToken: string; reason?: string })
  | (MutationBase & { action: "checkPurchase"; purchase: PurchaseInput })
  | (MutationBase & { action: "authorizeUpload"; fileName: string; contentType: string; byteSize: number })
  | (MutationBase & { action: "finalizeUpload"; uploadId: string })
  | (MutationBase & { action: "registerPurchase"; purchase: PurchaseInput })
  | (MutationBase & { action: "voidPurchase"; purchaseId: string; reason: string })
  | (MutationBase & { action: "markRefundPaid"; purchaseId: string; paidOn: string })
  | (MutationBase & { action: "unmarkRefundPaid"; purchaseId: string })
  | (MutationBase & { action: "markInvoicePaid"; purchaseId: string; paidOn: string })
  | (MutationBase & { action: "unmarkInvoicePaid"; purchaseId: string })
  | (MutationBase & { action: "reviewException"; reviewId: string; reason: string })
  | (MutationBase & { action: "addFunding"; funding: FundingInput })
  | (MutationBase & { action: "editFunding"; fundingId: string; patch: Partial<FundingInput> })
  | (MutationBase & { action: "deleteFunding"; fundingId: string })
  | (MutationBase & { action: "restoreFunding"; fundingId: string })
  | (MutationBase & { action: "addEarmark"; part: FundingPartInput })
  | (MutationBase & { action: "editEarmark"; partId: string; patch: Partial<FundingPartInput> })
  | (MutationBase & { action: "saveRequest"; requestRecordId?: string; request: RequestInput })
  | (MutationBase & { action: "submitRequest"; requestRecordId: string; request: RequestInput })
  | (MutationBase & { action: "withdrawRequest"; requestRecordId: string })
  | (MutationBase & { action: "cancelRequest"; requestRecordId: string })
  | (MutationBase & { action: "reviseRequest"; requestRecordId: string; request: RequestInput })
  | (MutationBase & { action: "decideRequest"; requestRecordId: string; revisionId: string; decision: RequestDecisionKind; reason: string; approvedOreByLine?: Record<string, string> })
  | (MutationBase & { action: "closeRequest"; requestRecordId: string; reason: string; releasedNok: string })
  | (MutationBase & { action: "linkPurchaseInvoice"; purchaseId: string; viewerUrl: string })
  | (MutationBase & { action: "downloadDocument"; documentId: string })
  | (MutationBase & { action: "continueInvoiceTransfers"; purchaseId: string })
  | (MutationBase & { action: "retryInvoiceTransfer"; documentId: string; expectedRevision: number })
  | (MutationBase & { action: "downloadExport"; exportId: string })
  | (MutationBase & { action: "exportPurchases" })
  | (MutationBase & { action: "retryOutbox"; outboxId?: string; reconciliation?: "sent" | "not_sent" | "still_unknown" })
  | (MutationBase & { action: "cleanupUploads"; uploadId?: string; reconciliation?: "saved" | "absent" | "still_unknown"; reportUncertain?: boolean; candidateOnly?: boolean });

export type FinanceAction = FinanceMutation["action"];

export type FinanceExportFile = {
  fileName: string;
  csv?: string;
  exportId?: string;
  byteSize: number;
  contentSha256: string;
  delivery: "inline" | "private";
};

export type FinanceRecoverySummary = {
  sent: number;
  failed: number;
  uncertain: number;
  skipped: number;
  deleted: number;
  message: string;
};

export type BudgetImportRow = {
  line: number | null;
  systemCode: string;
  systemName: string;
  kind: "added" | "changed" | "unchanged" | "removed";
  before: Record<string, string | null> | null;
  after: Record<string, string | null> | null;
  actualNok: string;
};
export type BudgetImportPreview = {
  previewToken: string;
  viewVersion: number;
  departmentKey: string;
  rows: BudgetImportRow[];
  counts: Record<BudgetImportRow["kind"], number>;
  subtotals: { systemCode: string; systemName: string; plannedNok: string }[];
  totalNok: string;
  warnings: string[];
  errors: FinanceFieldError[];
};

export type FinanceMutationResult = {
  departmentPackageId?: string;
  ok: true;
  viewVersion: number;
  id?: string;
  publicRef?: string;
  revision?: number;
  warnings: FinanceWarning[];
  errors: FinanceFieldError[];
  uploadUrl?: string;
  stagingKey?: string;
  expiresAt?: string;
  downloadUrl?: string;
  viewerUrl?: string;
  invoiceEvidence?: InvoiceEvidenceSummary;
  /** Stored owning purchase for invoice recovery continuation; id remains the app document ID. */
  purchaseId?: string;
  exportFile?: FinanceExportFile;
  recovery?: FinanceRecoverySummary;
  importPreview?: BudgetImportPreview;
};

export type FinanceRecoveryView = {
  invoiceTransfers?: FinanceInvoiceRecoveryRow[];
  invoiceNextCursor?: string | null;
  deliveries: { id: string; eventType: string; recipient: string | null; status: string; safeError: string | null; attemptCount: number; updatedAt: string; lastClaimedAt: string | null; providerMessageId: string | null }[];
  uploads: { id: string; owner: string | null; status: string; commitState: string; referenced: boolean; candidateCount: number; createdAt: string; expiresAt: string }[];
  deliveryNextCursor: string | null;
  uploadNextCursor: string | null;
};

export const FINANCE_READ_ACTIONS = ["capabilities", "version", "overview", "budgets", "purchases", "financing", "recovery", "bankSnapshot", "projectBudgets", "projectBudget", "projectPurchaseContext", "fundingApplications", "fundingApplication", "fundingApplicationBudgetContext", "projectFundingProposals", "departmentBudgetPreview", "departmentBudgetPackages", "departmentBudgetPackage", "departmentHomeBudget"] as const;
export type FinanceReadAction = (typeof FINANCE_READ_ACTIONS)[number];
