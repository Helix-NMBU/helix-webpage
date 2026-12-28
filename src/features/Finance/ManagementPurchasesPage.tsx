import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { IconArrowDown, IconArrowUp, IconBuildingStore, IconCreditCard, IconCube } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Skeleton } from "@libs/components/ui/skeleton";
import { TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { dateLabel } from "../MemberPlatform/dates";
import { DirectoryHeader } from "../MemberPlatform/DirectoryHeader";
import { FinancePageSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useMemberSessionState } from "../MemberPlatform/member-session-state";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { NoResults } from "../Workspace/DirectoryComponents";
import { RecordDirectory } from "../Workspace/RecordDirectory";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import {
  managementPurchaseRecords, matchesPurchase, sortPurchases,
  type ManagementPurchaseRecord, type PurchaseOrder, type PurchaseSort,
} from "./management-purchase-records";
import { managementPurchaseRepository } from "./management-purchase-repository";
import type { ManagementPurchaseDetails } from "./management-purchase-types";
import { ManagementPurchaseSheet, PAYMENT_LABELS, PaymentBadge } from "./ManagementPurchaseSheet";
import { formatNok } from "./money";
import { isManagementMember } from "./purchase-access";
import { RegisterPurchaseDialog } from "./RegisterPurchaseDialog";

const COLUMNS: { key: PurchaseSort; label: string; className?: string }[] = [
  { key: "title", label: "Description" },
  { key: "supplier", label: "Supplier", className: "@max-3xl:hidden" },
  { key: "project", label: "Project", className: "@max-4xl:hidden" },
  { key: "date", label: "Purchase date", className: "@max-xl:hidden" },
  { key: "payment", label: "Payment", className: "@max-2xl:hidden" },
  { key: "amount", label: "Amount", className: "text-right" },
];
const columnClass = Object.fromEntries(COLUMNS.map(({ key, className }) => [key, className])) as Record<PurchaseSort, string | undefined>;
const NEWEST_FIRST: PurchaseOrder = { key: "date", descending: true };
const NO_PROJECT = "none";

export default function ManagementPurchasesPage() {
  const workspace = useWorkspace();
  const { t } = useMemberLanguage();
  if (!workspace?.data && workspace?.loading) return <FinancePageSkeleton page="purchases" />;
  if (!workspace?.data)
    return (
      <Button variant="outline" className="self-start" onClick={() => void workspace?.refresh()}>
        {t("Try again")}
      </Button>
    );
  if (!isManagementMember(workspace.data)) return <Navigate to="/" replace />;
  return <ManagementPurchases />;
}

function ManagementPurchases() {
  const { language, t } = useMemberLanguage();
  const notify = useNotify();
  const repository = useMemo(() => managementPurchaseRepository(), []);
  const [records, setRecords] = useState<ManagementPurchaseRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [order, setOrder] = useMemberSessionState("Purchases:order", NEWEST_FIRST);
  const [openId, setOpenId] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const reload = () => setAttempt((value) => value + 1);
  useEffect(() => {
    let current = true;
    setFailed(false);
    void repository
      .load()
      .then((data) => {
        if (current) setRecords(managementPurchaseRecords(data));
      })
      .catch(() => {
        if (!current) return;
        setRecords(null);
        setFailed(true);
        notify(t("Could not load purchases"), t("Try again."), { variant: "error", href: null });
      });
    window.addEventListener("helix-workspace-updated", reload);
    return () => {
      current = false;
      window.removeEventListener("helix-workspace-updated", reload);
    };
  }, [attempt, notify, repository, t]);

  const register = (
    <RegisterPurchaseDialog repository={repository}>
      <Button size="sm" className="ml-auto">
        {t("Register a purchase")}
      </Button>
    </RegisterPurchaseDialog>
  );
  if (!records)
    return (
      <section className="people-directory" aria-label={t("Purchases")}>
        <DirectoryHeader title={t("Purchases")}>{register}</DirectoryHeader>
        {failed ? (
          <Button className="m-4 self-start" variant="outline" onClick={reload}>
            {t("Try again")}
          </Button>
        ) : (
          <Skeleton role="status" aria-label={t("Loading purchases")} className="h-32 w-full" />
        )}
      </section>
    );

  const suppliers = [...new Set(records.map(({ supplierName }) => supplierName))].sort((a, b) => a.localeCompare(b));
  const projects = new Map(records.flatMap((record) => record.projects.map(({ id, name }) => [id, name] as const)));
  const statuses = Object.keys(PAYMENT_LABELS) as ManagementPurchaseDetails["payment"]["status"][];

  function heading({ key, label, className }: (typeof COLUMNS)[number]) {
    const active = order.key === key;
    const Arrow = order.descending ? IconArrowDown : IconArrowUp;
    return (
      <TableHead key={key} className={className} aria-sort={active ? (order.descending ? "descending" : "ascending") : undefined}>
        <Button
          size="sm"
          variant="ghost"
          className="-mx-1 gap-1 px-1 text-xs font-normal"
          onClick={() => setOrder({ key, descending: active ? !order.descending : key === "date" || key === "amount" })}
        >
          {t(label)}
          {active && <Arrow className="size-3" aria-hidden="true" />}
        </Button>
      </TableHead>
    );
  }
  function row(record: ManagementPurchaseRecord) {
    const payment = record.details?.payment;
    return (
      <TableRow key={record.id} className="relative focus-within:bg-muted/50">
        <TableCell className="whitespace-normal">
          <button
            type="button"
            aria-haspopup="dialog"
            className="text-left font-medium wrap-anywhere after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring"
            onClick={(event) => {
              opener.current = event.currentTarget;
              setOpenId(record.id);
            }}
          >
            {record.title}
          </button>
          <div className="text-xs text-muted-foreground">
            {record.publicRef}
            <span className="wrap-anywhere @3xl:hidden"> · {record.supplierName}</span>
            <span className="@xl:hidden"> · {dateLabel(record.purchaseDate, language)}</span>
            {payment && <span className="@2xl:hidden"> · {t(PAYMENT_LABELS[payment.status])}</span>}
          </div>
        </TableCell>
        <TableCell className={`min-w-40! whitespace-normal wrap-anywhere ${columnClass.supplier}`}>{record.supplierName}</TableCell>
        <TableCell className={`min-w-40! whitespace-normal wrap-anywhere text-muted-foreground ${columnClass.project}`}>
          {record.projects.map(({ name }) => name).join(", ") || t("No project")}
        </TableCell>
        <TableCell className={`text-muted-foreground tabular-nums ${columnClass.date}`}>
          <time dateTime={record.purchaseDate}>{dateLabel(record.purchaseDate, language)}</time>
        </TableCell>
        <TableCell className={columnClass.payment}>{payment ? <PaymentBadge status={payment.status} /> : "—"}</TableCell>
        <TableCell className={`tabular-nums ${columnClass.amount}`}>{formatNok(record.amountNok)}</TableCell>
      </TableRow>
    );
  }

  return (
    <RecordDirectory
      title="Purchases"
      labels={{ all: "All purchases", search: "Search purchases", filter: "Filter purchases", display: "Purchase display settings" }}
      action={register}
      rows={sortPurchases(records, order)}
      matches={matchesPurchase}
      filters={[
        ...(records.every(({ details }) => details) ? [{
          key: "payment", label: t("Payment"), icon: IconCreditCard,
          value: ({ details }: ManagementPurchaseRecord) => details!.payment.status,
          choices: [{ value: "all", label: t("All payments") }, ...statuses.map((value) => ({ value, label: t(PAYMENT_LABELS[value]) }))],
        }] : []),
        {
          key: "project", label: t("Project"), icon: IconCube,
          value: (record) => (record.projects.length ? record.projects.map(({ id }) => id) : [NO_PROJECT]),
          choices: [
            { value: "all", label: t("All projects") },
            { value: NO_PROJECT, label: t("No project") },
            ...Array.from(projects, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
          ],
        },
        {
          key: "supplier", label: t("Supplier"), icon: IconBuildingStore, value: ({ supplierName }) => supplierName,
          choices: [{ value: "all", label: t("All suppliers") }, ...suppliers.map((value) => ({ value, label: value }))],
        },
      ]}
      columnCount={COLUMNS.length}
      columns={
        <TableHeader>
          <TableRow className="hover:bg-transparent">{COLUMNS.map(heading)}</TableRow>
        </TableHeader>
      }
      renderRow={row}
      empty={
        <NoResults columns={COLUMNS.length}>
          {t(records.length ? "No purchases match your filters or search." : "No purchases to show")}
        </NoResults>
      }
    >
      <ManagementPurchaseSheet
        record={records.find(({ id }) => id === openId)}
        opener={opener}
        onClose={() => setOpenId(null)}
        onChanged={async () => reload()}
      />
    </RecordDirectory>
  );
}
