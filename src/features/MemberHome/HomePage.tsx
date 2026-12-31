import { useMemo, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { IconCheck, IconClockExclamation, IconFileText, IconMessages, IconReceipt, IconWallet, type TablerIcon } from "@tabler/icons-react";
import { Badge } from "@libs/components/ui/badge";
import { Button } from "@libs/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@libs/components/ui/card";
import { cn } from "@libs/lib/utils";
import { departmentBudgetPath } from "../Finance/routes";
import { useFinanceAccess } from "../MemberPlatform/FinanceAccess";
import { HomeRowsSkeleton, HomeSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberAccount } from "../MemberPlatform/MemberAccountContext";
import { useMemberFeatureAccess, type MemberFeatureState } from "../MemberPlatform/MemberFeatureAccess";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useMemberViewport } from "../MemberPlatform/MemberViewport";
import { agreementsToRenew } from "../PartnerDeals/agreement-stage";
import { useDaysLeftLabel } from "../PartnerDeals/AgreementStageBadge";
import { partnerRequestsTransport } from "../PartnerRequests/api";
import { COMPONENT_STAGES, componentPath, componentProgress, type MemberComponent } from "../ProjectComponents/components";
import { componentsRepository } from "../ProjectComponents/components-repository";
import { useOpenComments } from "../ProjectComponents/FeedbackCount";
import { NEXT_STEPS } from "../ProjectComponents/next-step";
import { canonicalDepartment } from "../ProjectManagement/departments";
import { addDays, osloDate } from "../ProjectManagement/model";
import { projectDateLabel, TaskStatusIndicator } from "../ProjectManagement/ProjectIndicators";
import { cachedProjectWorkspace, projectRepository } from "../ProjectManagement/repository";
import type { ProjectWorkspace, Task } from "../ProjectManagement/types";
import { useDealFollowUps } from "../ProjectManagement/useDealFollowUps";
import type { RequestList } from "../SponsorWorkspace/request-types";
import type { WorkspaceDirectory } from "../Workspace/types";
import { useWorkAccessKey, useWorkspace } from "../Workspace/WorkspaceContext";
import { daysOverdue, HOME_LIMIT, homeTasks, waitingRequests } from "./home-model";
import { HomeCalendar } from "./HomeCalendar";
import { HomeTitleLink } from "./HomeTitleLink";
import { useHomeSource } from "./useHomeSource";

// One quiet entrance for the page, in reading order. Reduced motion keeps everything still.
const enter = "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 motion-safe:fill-mode-both";

function HomeSection({ id, title, count, to, className, children }: {
  id: string; title: string; count?: number; to?: string; className?: string; children: ReactNode;
}) {
  const { t } = useMemberLanguage();
  return (
    <section aria-labelledby={id} className={cn("min-h-0 min-w-0", enter, className)}>
      <Card size="sm" className="h-full gap-1 pt-2 pb-2">
        <CardHeader className="flex h-8 shrink-0 items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <h2 id={id}>{to ? <HomeTitleLink to={to}>{t(title)}</HomeTitleLink> : t(title)}</h2>
            {!!count && <span className="text-xs font-normal tabular-nums text-muted-foreground">{count}</span>}
          </CardTitle>
        </CardHeader>
        {/* Long lists scroll inside their own panel, so the page itself stays still. */}
        <CardContent className="min-h-0 flex-1 px-2 lg:overflow-y-auto">{children}</CardContent>
      </Card>
    </section>
  );
}

function Row({ to, state, marker, title, detail, meta }: { to: string; state?: object; marker: ReactNode; title: string; detail: string; meta?: ReactNode }) {
  return (
    <li>
      <Link to={to} state={state} className="flex items-center gap-3 rounded-lg px-2 py-1 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {marker}
        <span className="min-w-0 flex-1">
          <span className="block truncate" title={title}>{title}</span>
          <span className="block truncate text-xs text-muted-foreground">{detail}</span>
        </span>
        {meta && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{meta}</span>}
      </Link>
    </li>
  );
}

