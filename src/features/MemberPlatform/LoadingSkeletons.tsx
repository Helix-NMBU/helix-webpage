import { taskScopeForPath, taskScopes } from "../ProjectManagement/task-scopes";
import { DirectoryHeader } from "./DirectoryHeader";
import { useMemberLanguage } from "./MemberLanguage";
import { Skeleton } from "@libs/components/ui/skeleton";
import { useLocation } from "react-router-dom";
import type { FinancePageId } from "../Finance/routes";
import { vehicleCatalogPath } from "../VehicleCatalog/access";

function Rows({ columns = 4, rows = 4 }: { columns?: number; rows?: number }) {
  return <div className="overflow-hidden rounded-xl border bg-card">
    <div className="grid gap-4 border-b px-4 py-3" style={{ gridTemplateColumns: `2fr repeat(${columns - 1}, minmax(0, 1fr))` }} aria-hidden="true">
      {Array.from({ length: columns }, (_, index) => <Skeleton key={index} className="h-3 w-3/4" />)}
    </div>
    {Array.from({ length: rows }, (_, row) => <div key={row} className="grid items-center gap-4 border-b px-4 py-4 last:border-0" style={{ gridTemplateColumns: `2fr repeat(${columns - 1}, minmax(0, 1fr))` }} aria-hidden="true">
      {Array.from({ length: columns }, (_, column) => <Skeleton key={column} className={`h-4 ${column === 0 ? "w-4/5" : "w-2/3"}`} />)}
    </div>)}
  </div>;
}
function Board() {
  return <div className="flex gap-3 overflow-hidden" aria-hidden="true">{[0, 1, 2].map(column => <div key={column} className="w-[22rem] flex-none space-y-3 rounded-xl bg-muted/60 p-3 dark:bg-black/20"><Skeleton className="h-4 w-24" />{[0, 1, 2].map(card => <div key={card} className="space-y-3 rounded-lg border bg-card p-4"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-2/3" /><div className="flex justify-between"><Skeleton className="h-5 w-16 rounded-full" /><Skeleton className="size-6 rounded-full" /></div></div>)}</div>)}</div>;
}
export function HomeRowsSkeleton({ label }: { label: string }) {
  const { t } = useMemberLanguage();
  return <div role="status" aria-label={t(label)} className="space-y-4">
    {[0, 1, 2].map(row => <div key={row} className="flex justify-between gap-4" aria-hidden="true"><div className="w-3/5 space-y-2"><Skeleton className="h-3.5 w-4/5" /><Skeleton className="h-3 w-1/2" /></div><Skeleton className="h-3 w-20" /></div>)}
  </div>;
}
export function HomeSkeleton() {
  const { t } = useMemberLanguage();
  return <div role="status" aria-label={t("Loading Home")} className="mx-auto flex w-full max-w-4xl flex-col gap-4 lg:min-h-[31rem] lg:flex-1 lg:[@media(min-height:50rem)]:pt-8">
    <Skeleton className="mt-1 h-8 w-64 max-w-full" />
    <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-60 rounded-xl lg:col-span-2" /><Skeleton className="h-68 rounded-xl" /><Skeleton className="h-68 rounded-xl" /></div>
  </div>;
}
export function TaskListSkeleton({ label = "Loading tasks", title = "Tasks", board = false, personal = false, moduleTitle, department = false }: { label?: string; title?: string; board?: boolean; personal?: boolean; moduleTitle?: string; department?: boolean }) {
  return <section role="status" aria-label={label} className={`space-y-4 ${personal ? "mx-auto w-full max-w-7xl py-5" : "min-w-0"}`}>
    {moduleTitle ? (
      <DirectoryHeader className="-mx-4 -mt-4" title={moduleTitle}><Skeleton className="ml-auto h-6 w-24" /></DirectoryHeader>
    ) : (
      <div className="flex items-center justify-between gap-3"><h1 className={personal || department ? "sr-only" : "text-xl font-medium"}>{title}</h1><div className="ml-auto flex gap-2"><Skeleton className="h-8 w-20" /><Skeleton className="h-8 w-8" /></div></div>
    )}
    {!personal && <Skeleton className="h-9 w-full max-w-sm" />}
    {board ? <Board /> : <Rows columns={personal ? 5 : 4} />}
  </section>;
}
export function SeasonOverviewSkeleton() {
  return <section role="status" aria-label="Loading Season Overview" className="-m-4 min-w-0 space-y-6 p-3">
    <h1 className="sr-only">Season Overview</h1>
    <section className="space-y-3"><h2 className="text-base font-medium">Progress</h2><div className="space-y-3 rounded-xl border bg-card p-4"><div className="flex h-44 gap-3" aria-hidden="true"><div className="flex flex-col justify-between py-1">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-2 w-5" />)}</div><div className="flex-1 border-b border-l"><div className="flex h-full flex-col justify-between">{[0, 1, 2, 3].map(i => <div key={i} className="border-t border-dashed border-muted-foreground/15" />)}</div></div></div><div className="flex flex-wrap gap-4">{[0, 1, 2].map(i => <Skeleton key={i} className="h-3 w-24" />)}</div><Skeleton className="h-4 w-20" /><Rows columns={5} rows={3} /></div></section>
    <section className="space-y-3"><h2 className="text-base font-medium">Projects</h2><Rows columns={5} rows={3} /></section>
    <section className="space-y-3"><h2 className="text-base font-medium">Upcoming Milestones</h2><Rows columns={4} rows={2} /></section>
  </section>;
}
export function TaskDetailSkeleton() {
  return <section role="status" aria-label="Loading task" className="flex min-h-0 min-w-0 flex-1 flex-col">
    <div className="flex justify-between pb-4"><Skeleton className="h-8 w-16" /><Skeleton className="h-8 w-24" /></div>
    <div className="grid min-w-0 flex-1 gap-6 md:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="space-y-7 px-2 pt-4 md:px-6"><Skeleton className="h-7 w-2/3" /><div className="space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-3/5" /></div></div>
      <aside className="rounded-xl border bg-card p-4 md:mr-2"><h2 className="mb-5 text-sm font-medium text-muted-foreground">Properties</h2><div className="space-y-5">{[0, 1, 2, 3, 4, 5].map(index => <div key={index} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3"><Skeleton className="h-3 w-16" /><Skeleton className="h-4 w-28 max-w-full" /></div>)}</div></aside>
    </div>
  </section>;
}
export function FinanceContentSkeleton({ page, label = "Loading finance page", canRegister = false }: { page: FinancePageId; label?: string; canRegister?: boolean }) {
  return <div role="status" aria-label={label} className="space-y-6">
    <div className="flex justify-between gap-4"><Skeleton className="h-5 w-40" /><Skeleton className="h-8 w-28" /></div>
    {page === "purchases" ? <>{canRegister && <div className="space-y-5 rounded-lg border p-6"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-2/3" /><div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map(i => <div key={i} className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-9 w-full" /></div>)}</div><Skeleton className="h-9 w-32" /></div>}<Rows columns={4} rows={3} /></> : page === "financing" ? <div className="space-y-4">{[0, 1, 2].map(i => <div key={i} className="space-y-3 rounded-xl border p-5"><div className="flex justify-between"><Skeleton className="h-5 w-44" /><Skeleton className="h-8 w-20" /></div><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/3" /></div>)}</div> : <div className="space-y-6">{[0, 1, 2].map(i => <section key={i} className="space-y-3"><Skeleton className="h-6 w-40" /><div className="flex flex-wrap gap-4">{[0, 1, 2, 3].map(j => <Skeleton key={j} className="h-4 w-28" />)}</div><Skeleton className="h-4 w-48" />{page === "budgets" ? <><div className="space-y-2 pt-3"><Skeleton className="h-5 w-32" /><Skeleton className="h-4 w-2/3" /></div><Rows columns={4} rows={2} /></> : <Skeleton className="h-8 w-28" />}</section>)}</div>}
  </div>;
}
export function RecruitmentPageSkeleton({ label }: { label?: string }) {
  const { t } = useMemberLanguage();
  const positions = useLocation().pathname.replace(/\/$/, "") === "/recruiting/positions";
  return <section role="status" aria-label={t(label ?? (positions ? "Loading positions" : "Loading applications"))} className="-m-4">
    <DirectoryHeader title={t(positions ? "Positions" : "Applications")}>
      <Skeleton className="ml-2 h-3 w-5" />
      {positions && <Skeleton className="ml-auto h-6 w-24" />}
    </DirectoryHeader>
    <div className="flex h-11 items-center justify-between px-2"><Skeleton className="h-7 w-28 rounded-full" /><Skeleton className="h-7 w-48" /></div>
    <div className="grid grid-cols-[2fr_1fr_5rem] gap-x-8 gap-y-7 px-5 pt-2" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => <Skeleton key={i} className="h-4 w-3/4" />)}
    </div>
  </section>;
}
export function FinancePageSkeleton({ page, label = "Loading finance" }: { page: FinancePageId; label?: string }) {
  const { t } = useMemberLanguage();
  if (page === "purchases") return <section role="status" aria-label={t("Loading purchases")} className="-m-4">
    <DirectoryHeader title={t("Purchases")}>
      <Skeleton className="ml-auto h-6 w-32" />
    </DirectoryHeader>
    <Rows columns={5} />
  </section>;
  return <section role="status" aria-label={label} className="-m-4 min-w-0 space-y-6 p-3"><h1 className="sr-only">{page === "overview" ? "Income & Spend" : "Budgets"}</h1><FinanceContentSkeleton page={page} /></section>;
}
export function SignatureSkeleton({ editor = false }: { editor?: boolean }) {
  return <div role="status" aria-label="Loading signature" className="space-y-3">{editor && <><div className="flex justify-between"><Skeleton className="h-5 w-40" /><Skeleton className="h-8 w-28" /></div>{[0, 1, 2].map(i => <div key={i} className="flex items-center justify-between rounded-md border p-3"><Skeleton className="h-4 w-36" /><Skeleton className="h-4 w-14" /></div>)}</>}<div className="flex items-start gap-4 rounded-md border p-4"><Skeleton className="size-12 rounded" /><div className="space-y-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-3 w-28" /><Skeleton className="h-3 w-40" /></div></div></div>;
}
export function AgreementsSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading agreements")} className="-m-4">
    <DirectoryHeader title={t("Agreements")} />
    <Skeleton className="m-4 h-7 w-44" />
    <Rows columns={9} />
  </section>;
}
export function RowsSkeleton({ label, columns, rows }: { label: string; columns?: number; rows?: number }) {
  const { t } = useMemberLanguage();
  return <div role="status" aria-label={t(label)}><Rows columns={columns} rows={rows} /></div>;
}
export function TextSkeleton({ label, lines = 3, className = "" }: { label: string; lines?: number; className?: string }) {
  const { t } = useMemberLanguage();
  return <div role="status" aria-label={t(label)} className={`space-y-3 ${className}`}>
    {Array.from({ length: lines }, (_, i) => <Skeleton key={i} className={`h-4 ${i % 3 === 0 ? "w-4/5" : i % 3 === 1 ? "w-3/5" : "w-2/3"}`} />)}
  </div>;
}
export function PartnerDirectorySkeleton({ title }: { title: "Companies" | "Contacts" }) {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading {title}", { title: t(title) })} className="-m-4 min-w-0 overflow-hidden">
    <h1 className="sr-only">{t(title)}</h1>
    <div className="divide-y divide-border/70 border-b border-border/70">
      <div className="flex gap-3 px-3 py-2.5"><Skeleton className="h-7 w-32" /><Skeleton className="h-7 w-32" /><Skeleton className="ml-auto h-7 w-28" /></div>
      <div className="flex gap-2 px-3 py-2.5"><Skeleton className="h-7 w-24" /><Skeleton className="h-7 w-20" /></div>
    </div>
    <div className="divide-y" aria-hidden="true">{Array.from({ length: 10 }, (_, row) => <div key={row} className="grid grid-cols-[2fr_repeat(5,minmax(0,1fr))] gap-6 px-4 py-3">
      {[0, 1, 2, 3, 4, 5].map(column => <Skeleton key={column} className={`h-4 ${column ? "w-2/3" : "w-4/5"}`} />)}
    </div>)}</div>
  </section>;
}
export function PipelineSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading {title}", { title: t("Pipeline") })} className="-m-4 min-w-0 overflow-hidden">
    <h1 className="sr-only">{t("Pipeline")}</h1>
    <div className="divide-y divide-border/70 border-b border-border/70">
      <div className="flex gap-3 px-3 py-2.5"><Skeleton className="h-7 w-32" /><Skeleton className="h-7 w-32" /><Skeleton className="ml-auto h-7 w-28" /></div>
      <div className="flex gap-2 px-3 py-2.5"><Skeleton className="h-7 w-24" /><Skeleton className="h-7 w-20" /></div>
    </div>
    <div className="m-3 flex gap-3 overflow-hidden" aria-hidden="true">{[3, 2, 2, 1, 1, 1].map((cards, column) => <div key={column} className="min-h-[60vh] w-80 shrink-0 rounded-lg bg-muted/60 p-3">
      <Skeleton className="mb-4 h-5 w-28" />
      <div className="space-y-3">{Array.from({ length: cards }, (_, card) => <div key={card} className="space-y-3 rounded-lg border bg-card p-3"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-1/3" /></div>)}</div>
    </div>)}</div>
  </section>;
}
export function AgreementDetailSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading agreement")} className="mx-auto w-full max-w-5xl space-y-6 p-2">
    <Skeleton className="h-8 w-36" />
    <div className="space-y-2"><Skeleton className="h-9 w-64 max-w-full" /><Skeleton className="h-4 w-44" /></div>
    <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className="space-y-3 rounded-xl border bg-card p-5"><Skeleton className="h-4 w-28" /><Skeleton className="h-6 w-24" /></div>)}</div>
    <div className="flex gap-6 border-b pb-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-5 w-24" />)}</div>
    <Rows columns={3} />
  </section>;
}
export function BomSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading {title}", { title: t("Parts") })} className="min-w-0 space-y-3">
    <div className="flex items-center gap-1.5"><Skeleton className="mr-auto h-8 w-32" />{[1, 2, 3].map(item => <Skeleton key={item} className="size-8 rounded-full" />)}<Skeleton className="h-8 w-16" /></div>
    <div className="flex gap-1">{["w-14", "w-28", "w-32", "w-20", "w-18"].map((width, index) => <Skeleton key={index} className={`h-8 rounded-full ${width}`} />)}</div>
    <Rows columns={5} />
  </section>;
}
export function VehicleSystemsSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading {title}", { title: t("Vehicle systems") })} className="space-y-4">
    <div className="flex items-center justify-between gap-3"><Skeleton className="h-4 w-80 max-w-full" /><Skeleton className="size-9" /></div>
    <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="space-y-4 rounded-xl border bg-card p-4"><Skeleton className="h-4 w-36" /><Skeleton className="h-3 w-4/5" /><Skeleton className="h-3 w-1/2" /></div>)}</div>
  </section>;
}
export function MemberDetailSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading member")} className="min-w-0 flex-1">
    <div className="people-directory-heading flex h-member-header items-center gap-2 border-b px-3"><Skeleton className="size-5 rounded-full" /><Skeleton className="h-4 w-36" /></div>
    <div className="flex h-11 items-center gap-1.5 px-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-7 w-20 rounded-full" />)}</div>
    <div className="divide-y px-2">{[0, 1, 2, 3, 4, 5].map(i => <div key={i} className="flex items-center gap-3 px-3 py-3"><Skeleton className="size-4" /><Skeleton className="h-4 w-1/2" /><Skeleton className="ml-auto h-4 w-16" /></div>)}</div>
  </section>;
}
function UserGuideSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading {title}", { title: t("User Guide") })} className="mx-auto w-full max-w-3xl space-y-6 px-2 py-6 sm:px-6">
    <Skeleton className="h-9 w-full" />
    {[0, 1, 2].map(i => <div key={i} className="space-y-3"><Skeleton className="h-4 w-32" /><div className="grid gap-x-8 gap-y-5 border-t pt-4 sm:grid-cols-2">{[0, 1, 2, 3].map(j => <div key={j} className="space-y-2"><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-1/2" /></div>)}</div></div>)}
  </section>;
}
function ChatSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading chat")} className="mx-auto flex min-h-[70vh] w-full max-w-3xl flex-col gap-6 px-2 py-6 sm:px-6">
    <Skeleton className="ml-auto h-10 w-1/2 rounded-xl" />
    <div className="space-y-3"><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /><Skeleton className="h-4 w-3/5" /></div>
    <Skeleton className="mt-auto h-24 w-full rounded-xl" />
  </section>;
}
function PartnerRequestsSkeleton() {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading {title}", { title: t("Partner requests") })} className="space-y-6">
    <Skeleton className="h-4 w-80 max-w-full" />
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
      <div className="space-y-5 rounded-xl border bg-card p-6"><Skeleton className="h-5 w-24" /><Skeleton className="h-9 w-full" />{[0, 1, 2].map(i => <div key={i} className="space-y-2"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-1/2" /></div>)}</div>
      <div className="rounded-xl border bg-card p-6"><Skeleton className="h-4 w-2/3" /></div>
    </div>
  </section>;
}
export function ReviewCardsSkeleton({ label }: { label: string }) {
  const { t } = useMemberLanguage();
  return <div role="status" aria-label={t(label)} className="space-y-5">
    {[0, 1].map(i => <div key={i} className="space-y-4 rounded-xl border bg-card p-6"><Skeleton className="h-5 w-56 max-w-full" /><Skeleton className="h-4 w-40" /><Skeleton className="h-8 w-32" /></div>)}
  </div>;
}
export function CalendarSkeleton({ week = false }: { week?: boolean }) {
  const { t } = useMemberLanguage();
  return <section role="status" aria-label={t("Loading calendar")} className="min-w-0 px-1 py-2">
    <h1 className="sr-only">{t("Calendar")}</h1>
    <div className="mb-4 flex items-center gap-2"><Skeleton className="h-6 w-36" /><Skeleton className="h-8 w-16" /><Skeleton className="ml-auto h-8 w-24" /></div>
    {week ? <div className="h-[calc(100dvh-13rem)] min-h-96 lg:h-[calc(100dvh-10.5rem)] overflow-hidden rounded-xl border" aria-hidden="true">
      <div className="h-16 border-b" />
      <div className="grid h-full grid-cols-[3.25rem_repeat(7,minmax(0,1fr))]">{Array.from({ length: 8 }, (_, i) => <div key={i} className="border-l p-1.5 first:border-l-0">{i > 0 && i % 2 === 0 && <Skeleton className="mt-24 h-12" />}</div>)}</div>
    </div> : <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="overflow-hidden rounded-xl border" aria-hidden="true">
        <div className="h-9 bg-muted/40" />
        <div className="grid grid-cols-7">{Array.from({ length: 42 }, (_, i) => <div key={i} className="h-[clamp(5rem,11vh,9rem)] border-t border-l p-2 [&:nth-child(7n+1)]:border-l-0"><Skeleton className="size-4" /></div>)}</div>
      </div>
      <div className="space-y-3"><Skeleton className="h-4 w-36" /><Skeleton className="h-3 w-24" /><Skeleton className="h-16 w-full rounded-xl" /></div>
    </div>}
  </section>;
}
export function MailConnectionSkeleton() {
  const { t } = useMemberLanguage();
  return <div role="status" aria-label={t("Loading inbox")} className="flex w-full"><MailShellSkeleton /></div>;
}
export function MemberRouteSkeleton() {
  const { t } = useMemberLanguage();
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const board = params.get("view") === "board";
  const timeline = params.get("view") === "timeline";
  const scope = taskScopeForPath(pathname);
  const financePage = pathname.split("/")[2];
  const page: FinancePageId = financePage === "purchases" || financePage === "budgets" || financePage === "financing" ? financePage : "overview";
  let content = <section className="mx-auto flex w-full max-w-3xl flex-col justify-center gap-8 px-2 py-12 sm:px-6"><div className="space-y-4"><Skeleton className="h-4 w-28" /><Skeleton className="h-10 w-96 max-w-full" /><Skeleton className="h-4 w-56" /></div><div className="flex flex-wrap gap-2">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-9 w-44" />)}</div><div className="space-y-6 rounded-xl border p-4"><Skeleton className="h-4 w-2/3" /><div className="h-14" /><div className="flex justify-between"><Skeleton className="h-8 w-32" /><Skeleton className="size-9 rounded-full" /></div></div></section>;
  if (pathname === "/") content = <HomeSkeleton />;
  else if (/^\/season-overview\/?$/.test(pathname)) content = <SeasonOverviewSkeleton />;
  else if (/^\/companies\/?$/.test(pathname)) content = <PartnerDirectorySkeleton title="Companies" />;
  else if (/^\/contacts\/?$/.test(pathname)) content = <PartnerDirectorySkeleton title="Contacts" />;
  else if (/^\/sponsor-pipeline\/?$/.test(pathname)) content = <PipelineSkeleton />;
  else if (/^\/partner-requests\/?$/.test(pathname)) content = <PartnerRequestsSkeleton />;
  else if (/^\/production\/bom\/?$/.test(pathname)) content = <BomSkeleton />;
  else if (/^\/production\/schedule\/?$/.test(pathname)) content = <RowsSkeleton label="Loading schedule" columns={6} rows={8} />;
  else if (pathname.replace(/\/$/, "") === vehicleCatalogPath) content = <VehicleSystemsSkeleton />;
  else if (/^\/members\/[^/]+/.test(pathname)) content = <MemberDetailSkeleton />;
  else if (/^\/user-guide\/?$/.test(pathname)) content = <UserGuideSkeleton />;
  else if (/^\/chats\/[^/]+/.test(pathname)) content = <ChatSkeleton />;
  else if (/^\/finance\/funding-applications\/?$/.test(pathname)) content = <div className="mx-auto w-full max-w-6xl space-y-6 px-2 py-8 sm:px-6"><Skeleton className="ml-auto size-9" /><RowsSkeleton label="Loading funding applications" /></div>;
  else if (/^\/finance\/sponsor-reviews\/?$/.test(pathname)) content = <div className="mx-auto w-full max-w-4xl"><ReviewCardsSkeleton label="Loading funding reviews" /></div>;
  else if (/^\/tasks\/[^/]+/.test(pathname)) content = <TaskDetailSkeleton />;
  else if (scope || pathname === "/tasks" || /\/tasks\/?$/.test(pathname)) {
    const moduleTitle = scope ? t(taskScopes[scope].title) : undefined;
    content = <TaskListSkeleton personal={pathname === "/tasks"} title={t(pathname === "/tasks" ? "My tasks" : "Tasks")} board={board}
      moduleTitle={moduleTitle} department={pathname.startsWith("/departments/")} />;
  }
  else if (pathname.startsWith("/finance")) content = <FinancePageSkeleton page={page} />;
  else if (pathname.startsWith("/recruiting")) content = <RecruitmentPageSkeleton />;
  else if (/^\/projects\/[^/]+/.test(pathname)) content = <ProjectDetailSkeleton tab={params.get("tab")} board={board} />;
  else if (/^\/partner-deals\/?$/.test(pathname)) content = params.get("deal") ? <AgreementDetailSkeleton /> : <AgreementsSkeleton />;
  else if (/\/(projects|members|departments)\/?$/.test(pathname)) {
    const title = pathname === "/departments" ? "Departments" : pathname === "/members" ? "Members"
      : pathname.startsWith("/business/") ? "Business & Marketing projects" : "Projects";
    content = <div className="-m-4">
      <DirectoryHeader title={t(title)} />
      {title !== "Departments" && <Skeleton className="m-2 h-7 w-40" />}
      {board ? <Board /> : timeline ? <TimelineSkeleton /> : <Rows columns={5} />}
    </div>;
  }
  else if (/^\/departments\/[^/]+/.test(pathname)) content = <DepartmentHomeSkeleton tab={params.get("tab")} />;
  else if (pathname === "/profile") content = <div className="space-y-5"><h1 className="sr-only">Profile</h1><ProfileContentSkeleton /></div>;
  else if (pathname === "/mail") content = <MailShellSkeleton />;
  else if (pathname === "/settings") content = <SettingsPageSkeleton />;
  else if (pathname === "/calendar") content = <CalendarSkeleton week={params.get("view") === "week"} />;
  else if (pathname.startsWith("/teams/")) content = <TeamPageSkeleton />;
  return content;
}

export function WorkspaceShellSkeleton({ label = "Loading your workspace" }: { label?: string }) {
  return <div role="status" aria-label={label} className="flex min-h-screen w-full"><aside aria-hidden="true" className="hidden w-64 shrink-0 space-y-6 border-r p-4 md:block"><Skeleton className="h-10 w-40" />{[0, 1, 2].map(group => <div key={group} className="space-y-4"><Skeleton className="h-3 w-20" />{[0, 1, 2].map(row => <div key={row} className="flex items-center gap-3"><Skeleton className="size-4" /><Skeleton className="h-4 w-28" /></div>)}</div>)}</aside><div className="group/shell min-w-0 flex-1"><div aria-hidden="true" className="flex h-member-header items-center gap-3 border-b px-5 group-has-[.people-directory-heading]/shell:hidden"><Skeleton className="size-5" /><Skeleton className="h-4 w-40" /></div><div className="p-4"><MemberRouteSkeleton /></div></div></div>;
}

export function ActivitySkeleton() {
  return <section role="status" aria-label="Loading project activity" className="space-y-4"><h2 className="text-xl font-medium">Activity</h2><Skeleton className="h-3 w-72 max-w-full" /><div className="divide-y rounded-xl border px-4">{[0, 1, 2, 3].map(i => <div key={i} className="flex items-center justify-between gap-4 py-4"><div className="space-y-2"><Skeleton className="h-4 w-48" /><Skeleton className="h-3 w-32" /></div><Skeleton className="h-3 w-20" /></div>)}</div></section>;
}

export function ResourceSkeleton() {
  const { t } = useMemberLanguage();
  return <div role="status" aria-label={t("Loading department resources")} className="flex max-w-xl items-center justify-between gap-4 rounded-lg border p-4"><div className="flex items-center gap-3"><Skeleton className="size-5 shrink-0" /><div className="space-y-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-3 w-56 max-w-full" /></div></div><Skeleton className="size-4" /></div>;
}
export function ProjectDetailSkeleton({ label = "Loading project", tab, board = false }: { label?: string; tab?: string | null; board?: boolean }) {
  return <section role="status" aria-label={label} className="flex min-h-0 flex-1 flex-col gap-4"><div className="flex gap-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-9 w-24 rounded-full" />)}</div><div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_21rem]"><div className="space-y-6 py-2">{tab === "tasks" ? <TaskListSkeleton label="Loading project tasks" board={board} /> : tab === "activity" ? <ActivitySkeleton /> : <><Skeleton className="h-7 w-2/3" /><div className="space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-3/4" /></div><div className="grid grid-cols-3 gap-5 border-y py-5">{[0, 1, 2].map(i => <div key={i} className="space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-6 w-10" /></div>)}</div><Skeleton className="h-9 w-24" /></>}</div><aside className="space-y-5 border-t px-4 pt-4 md:border-l md:border-t-0">{[0, 1, 2, 3, 4].map(i => <div key={i} className="space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-4 w-32" /></div>)}</aside></div></section>;
}
export function DepartmentHomeSkeleton({ label, tab }: { label?: string; tab?: string | null }) {
  const { t } = useMemberLanguage();
  if (tab === "members" || tab === "documents") return <section role="status" aria-label={label ?? t("Loading department")} className="space-y-8"><div className="flex gap-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-9 w-24 rounded-full" />)}</div><h1 className="text-xl font-medium">{t(tab === "members" ? "Members" : "Documents")}</h1>{tab === "members" ? <Rows columns={4} /> : <ResourceSkeleton />}</section>;
  return <section role="status" aria-label={label ?? t("Loading department")} className="space-y-8"><div className="flex gap-2">{[0, 1, 2].map(i => <Skeleton key={i} className="h-9 w-24 rounded-full" />)}</div><div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_18rem]"><div className="space-y-8"><div className="space-y-3"><Skeleton className="h-8 w-56" /><Skeleton className="h-4 w-3/4" /></div><div className="space-y-4"><h2 className="text-lg font-medium">{t("Department resources")}</h2><ResourceSkeleton /></div></div><aside className="space-y-6">{[0, 1, 2].map(i => <div key={i} className="space-y-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-8 w-32" /></div>)}</aside></div></section>;
}
export function ProfileContentSkeleton() {
  return <section role="status" aria-label="Loading profile" className="space-y-6"><div className="space-y-6 rounded-xl border bg-card p-6"><div className="flex items-center gap-4"><Skeleton className="size-16 rounded-xl" /><div className="space-y-2"><Skeleton className="h-5 w-44" /><Skeleton className="h-4 w-36" /><Skeleton className="h-4 w-48" /></div></div><div className="grid grid-cols-2 gap-5 border-t pt-5">{[0, 1].map(i => <div key={i} className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-4 w-32" /></div>)}</div></div><div className="space-y-4"><h2 className="text-xl font-medium">CV</h2><div className="flex items-center justify-between gap-4 rounded-xl border bg-card p-5"><div className="space-y-3"><Skeleton className="h-5 w-36" /><Skeleton className="h-5 w-44" /></div><div className="flex gap-2"><Skeleton className="size-8" /><Skeleton className="size-8" /></div></div></div></section>;
}
export function TeamPageSkeleton() {
  return <section role="status" aria-label="Loading feature access" className="mx-auto w-full max-w-5xl space-y-8 px-2 py-8 sm:px-6"><div className="space-y-3"><Skeleton className="h-4 w-28" /><Skeleton className="h-9 w-48" /><Skeleton className="h-4 w-80 max-w-full" /></div><div className="space-y-4 rounded-xl border p-6"><Skeleton className="h-5 w-32" /><Rows columns={3} /></div></section>;
}

function MailShellSkeleton() {
  return <div className="grid h-full min-h-[65vh] w-full overflow-hidden md:grid-cols-[20rem_minmax(0,1fr)]"><div className="border-b md:border-b-0 md:border-r"><div className="space-y-4 p-4"><div className="flex justify-between"><Skeleton className="h-6 w-28" /><Skeleton className="size-8" /></div><Skeleton className="h-9 w-full" /></div><div className="divide-y">{[0, 1, 2, 3].map(i => <div key={i} className="space-y-2 p-4"><div className="flex justify-between"><Skeleton className="h-4 w-28" /><Skeleton className="h-3 w-12" /></div><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-4/5" /></div>)}</div></div><div className="hidden space-y-6 p-6 md:block"><Skeleton className="h-6 w-2/3" /><div className="space-y-2"><Skeleton className="h-4 w-44" /><Skeleton className="h-3 w-32" /></div><div className="space-y-2 border-t pt-6">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-3 w-4/5" />)}</div></div></div>;
}
function SettingsPageSkeleton() {
  return <section className="mx-auto w-full max-w-3xl space-y-8 px-2 py-8 sm:px-6"><h1 className="sr-only">Settings</h1><div className="space-y-4 rounded-xl border p-6"><h2 className="font-medium">App connections</h2><Skeleton className="h-4 w-72 max-w-full" />{[0, 1].map(i => <div key={i} className="flex items-center gap-3 border-t py-3"><Skeleton className="size-8" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-3 w-32" /></div><Skeleton className="h-8 w-24" /></div>)}</div><div className="space-y-4 rounded-xl border p-6"><Skeleton className="h-5 w-32" /><SignatureSkeleton /></div></section>;
}

export function TimelineSkeleton() {
  return <div className="space-y-3 rounded-xl border p-4" aria-hidden="true"><div className="flex justify-between"><Skeleton className="h-4 w-32" /><Skeleton className="h-8 w-32" /></div>{[0, 1, 2, 3].map(i => <div key={i} className="flex items-center gap-4 border-t py-3"><Skeleton className="h-4 w-36" /><Skeleton className={`h-6 ${i % 2 ? "w-1/3" : "w-1/2"}`} /></div>)}</div>;
}
