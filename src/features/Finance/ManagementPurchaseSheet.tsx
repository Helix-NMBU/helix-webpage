import { useMemo, type ReactNode, type RefObject } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@libs/components/ui/badge";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@libs/components/ui/sheet";
import { dateLabel } from "../MemberPlatform/dates";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { InvoiceEvidence } from "./InvoiceEvidence";
import { createInvoiceEvidenceApi } from "./invoice-repository";
import type { ManagementPurchaseDetails } from "./management-purchase-types";
import type { ManagementPurchaseRecord } from "./management-purchase-records";
import { formatNok } from "./money";

type PaymentStatus = ManagementPurchaseDetails["payment"]["status"];
export const PAYMENT_LABELS: Record<PaymentStatus, string> = { unpaid: "Unpaid", paid: "Paid", reimbursed: "Reimbursed" };
const METHOD_LABELS: Record<ManagementPurchaseDetails["paymentMethod"], string> = {
  team_account: "Team account", outlay: "Paid personally", invoice: "Invoice",
};

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const { t } = useMemberLanguage();
  return (
    <Badge
      variant="secondary"
      className={status === "unpaid" ? "bg-[var(--warning)] text-[var(--warning-foreground)]" : "bg-[var(--success)] text-[var(--success-foreground)]"}
    >
      {t(PAYMENT_LABELS[status])}
    </Badge>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useMemberLanguage();
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{t(label)}</dt>
      <dd className="mt-1 font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

function Files({ details, onChanged }: { details: ManagementPurchaseDetails; onChanged: () => Promise<void> }) {
  const { t } = useMemberLanguage();
  const actions = useMemo(() => createInvoiceEvidenceApi(), []);
  return (
    <section className="space-y-3 border-t pt-4">
      <h3 className="text-sm font-medium">{t(details.documentKind === "invoice" ? "Invoice" : "Receipt")}</h3>
      {details.invoices.map((invoice) => (
        <InvoiceEvidence key={invoice.documentId} invoice={invoice} actions={actions} onChanged={onChanged} />
      ))}
      {!details.invoices.length && <p className="text-sm text-muted-foreground">{t("No files to show")}</p>}
    </section>
  );
}

export function ManagementPurchaseSheet({ record, opener, onClose, onChanged }: {
  record: ManagementPurchaseRecord | undefined;
  opener: RefObject<HTMLElement | null>;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const { language, t } = useMemberLanguage();
  const details = record?.details;
  const payment = details?.payment;
  return (
    <Sheet open={!!record} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent
        className="gap-0 overflow-hidden data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus();
        }}
      >
        {record && (
          <>
            <SheetHeader className="shrink-0 gap-3 border-b p-6 pr-14">
              <SheetDescription className="text-xs">{record.publicRef}</SheetDescription>
              <SheetTitle className="text-xl leading-snug wrap-anywhere">{record.title}</SheetTitle>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-2xl font-semibold tracking-tight tabular-nums">{formatNok(record.amountNok)}</p>
                {payment && <PaymentBadge status={payment.status} />}
              </div>
            </SheetHeader>
            <div className="min-h-0 space-y-6 overflow-y-auto p-6">
              <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-sm">
                <Fact label="Project">
                  {record.projects.length ? record.projects.map(({ id, name }) => (
                    <Link key={id} to={`/projects/${id}`} className="block underline underline-offset-4">{name}</Link>
                  )) : t("No project")}
                </Fact>
                <Fact label="Supplier">{record.supplierName}</Fact>
                <Fact label="Purchase date">{dateLabel(record.purchaseDate, language)}</Fact>
                {details && <Fact label="Payment method">{t(METHOD_LABELS[details.paymentMethod])}</Fact>}
                {payment?.status === "unpaid" && payment.dueDate && <Fact label="Payment due">{dateLabel(payment.dueDate, language)}</Fact>}
                {payment?.paidOn && <Fact label={payment.status === "reimbursed" ? "Reimbursed on" : "Paid on"}>{dateLabel(payment.paidOn, language)}</Fact>}
                {details?.documentNumber && <Fact label="Document number">{details.documentNumber}</Fact>}
              </dl>
              {record.lines.length > 1 && (
                <section className="space-y-2">
                  <h3 className="text-sm font-medium">{t("Items")}</h3>
                  <ul className="divide-y rounded-lg border px-3">
                    {record.lines.map((line) => (
                      <li key={line.id} className="flex justify-between gap-4 py-3 text-sm">
                        <span className="wrap-anywhere">{line.description}</span>
                        <span className="shrink-0 tabular-nums">{formatNok(line.amountNok)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {details && <Files key={record.id} details={details} onChanged={onChanged} />}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