/** The icon tells the kinds of work apart while scanning. The row always says the same in words. */
function Marker({ icon: Icon, tone = "neutral" }: { icon: TablerIcon; tone?: "neutral" | "late" | "done" }) {
  return (
    <span aria-hidden="true" className={cn("grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4",
      tone === "late" ? "bg-destructive/10 text-destructive" : tone === "done" ? "bg-success/10 text-success" : "bg-sidebar-primary/10 text-sidebar-primary")}>
      <Icon stroke={1.75} />
    </span>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return <p className="px-2 py-1 text-muted-foreground">{children}</p>;
}

// Home is the first page members see. An incomplete answer must not take the whole page down.
function complete<T extends object>(data: T, ...lists: (keyof T)[]): T {
  if (!lists.every(key => Array.isArray(data?.[key]))) throw new Error("The server response was incomplete. Try again.");
  return data;
}
async function loadProjects() {
  return complete(await (await projectRepository()).load(), "tasks", "projects");
}
async function loadComponents(): Promise<MemberComponent[]> {
  const components = await componentsRepository.mine();
  if (!Array.isArray(components)) throw new Error("The server response was incomplete. Try again.");
  return components;
}
async function loadAgreementPeriods() {
  return complete(await (await import("../PartnerDeals/agreements-repository")).loadAgreementPeriods(), "agreements");
}
function greeting(hour: number) {
  return hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 18 ? "Good afternoon" : "Good evening";
}

function HomeContent({ directory, member }: { directory: WorkspaceDirectory; member: MemberFeatureState }) {
  const { t, language } = useMemberLanguage();
  const { authUserId, reload } = useMemberFeatureAccess();
  const account = useMemberAccount();
  const finance = useFinanceAccess();
  const { projectAccess, viewerId } = directory;
  const season = directory.season ?? "";
  // Phones show the member's own tasks. The calendar, partner and Finance pages behind the rest do not open there.
  const { compact } = useMemberViewport();
  const allPages = member.sponsorPages;
  const pages = compact ? { ...allPages, agreements: false, requests: false, financeReviews: false } : allPages;
  const showEvents = !compact && member.featureToggles.calendar;
  const approvesBudgets = !compact && finance.access === "allowed" && finance.capabilities?.approveBudget === true;
  // Agreement access also covers Finance and others who do not renew agreements.
  const renewsAgreements = pages.agreements && (pages.pipeline || (directory.departments ?? [])
    .some(team => canonicalDepartment(team.name) === "Business & Marketing" && team.memberIds.includes(viewerId)));
  const showReviews = finance.access === "allowed" && pages.financeReviews;

  const projects = useHomeSource<ProjectWorkspace>("tasks", projectAccess ? loadProjects : null, "Could not load tasks", cachedProjectWorkspace(viewerId));
  // Projects open on wider screens only. Most members have no components, so the panel waits until there is one.
  const openComments = useOpenComments();
  const components = useHomeSource("components", projectAccess && !compact ? loadComponents : null, "Could not load your subsystems");
  const followUps = useDealFollowUps({ viewerId, season });
  const requests = useHomeSource<RequestList>("requests", useMemo(() => pages.requests
    ? async () => complete(await partnerRequestsTransport(authUserId, reload)<RequestList>("requests"), "requests", "administrators") : null, [pages.requests, authUserId, reload]), "Could not load requests");
  const reviews = useHomeSource("finance-reviews", useMemo(() => showReviews
    ? async () => (await import("../PartnerDeals/repository")).financeReviewRepository().load() : null, [showReviews]), "Could not load Finance reviews");
  const budgets = useHomeSource("budgets", useMemo(() => approvesBudgets
    ? async () => (await import("../Finance/department-budget-repository")).createDepartmentBudgetRepository().queue().then(queue => complete(queue, "packages")) : null, [approvesBudgets]), "Could not load budget changes");

  const agreements = useHomeSource("agreements", renewsAgreements ? loadAgreementPeriods : null, "Could not load agreements");
  const daysLeft = useDaysLeftLabel();

  const now = new Date();
  const today = osloDate(now);
  const locale = language === "nb" ? "nb-NO" : "en-GB";
  const showTasks = projectAccess || pages.pipeline;
  const showAttention = showTasks || renewsAgreements || pages.requests || showReviews || approvesBudgets;

  const { overdue, next } = homeTasks({
    viewerId, season, members: [], canManage: false, taskLeadCategories: [], departments: [], projects: [], progressEvents: [],
    tasks: [...projects.data?.tasks ?? [], ...followUps.tasks],
  }, today);
  const projectNames = new Map(projects.data?.projects.map(project => [project.id, project.name]));
  const taskLink = (task: Task) => task.followUpDealId ? compact ? "/tasks" : `/sponsor-pipeline?deal=${encodeURIComponent(task.followUpDealId)}` : `/tasks/${task.id}`;
  const taskPlace = (task: Task) => task.followUpDealId ? t("Pipeline") : projectNames.get(task.projectId ?? "") ?? t("No project");
  const shortDay = (day: string) => day === today ? t("Today") : day === addDays(today, 1) ? t("Tomorrow")
    : day <= addDays(today, 6) ? new Date(day + "T12:00").toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })
    : projectDateLabel(day, language);
  // Name the season only when it is not the one the member is working in.
  const inSeason = (kind: string, code: string) => code === season ? kind : `${kind} · ${code}`;
  const waiting = requests.data ? waitingRequests(requests.data, account?.email ?? member.email) : [];
  const pendingBudgets = (budgets.data?.packages ?? []).filter(item => item.status === "finance_pending");
  const groups: { to: string; rows: ReactNode[] }[] = [
    { to: "/tasks", rows: overdue.map(task => {
      const days = daysOverdue(task.deadline!, today);
      return <Row key={task.id} to={taskLink(task)} marker={<Marker icon={IconClockExclamation} tone="late" />} title={task.title}
        detail={taskPlace(task)}
        meta={<Badge variant="destructive" className="font-normal text-red-700 dark:text-red-300">{days === 1 ? t("1 day overdue") : t("{count} days overdue", { count: days })}</Badge>} />;
    }) },
    { to: "/partner-deals", rows: agreementsToRenew(agreements.data?.agreements ?? [], today).map(({ agreement, stage }) => <Row key={agreement.id}
      to={`/partner-deals?deal=${encodeURIComponent(agreement.id)}`} marker={<Marker icon={IconFileText} tone={stage === "expired" ? "late" : "neutral"} />}
      title={agreement.organizationName} detail={t(stage === "expired" ? "Agreement expired" : "Agreement expiring")} meta={daysLeft(agreement.endsOn!, today)} />) },
    { to: "/partner-requests", rows: waiting.map(item => <Row key={item.id} to={`/partner-requests?request=${encodeURIComponent(item.id)}`} marker={<Marker icon={IconMessages} />}
      title={item.title} detail={`${t("Partner request")} · ${item.organizationName}`} meta={item.assignedAdminId ? undefined : <Badge variant="secondary" className="font-normal">{t("Unassigned")}</Badge>} />) },
    { to: "/finance/budgets", rows: pendingBudgets.map(({ id, snapshot }) => <Row key={id} to={departmentBudgetPath(snapshot.departmentName)}
      marker={<Marker icon={IconWallet} />} title={snapshot.departmentName} detail={inSeason(t("Budget approval"), snapshot.seasonCode)} />) },
    { to: "/finance/sponsor-reviews", rows: (reviews.data ?? []).map(item => <Row key={item.id} to={`/finance/sponsor-reviews?review=${encodeURIComponent(item.id)}`}
      marker={<Marker icon={IconReceipt} />} title={item.partner} detail={inSeason(t("Funding review"), item.season)} />) },
  ];
  const attention = groups.flatMap(group => group.rows.slice(0, HOME_LIMIT));
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const sources = [projects, agreements, requests, reviews, budgets];
  // Without work to list there, a phone would say that nothing waits when only a wider screen can tell.
  const attentionPanel = compact ? attention.length > 0 : showAttention;
  const loading = followUps.loading || sources.some(source => source.loading);
  const failed = sources.filter(source => source.failed);
  const retry = (items: { reload: () => void }[]) => (
    <Button variant="outline" size="sm" className="mx-2 font-normal" onClick={() => items.forEach(source => source.reload())}>{t("Try again")}</Button>
  );
  const name = account?.name.trim();
  const firstName = name && !name.includes("@") ? name.split(/\s+/)[0] : null;
  const hello = greeting(now.getHours());

  const calendarTasks = [...overdue, ...next].flatMap(task => task.deadline
    ? [{ id: task.id, title: task.title, detail: taskPlace(task), to: taskLink(task), deadline: task.deadline }] : []);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 lg:min-h-[31rem] lg:flex-1 lg:[@media(min-height:50rem)]:pt-8">
      <header className={cn("flex shrink-0 flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-1 pt-1", enter)}>
        <h1 className="text-2xl font-normal tracking-tight wrap-anywhere">
          {firstName ? t(`${hello}, {name}`, { name: firstName }) : t(hello)}
        </h1>
        {!projectAccess && <p className="basis-full text-sm text-muted-foreground">{t("You are not on a project yet. Ask your department lead to add you.")}</p>}
      </header>
      {/* The calendar spans the top. The work panels share a row below it, as tall as the longer list until the window is full. */}
      <div className={cn("grid min-h-0 flex-1 content-start gap-4 lg:auto-rows-[minmax(0,auto)]", showEvents && "lg:grid-rows-[auto]", showTasks && "lg:grid-cols-2")}>
        {showEvents && <HomeCalendar tasks={calendarTasks} className={cn(enter, showTasks && "lg:col-span-2")} />}
        {attentionPanel && <HomeSection id="home-attention" title="Needs your attention" count={total > attention.length ? total : undefined} className="motion-safe:delay-75">
          <div className="space-y-1">
            {attention.length > 0 && <ul>{attention}</ul>}
            {groups.filter(group => group.rows.length > HOME_LIMIT).map(({ to, rows }) => (
              <Button key={to} asChild variant="ghost" size="sm" className="font-normal text-muted-foreground">
                <Link to={to}>{t(moreLabels[to], { count: rows.length - HOME_LIMIT })}</Link>
              </Button>
            ))}
            {loading && !attention.length && <div className="p-2"><HomeRowsSkeleton label="Loading what needs your attention" /></div>}
            {!loading && !failed.length && !attention.length && (
              <div className="flex items-center gap-1 px-2 py-1.5"><Marker icon={IconCheck} tone="done" /><Quiet>{t("Nothing needs your attention.")}</Quiet></div>
            )}
            {failed.length > 0 && retry(failed)}
          </div>
        </HomeSection>}
        {showTasks && <HomeSection id="home-tasks" title="My tasks" to="/tasks" className="motion-safe:delay-150">
          {next.length ? <ul>{next.slice(0, HOME_LIMIT).map(task => (
            <Row key={task.id} to={taskLink(task)} title={task.title} detail={taskPlace(task)}
              marker={<span className="grid size-8 shrink-0 place-items-center"><TaskStatusIndicator status={task.status} showLabel={false} /></span>}
              meta={task.deadline ? <time dateTime={task.deadline} className={cn("inline-block first-letter:uppercase", task.deadline === today && "text-foreground")}>{shortDay(task.deadline)}</time> : undefined} />
          ))}</ul>
            : projects.loading || followUps.loading ? <div className="p-2"><HomeRowsSkeleton label="Loading tasks" /></div>
            : projects.failed ? retry([projects])
            : <Quiet>{t("No upcoming tasks.")}</Quiet>}
        </HomeSection>}
        {!!components.data?.length && <HomeSection id="home-components" title="Your subsystems" className="motion-safe:delay-200 lg:col-span-2">
          <ul>{components.data.map(component => ({ ...component, ...componentProgress(component.readyAt, component.parts) })).map(component => (
            <Row key={component.id} to={componentPath(component.id)} state={component.next ? { next: true } : undefined}
              marker={<span className="grid size-8 shrink-0 place-items-center"><TaskStatusIndicator status={COMPONENT_STAGES[component.stage].icon} showLabel={false} /></span>}
              title={component.name} detail={component.next ? component.next.kind === "step" ? component.next.title : t(NEXT_STEPS[component.next.kind]) : component.projectName} meta={<>{component.openFeedback > 0 && <>{openComments(component.openFeedback)} · </>}{[t(COMPONENT_STAGES[component.stage].label), component.stage === "in_production" && `${component.done}/${component.total}`].filter(Boolean).join(" ")}</>} />
          ))}</ul>
        </HomeSection>}
      </div>
    </div>
  );
}

const moreLabels: Record<string, string> = {
  "/tasks": "{count} more overdue",
  "/partner-deals": "{count} more agreements to renew",
  "/partner-requests": "{count} more partner requests",
  "/finance/budgets": "{count} more budget approvals",
  "/finance/sponsor-reviews": "{count} more funding reviews",
};

export function HomePage() {
  const { t } = useMemberLanguage();
  const { member, status, reload } = useMemberFeatureAccess();
  const workspace = useWorkspace();
  const directory = workspace?.data;
  // Discard loaded work when the member loses a project or role.
  const workKey = useWorkAccessKey("/tasks", directory);

  if (!member || !directory) {
    if ((!member && status === "loading") || (!directory && workspace?.loading)) return <HomeSkeleton />;
    return <Button className="self-start" variant="outline" onClick={() => {
      if (!member) reload();
      if (!directory) void workspace?.refresh();
    }}>{t("Try again")}</Button>;
  }
  return <HomeContent key={workKey} directory={directory} member={member} />;
}
