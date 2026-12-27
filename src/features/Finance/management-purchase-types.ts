import type { ProjectBudgetInvoiceReference } from './project-budget-types.js';
import type { DocumentKind, PaymentMethod, PurchaseInput } from './types.js';

export type ManagementPurchaseLine = {
  id: string;
  purchaseId: string;
  publicRef: string;
  supplierName: string;
  purchaseDate: string;
  description: string;
  amountNok: string;
  projectId: string | null;
  budgetItemId: string | null;
  revision: number;
};
/** Payment and supporting files for one purchase the member can already see. */
export type ManagementPurchaseDetails = {
  purchaseId: string;
  paymentMethod: PaymentMethod;
  documentKind: DocumentKind;
  documentNumber: string | null;
  payment: { status: 'paid' | 'unpaid' | 'reimbursed'; dueDate: string | null; paidOn: string | null };
  invoices: ProjectBudgetInvoiceReference[];
};
export type ManagementPurchaseChoices = {
  seasonCode: string | null;
  projects: Array<{ id: string; name: string }>;
  items: Array<{ id: string; projectId: string; systemId: string; description: string; publicRef: string; plannedNok: string }>;
  purchases: ManagementPurchaseLine[];
  /** Included when the page loads the list, not when a mutation reads its choices. */
  details?: ManagementPurchaseDetails[];
};
export type ManagementPurchaseInput = PurchaseInput;
