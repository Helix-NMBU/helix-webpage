import type { ManagementPurchaseChoices, ManagementPurchaseDetails, ManagementPurchaseLine } from "./management-purchase-types";
import { formatOre } from "./money";
import { canonicalNokOre } from "./project-budget-diff";

/** One row per purchase, covering the lines this member can see. */
export type ManagementPurchaseRecord = {
  id: string;
  publicRef: string;
  supplierName: string;
  purchaseDate: string;
  title: string;
  amountNok: string;
  projects: { id: string; name: string }[];
  lines: ManagementPurchaseLine[];
  details: ManagementPurchaseDetails | null;
};
export type PurchaseSort = "title" | "supplier" | "project" | "date" | "payment" | "amount";
export type PurchaseOrder = { key: PurchaseSort; descending: boolean };

export function managementPurchaseRecords({ purchases, projects, details }: ManagementPurchaseChoices): ManagementPurchaseRecord[] {
  const names = new Map(projects.map(({ id, name }) => [id, name]));
  const detailsById = new Map(details?.map((item) => [item.purchaseId, item]));
  const linesById = new Map<string, ManagementPurchaseLine[]>();
  for (const line of purchases) {
    const lines = linesById.get(line.purchaseId);
    if (lines) lines.push(line);
    else linesById.set(line.purchaseId, [line]);
  }
  return Array.from(linesById, ([id, lines]) => {
    const [{ publicRef, supplierName, purchaseDate }] = lines;
    const projectIds = new Set(lines.flatMap(({ projectId }) => projectId ?? []));
    return {
      id, publicRef, supplierName, purchaseDate, lines,
      title: [...new Set(lines.map(({ description }) => description))].join(", "),
      amountNok: formatOre(lines.reduce((sum, { amountNok }) => sum + canonicalNokOre(amountNok), 0n)),
      projects: Array.from(projectIds, (projectId) => ({ id: projectId, name: names.get(projectId) ?? "" })).filter(({ name }) => name),
      details: detailsById.get(id) ?? null,
    };
  });
}

export function matchesPurchase(record: ManagementPurchaseRecord, query: string) {
  return [
    record.publicRef, record.supplierName, record.title, record.details?.documentNumber ?? "",
    ...record.projects.map(({ name }) => name),
    ...(record.details?.invoices.map(({ originalName }) => originalName) ?? []),
  ].some((value) => value.toLowerCase().includes(query));
}

export function sortPurchases(records: readonly ManagementPurchaseRecord[], { key, descending }: PurchaseOrder) {
  const text: Record<Exclude<PurchaseSort, "amount">, (record: ManagementPurchaseRecord) => string> = {
    title: (record) => record.title,
    supplier: (record) => record.supplierName,
    project: (record) => record.projects.map(({ name }) => name).join(", "),
    date: (record) => record.purchaseDate,
    payment: (record) => record.details?.payment.status ?? "",
  };
  const compare = (a: ManagementPurchaseRecord, b: ManagementPurchaseRecord) => {
    if (key === "amount") {
      const difference = canonicalNokOre(a.amountNok) - canonicalNokOre(b.amountNok);
      return difference > 0n ? 1 : difference < 0n ? -1 : 0;
    }
    return text[key](a).localeCompare(text[key](b));
  };
  const direction = descending ? -1 : 1;
  return [...records].sort((a, b) => direction * compare(a, b) || b.publicRef.localeCompare(a.publicRef));
}
