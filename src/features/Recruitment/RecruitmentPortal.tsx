import { reportMemberRender } from "../MemberPlatform/performance";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { IconBriefcase, IconCalendar, IconChevronRight, IconProgress } from "@tabler/icons-react";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { useRecruitmentAccess } from "../MemberPlatform/RecruitmentAccess";
import { Button } from "@libs/components/ui/button";
import { TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { EmptyTitle } from "@libs/components/ui/empty";
import { NoResults } from "../Workspace/DirectoryComponents";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";
import { RecruitmentPageSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useRecruitmentDialogFocus } from "./use-recruitment-dialog-focus";
import { RecordDirectory } from "../Workspace/RecordDirectory";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { currentSeason } from "../../libs/lib/season";
import { PositionsPanel } from "./PositionsPanel";
import { ApplicationBoard } from "./ApplicationBoard";
import { ApplicationDetails } from "./ApplicationDetails";
import { ApplicationStageControl, StageDot } from "./ApplicationStageControl";
import { APPLICATION_STAGES, REJECTED_RETENTION_DAYS, STAGE_LABELS, type ApplicationStage } from "./stages";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@libs/components/ui/sheet";
import type { ApplicationRow } from "./website-api";

const dateOptions = { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo" } as const;
const submittedDate = {
  en: new Intl.DateTimeFormat("en-GB", dateOptions),
  nb: new Intl.DateTimeFormat("nb-NO", dateOptions),
};

export default function RecruitmentPortal() {
  const { t, language } = useMemberLanguage();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const notify = useNotify();
  const { deny, api, applications, positions, ready, loading, refresh: load, moveApplication, removeApplication, savePosition, deletePosition, setPositionVisibility } = useRecruitmentAccess();
  const { heading, opener, restoreFocus } = useRecruitmentDialogFocus();
  const [search, setSearch] = useSearchParams();
  const boardView = search.get("view") === "board";
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const sheetOpener = useRef<HTMLElement | null>(null);
  const [moving, setMoving] = useState<ReadonlySet<string>>(new Set());
  const [target, setTarget] = useState<{ row: ApplicationRow; reject: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const active = useRef(false);
  const generation = useRef(0);
  const mutation = useRef(false);
  const fail = useCallback((error: unknown) => {
    const status = error && typeof error === "object" && "status" in error ? error.status : 0;
    notify("Could not load applications", error instanceof Error ? error.message : "Please try again.", { id: "recruitment-access", variant: "error", href: null });
    if (status === 401 || status === 403) {
      generation.current += 1;
      setTarget(null);
      if (status === 403) deny();
      navigate(status === 401 ? "/login" : "/", { replace: true });
    }
  }, [navigate, notify, deny]);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; generation.current += 1; };
  }, []);
  useEffect(() => { void load(); }, [load]);
  useLayoutEffect(() => {
    if (!loading) return reportMemberRender(pathname, ready ? "usable" : "failed");
  }, [pathname, loading, ready]);
  const download = async (row: ApplicationRow, kind: "cv" | "photo") => {
    const current = generation.current;
    setDownloading(`${row.id}-${kind}`);
    try {
      const result = await api.file(row.id, kind);
      if (!active.current || current !== generation.current) return;
      // The bucket serves an attachment; no signed links are persisted or cached.
      const link = document.createElement("a");
      link.href = result.url; link.rel = "noreferrer"; link.download = "";
      document.body.append(link); link.click(); link.remove();
    } catch (error) { if (active.current) fail(error); }
    finally { if (active.current) setDownloading(null); }
  };
  const confirm = async () => {
    if (!target || mutation.current) return;
    const current = generation.current;
    mutation.current = true; setBusy(true);
    try {
      if (target.reject) {
        // After a conflict and reload, retry from the stage that is now saved.
        await moveApplication(applications.find(row => row.id === target.row.id) ?? target.row, "rejected");
        if (active.current && current === generation.current) setTarget(null);
        return;
      }
      const result = await removeApplication(target.row.id);
      if (!active.current || current !== generation.current) return;
      setTarget(null);
      setSheetId(null);
      if (result.cleanupPending) notify("File deletion pending", "Contact Helix to complete cleanup.", { variant: "warning", href: null });
    } catch { /* The session provider reports failures and retains the application. */ }
    finally { mutation.current = false; if (active.current) setBusy(false); }
  };
  const formatDate = (date: Date) => submittedDate[language].format(date);
  const askToReject = (row: ApplicationRow, from: HTMLElement | null) => { opener.current = from; setTarget({ row, reject: true }); };
  const askToDelete = (row: ApplicationRow, from: HTMLElement | null) => { opener.current = from; setTarget({ row, reject: false }); };
  const move = async (row: ApplicationRow, stage: ApplicationStage, from: HTMLElement | null) => {
    if (stage === row.stage || moving.has(row.id)) return;
    if (stage === "rejected") return askToReject(row, from);
    setMoving(ids => new Set(ids).add(row.id));
    try { await moveApplication(row, stage); }
    catch { /* The session provider reports failures and the saved stage stays visible. */ }
    finally { if (active.current) setMoving(ids => new Set([...ids].filter(id => id !== row.id))); }
  };
  const details = (row: ApplicationRow) => <ApplicationDetails row={row} busy={busy || moving.has(row.id)} downloading={downloading}
    formatDate={formatDate} onDownload={(item, kind) => void download(item, kind)} onDelete={askToDelete} onReject={askToReject} />;
  if (loading) return <RecruitmentPageSkeleton />;
  if (!ready) return <Button className="self-start" variant="outline" onClick={() => void load()}>{t("Try again")}</Button>;
  if (pathname.replace(/\/$/, "") === "/recruiting/positions") {
    return <PositionsPanel positions={positions} loading={loading} onSave={savePosition} onDelete={deletePosition}
      onVisibilityChange={setPositionVisibility} loadContactMembers={api.contactMembers} />;
  }
  const seasons = [...new Set([currentSeason(), ...applications.map(a => a.season)])].sort().reverse();
  const titles = new Map<string, string>();
  for (const row of applications) {
    const id = row.position_id || row.position_title;
    if (!titles.has(id)) titles.set(id, row.position_title);
  }
  const sheetRow = applications.find(row => row.id === sheetId);
  return (
    <RecordDirectory
      columnCount={6}
      board={{
        active: boardView,
        onChange: active => setSearch(previous => {
          const next = new URLSearchParams(previous);
          if (active) next.set("view", "board"); else next.delete("view");
          return next;
        }, { replace: true }),
        render: rows => <ApplicationBoard rows={rows} isMoving={id => moving.has(id)} formatDate={formatDate}
          onOpen={(row, from) => { sheetOpener.current = from; setSheetId(row.id); }} onMove={(row, stage, from) => void move(row, stage, from)} />,
      }}
      headingRef={heading}
      title="Applications"
      labels={{ all: "All applications", search: "Search applications", filter: "Filter applications", display: "Application display settings" }}
      rows={applications}
      initialFilters={{ season: currentSeason() }}
      filters={[
        {
          key: "stage", label: t("Stage"), icon: IconProgress, value: row => row.stage,
          choices: [
            { value: "all", label: t("All stages") },
            ...APPLICATION_STAGES.map(value => ({ value, label: t(STAGE_LABELS[value]), icon: <StageDot stage={value} /> })),
          ],
        },
        {
          key: "position", label: t("Position"), icon: IconBriefcase, value: row => row.position_id || row.position_title,
          choices: [
            { value: "all", label: t("All positions") },
            ...Array.from(titles, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
          ],
        },
        {
          key: "season", label: t("Season"), icon: IconCalendar, value: row => row.season,
          choices: [{ value: "all", label: t("All seasons") }, ...seasons.map(value => ({ value, label: value }))],
        },
      ]}
      matches={(row, query) => [row.full_name, row.email, row.position_title, row.study_program, row.study_program_other ?? ""].some(value => value.toLowerCase().includes(query))}
      columns={
        <TableHeader>
          <TableRow>
            <TableHead className="@2xl:w-[34%]! @4xl:w-[30%]!">{t("Name")}</TableHead>
            <TableHead className="hidden w-[27%] @2xl:table-cell">{t("Position")}</TableHead>
            <TableHead className="hidden @4xl:table-cell">{t("Study program")}</TableHead>
            <TableHead className="hidden @2xl:table-cell">{t("Season")}</TableHead>
            <TableHead>{t("Stage")}</TableHead>
            <TableHead className="hidden text-right @2xl:table-cell">{t("Submitted")}</TableHead>
          </TableRow>
        </TableHeader>
      }
      renderRow={row => {
            const expanded = openId === row.id;
            const detailsId = "application-" + row.id;
            return (
              <Fragment key={row.id}>
                <TableRow className="relative focus-within:bg-muted/50">
                  <TableCell className="whitespace-normal">
                    <button
                      type="button"
                      className="group flex items-center gap-2 text-left font-medium after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring"
                      aria-expanded={expanded}
                      aria-controls={detailsId}
                      onClick={() => setOpenId(expanded ? null : row.id)}
                    >
                      <IconChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground group-aria-expanded:rotate-90" />
                      <span aria-hidden="true"><MemberAvatar member={{ id: row.id, name: row.full_name }} /></span>
                      <span className="wrap-anywhere">
                        {row.full_name}
                        <span className="mt-0.5 block text-xs font-normal text-muted-foreground @2xl:hidden">{row.position_title} · {row.season} · {formatDate(new Date(row.created_at))}</span>
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className="hidden wrap-anywhere whitespace-normal text-muted-foreground @2xl:table-cell">{row.position_title}</TableCell>
                  <TableCell className="hidden wrap-anywhere whitespace-normal text-muted-foreground @4xl:table-cell">{row.study_program_other || row.study_program}</TableCell>
                  <TableCell className="hidden text-muted-foreground @2xl:table-cell">{row.season}</TableCell>
                  <TableCell>
                    <div className="relative z-10 w-fit">
                      <ApplicationStageControl row={row} busy={busy || moving.has(row.id)} onMove={(item, stage, from) => void move(item, stage, from)} />
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-right text-muted-foreground tabular-nums @2xl:table-cell">
                    <time dateTime={row.created_at}>{formatDate(new Date(row.created_at))}</time>
                  </TableCell>
                </TableRow>
                {expanded && (
                  <TableRow id={detailsId} className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={6} className="wrap-anywhere whitespace-normal">
                      {details(row)}
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
      }}
      empty={
            <NoResults columns={6}>
              <EmptyTitle className="text-sm font-medium tracking-normal">{t("No applications found.")}</EmptyTitle>
              {t("Try changing your filters or search.")}
            </NoResults>
      }
    >
      <Sheet open={!!sheetRow} onOpenChange={open => { if (!open) setSheetId(null); }}>
        <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
          onCloseAutoFocus={event => { event.preventDefault(); (sheetOpener.current?.isConnected ? sheetOpener.current : heading.current)?.focus(); }}>
          {sheetRow && <>
            <SheetHeader>
              <SheetTitle>{sheetRow.full_name}</SheetTitle>
              <SheetDescription>{sheetRow.position_title} · {sheetRow.season}</SheetDescription>
            </SheetHeader>
            <div className="grid gap-2 px-4 pb-4 text-sm wrap-anywhere">
              <div><span className="text-muted-foreground">{t("Stage")}</span>
                <ApplicationStageControl row={sheetRow} busy={busy || moving.has(sheetRow.id)} onMove={(item, stage, from) => void move(item, stage, from)} /></div>
              {details(sheetRow)}
            </div>
          </>}
        </SheetContent>
      </Sheet>
      <Dialog open={target !== null} onOpenChange={open => { if (!open && !busy) setTarget(null); }}>
        <DialogContent onCloseAutoFocus={restoreFocus} showCloseButton={!busy} onEscapeKeyDown={e => { if (busy) e.preventDefault(); }} onPointerDownOutside={e => { if (busy) e.preventDefault(); }}>
          <DialogHeader>
            <DialogTitle>{t(target?.reject ? "Reject {name}?" : "Delete {name}?", { name: target?.row.full_name ?? "" })}</DialogTitle>
            <DialogDescription>
              {target?.reject
                ? t("The application and its files are kept for {days} days, then deleted automatically.", { days: REJECTED_RETENTION_DAYS })
                : t("This removes the application and its files. This cannot be undone.")}{" "}
              {t(target?.reject ? "A rejection email is sent only when email delivery is enabled for this recipient." : "No email will be sent.")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setTarget(null)}>{t("Cancel")}</Button>
            <Button variant="destructive" className="text-[color:color-mix(in_srgb,var(--destructive)_68%,var(--foreground))]" disabled={busy} onClick={() => void confirm()}>
              {t(busy ? target?.reject ? "Rejecting…" : "Removing…" : target?.reject ? "Reject application" : "Delete application")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </RecordDirectory>
  );
}
