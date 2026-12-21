import { DirectoryHeader } from "../MemberPlatform/DirectoryHeader";
import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Skeleton } from "@libs/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { FinancePageSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import "../Workspace/people-directory.css";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { managementPurchaseRepository } from "./management-purchase-repository";
import type { ManagementPurchaseLine } from "./management-purchase-types";
import { isManagementMember } from "./purchase-access";
import { RegisterPurchaseDialog } from "./RegisterPurchaseDialog";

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
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const repository = useMemo(() => managementPurchaseRepository(), []);
  const [lines, setLines] = useState<ManagementPurchaseLine[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    const refresh = () => setAttempt((value) => value + 1);
    setFailed(false);
    void repository
      .load()
      .then((data) => {
        if (current) setLines(data.purchases);
      })
      .catch(() => {
        if (!current) return;
        setLines(null);
        setFailed(true);
        notify(t("Could not load purchases"), t("Try again."), { variant: "error", href: null });
      });
    window.addEventListener("helix-workspace-updated", refresh);
    return () => {
      current = false;
      window.removeEventListener("helix-workspace-updated", refresh);
    };
  }, [attempt, notify, repository, t]);

  return (
    <section className="people-directory @container" aria-label={t("Purchases")}>
      <DirectoryHeader
        title={t("Purchases")}
        count={lines ? new Set(lines.map((line) => line.purchaseId)).size : undefined}
      >
        <RegisterPurchaseDialog repository={repository}>
          <Button size="sm" className="ml-auto">
            {t("Register a purchase")}
          </Button>
        </RegisterPurchaseDialog>
      </DirectoryHeader>
      {failed ? (
        <Button className="m-4 self-start" variant="outline" onClick={() => setAttempt((value) => value + 1)}>
          {t("Try again")}
        </Button>
      ) : !lines ? (
        <Skeleton role="status" aria-label={t("Loading purchases")} className="h-32 w-full" />
      ) : !lines.length ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{t("No purchases to show")}</p>
      ) : (
        <Table aria-label={t("Purchases")} className="min-w-0!">
          <TableHeader>
            <TableRow>
              <TableHead className="w-auto!">{t("Purchase date")}</TableHead>
              <TableHead className="@max-3xl:hidden">{t("Reference")}</TableHead>
              <TableHead className="@max-3xl:hidden">{t("Supplier")}</TableHead>
              <TableHead className="w-full">{t("Description")}</TableHead>
              <TableHead className="text-right">{t("Amount (NOK)")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell>
                  {line.purchaseDate}
                  <div className="text-xs text-muted-foreground @3xl:hidden"><span className="sr-only">{t("Reference")} </span>{line.publicRef}</div>
                </TableCell>
                <TableCell className="@max-3xl:hidden">{line.publicRef}</TableCell>
                <TableCell className="min-w-40! whitespace-normal wrap-anywhere @max-3xl:hidden">{line.supplierName}</TableCell>
                <TableCell className="whitespace-normal wrap-anywhere">
                  {line.description}
                  <div className="text-xs text-muted-foreground @3xl:hidden"><span className="sr-only">{t("Supplier")} </span>{line.supplierName}</div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{line.amountNok}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
