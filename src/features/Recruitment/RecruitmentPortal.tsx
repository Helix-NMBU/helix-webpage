import { reportMemberRender } from "../MemberPlatform/performance";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useLocation, useNavigate } from "react-router-dom";
import { IconBriefcase, IconCalendar, IconChevronRight } from "@tabler/icons-react";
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
  const { deny, api, applications, positions, ready, loading, refresh: load, removeApplication, savePosition, deletePosition, setPositionVisibility } = useRecruitmentAccess();
  const { heading, opener, restoreFocus } = useRecruitmentDialogFocus();
  const [openId, setOpenId] = useState<string | null>(null);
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
      const result = await removeApplication(target.row.id, target.reject);
      if (!active.current || current !== generation.current) return;
      setTarget(null);
      notify("Application removed", result.emailStatus === "sent" ? "Rejection email sent." : "No email was sent.", { variant: "success", href: null });
      if (result.cleanupPending) notify("File deletion pending", "Contact Helix to complete cleanup.", { variant: "warning", href: null });
    } catch { /* The session provider reports failures and retains the application. */ }
    finally { mutation.current = false; if (active.current) setBusy(false); }
  };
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
  return (
    <RecordDirectory
      headingRef={heading}
      title="Applications"
      labels={{ all: "All applications", search: "Search applications", filter: "Filter applications", display: "Application display settings" }}
      rows={applications}
      initialFilters={{ season: currentSeason() }}
      filters={[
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
            <TableHead className="@2xl:w-[40%]! @4xl:w-[34%]!">{t("Name")}</TableHead>
            <TableHead className="hidden w-[27%] @2xl:table-cell">{t("Position")}</TableHead>
            <TableHead className="hidden @4xl:table-cell">{t("Study program")}</TableHead>
            <TableHead className="hidden @2xl:table-cell">{t("Season")}</TableHead>
            <TableHead className="text-right">{t("Submitted")}</TableHead>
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
                        <span className="mt-0.5 block text-xs font-normal text-muted-foreground @2xl:hidden">{row.position_title} · {row.season}</span>
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className="hidden wrap-anywhere whitespace-normal text-muted-foreground @2xl:table-cell">{row.position_title}</TableCell>
                  <TableCell className="hidden wrap-anywhere whitespace-normal text-muted-foreground @4xl:table-cell">{row.study_program_other || row.study_program}</TableCell>
                  <TableCell className="hidden text-muted-foreground @2xl:table-cell">{row.season}</TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">
                    <time dateTime={row.created_at}>{submittedDate[language].format(new Date(row.created_at))}</time>
                  </TableCell>
                </TableRow>
                {expanded && (
                  <TableRow id={detailsId} className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={5} className="wrap-anywhere whitespace-normal">
                      <dl className="grid gap-4 py-3 text-sm @2xl:grid-cols-2">
                        <div><dt className="text-muted-foreground">{t("Email")}</dt><dd><a className="underline" href={`mailto:${row.email}`}>{row.email}</a></dd></div>
                        <div><dt className="text-muted-foreground">{t("Phone")}</dt><dd>{row.phone}</dd></div>
                        <div><dt className="text-muted-foreground">{t("Study program")}</dt><dd>{row.study_program_other || row.study_program}</dd></div>
                        <div><dt className="text-muted-foreground">{t("Study year")}</dt><dd>{row.year_of_study}</dd></div>
                        <div className="@2xl:col-span-2"><dt className="text-muted-foreground">{t("Motivation")}</dt><dd className="max-w-prose whitespace-pre-wrap">{row.motivation}</dd></div>
                        <div className="@2xl:col-span-2"><dt className="text-muted-foreground">{t("Other departments")}</dt><dd>{row.interested_departments.join(", ") || t("None selected")}</dd></div>
                      </dl>
                      <div className="flex flex-wrap gap-2 py-2">
                        <Button size="sm" variant="outline" disabled={downloading !== null} onClick={() => void download(row, "cv")}>{t(downloading === row.id + "-cv" ? "Preparing CV…" : "Download CV")}</Button>
                        {row.photo_path && <Button size="sm" variant="outline" disabled={downloading !== null} onClick={() => void download(row, "photo")}>{t(downloading === row.id + "-photo" ? "Preparing photo…" : "Download photo")}</Button>}
                        <Button size="sm" variant="outline" disabled={busy} onClick={event => { opener.current = event.currentTarget; setTarget({ row, reject: false }); }}>{t("Delete application")}</Button>
                        <Button size="sm" variant="destructive" className="text-[color:color-mix(in_srgb,var(--destructive)_68%,var(--foreground))]" disabled={busy} onClick={event => { opener.current = event.currentTarget; setTarget({ row, reject: true }); }}>{t("Reject application")}</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
      }}
      empty={
            <NoResults columns={5}>
              <EmptyTitle className="text-sm font-medium tracking-normal">{t("No applications found.")}</EmptyTitle>
              {t("Try changing your filters or search.")}
            </NoResults>
      }
    >
      <Dialog open={target !== null} onOpenChange={open => { if (!open && !busy) setTarget(null); }}>
        <DialogContent onCloseAutoFocus={restoreFocus} showCloseButton={!busy} onEscapeKeyDown={e => { if (busy) e.preventDefault(); }} onPointerDownOutside={e => { if (busy) e.preventDefault(); }}>
          <DialogHeader>
            <DialogTitle>{t(target?.reject ? "Reject {name}?" : "Delete {name}?", { name: target?.row.full_name ?? "" })}</DialogTitle>
            <DialogDescription>
              {t("This removes the application and its files. This cannot be undone.")}{" "}
              {t(target?.reject ? "A rejection email is sent only when email delivery is enabled for this recipient." : "No email will be sent.")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setTarget(null)}>{t("Cancel")}</Button>
            <Button variant="destructive" className="text-[color:color-mix(in_srgb,var(--destructive)_68%,var(--foreground))]" disabled={busy} onClick={() => void confirm()}>
              {t(busy ? "Removing…" : target?.reject ? "Reject application" : "Delete application")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </RecordDirectory>
  );
}
