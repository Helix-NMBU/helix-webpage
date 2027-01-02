import { useGetStarted } from "./GetStarted";
import { destinationLink } from "./destination-link";
import { sidebarDestination } from "./sidebar-destination";
import { Suspense } from "react";
import { MemberRouteSkeleton } from "./LoadingSkeletons";
import { IconCube } from "@tabler/icons-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Outlet, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { MemberPageBoundary } from "./MemberPageBoundary";
import { MemberFeedbackDialog } from "./MemberFeedbackDialog";
import { AppSidebar } from "@libs/components/app-sidebar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@libs/components/ui/breadcrumb";
import {
  SidebarInset,
  SidebarProvider,
  useSidebar,
} from "@libs/components/ui/sidebar";
import { ChatActions, ChatProvider, useChats } from "./MemberChats";
import { useNotify } from "./MemberNotifications";
import { signOutMember } from "../MemberCV/session";
import { useMemberLanguage } from "./MemberLanguage";
import { useMemberNavigation } from "./MemberNavigation";
import { previewPage } from "./workspace-preview-data";
import { taskScopeForPath } from "../ProjectManagement/task-scopes";
import { departmentBudgetPath, financePageTitle, financeRoutes } from "../Finance/routes";
import { useFinanceAccess } from "./FinanceAccess";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { reportMemberRender } from "./performance";
import { useWorkspace, useWorkAccessKey } from "../Workspace/WorkspaceContext";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import { departmentPath } from "../Workspace/types";
import { MemberPagePreferences } from "./MemberPagePreferences";
import { MemberPageRecordContext, type PageRecord } from "./MemberPageRecord";
import { useMemberViewport } from "./MemberViewport";
import { PhoneNavigation } from "./PhoneNavigation";

const titles: Record<string, string> = {
  "/companies": "Companies",
  "/contacts": "Contacts",
  "/production/systems": "Systems",
  "/production/schedule": "Schedule",
  "/production/inventory": "Inventory",
  [vehicleCatalogPath]: "Edit systems",
  "/finance/sponsor-reviews": "Sponsor funding reviews",
  "/finance/funding-applications": "Funding applications",
  "/sponsor-pipeline": "Pipeline",
  "/partner-deals": "Agreements",
  "/partner-requests": "Partner requests",
  "/partner-access": "Partner access",
  "/tasks": "My tasks",
  "/profile": "Profile",
  "/user-guide": "User Guide",
  "/settings": "Settings",
  "/settings/workspace": "Workspace settings",
  "/calendar": "Calendar",
  "/mail": "Inbox",
};

// Mount inside Suspense so the fallback never finishes a navigation.
function MemberRouteTiming() {
  const { pathname } = useLocation();
  const workspace = useWorkspace();
  const member = useMemberFeatureAccess();
  const needsDirectory = pathname === "/" || !!taskScopeForPath(pathname) || /^\/(projects|members|departments|(?:production|business)\/projects)\/*$/i.test(pathname);
  const directory = !needsDirectory || workspace?.data ? "ready" : workspace?.loading ? "loading" : "unavailable";
  const recruiting = /^\/recruiting\/(applications|positions)\/*$/i.test(pathname);
  const chat = /^\/chats\/*$/i.test(pathname);
  const access = pathname === "/" || chat || recruiting ? member.status : "ready";
  useLayoutEffect(() => {
    // Mail and Profile signal their own list or deferred module readiness.
    if (/^\/(mail|profile)\/*$/i.test(pathname)) return;
    if (recruiting && access !== "unavailable") return;
    if (!needsDirectory && !recruiting && !chat) return reportMemberRender(pathname, "rendered");
    if (access === "unavailable" || directory === "unavailable") return reportMemberRender(pathname, "failed");
    if (access === "ready" && directory === "ready") return reportMemberRender(pathname, "usable");
  }, [pathname, needsDirectory, recruiting, chat, access, directory]);
  return null;
}

function Workspace({ children }: { children?: ReactNode }) {
  const { t: uiText } = useMemberLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const contentScroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (contentScroll.current) contentScroll.current.scrollTop = 0; }, [location.pathname]);
  const { compact, showPage } = useMemberViewport();
  const navigationType = useNavigationType();
  // The phone layout scrolls the whole page. Going back keeps the browser's restored position.
  useLayoutEffect(() => {
    if (compact && navigationType !== "POP") window.scrollTo({ top: 0 });
  }, [compact, navigationType, location.pathname]);
  const { setOpenMobile, isMobile } = useSidebar();
  const navigation = useMemberNavigation();
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<PageRecord | null>(null);
  const notify = useNotify();
  const mail = location.pathname.startsWith("/mail");
  const taskDetail = /^\/tasks\/[^/]+\/?$/.test(location.pathname);
  const scopedTasks = !!taskScopeForPath(location.pathname);
  const taskBoard = (scopedTasks || /^\/(?:(?:departments\/[^/]+|production|business)\/)?(?:tasks|projects)\/?$/.test(location.pathname)) && new URLSearchParams(location.search).get("view") === "board";
  const record = new URLSearchParams(location.search).get("record");
  const directoryRecord = /^\/(companies|contacts)\/?$/.test(location.pathname) && record && record !== "new";
  const projectIndex = /^\/(?:(?:departments\/[^/]+|production|business)\/)?projects\/?$/.test(location.pathname);
  const agreementsIndex = /^\/partner-deals\/?$/.test(location.pathname) && !new URLSearchParams(location.search).get("deal");
  const directoryIndex = projectIndex || agreementsIndex || scopedTasks || /^\/(members|departments|finance\/purchases|recruiting\/(?:applications|positions))\/?$/.test(location.pathname);
  const projectDetail = /^\/projects\/[^/]+\/?$/.test(location.pathname);
  const projectTimeline = projectIndex && new URLSearchParams(location.search).get("view") === "timeline";
  const { chat, chatId } = useChats();
  const bounded = !!chatId || projectDetail || projectTimeline || taskDetail || taskBoard || /^\/(sponsor-pipeline|companies|contacts)\/?$/.test(location.pathname);
  const page = previewPage(location.pathname);
  const seasonOverview = location.pathname === "/season-overview" || location.pathname.startsWith("/project-management");
  const directory = useWorkspace()?.data;
  const workKey = useWorkAccessKey(location.pathname, directory);
  const finance = useFinanceAccess();
  const { activeUrl, breadcrumb } = sidebarDestination(location.pathname, location.state?.from, directory, finance.access === "allowed");
  const department = directory?.departments?.find(item => location.pathname === departmentPath(item.name) || location.pathname.startsWith(`${departmentPath(item.name)}/`));
  const budgetDetail = location.pathname.startsWith(`${financeRoutes.budgets}/`);
  const budgetDirectory = finance.budgets;
  const budgetDepartment = [...(budgetDirectory?.departments ?? []), ...(directory?.departments ?? [])].find(item => location.pathname === departmentBudgetPath(item.name));
  const project = directory?.projects?.find(item => location.pathname === `/projects/${item.id}`);
  const departmentSubpage = department && location.pathname !== departmentPath(department.name)
    ? location.pathname.slice(departmentPath(department.name).length + 1).split("/")[0]
    : null;
  function currentTitle() {
    const title = titles[location.pathname.replace(/\/$/, "")] ?? financePageTitle(location.pathname);
    if (title) return uiText(title);
    if (budgetDetail) return budgetDepartment?.name ?? uiText("Department budget");
    if (projectDetail) return project?.name ?? uiText("Projects");
    if (taskDetail) return uiText("Task details");
    if (seasonOverview) return uiText("Season Overview");
    if (departmentSubpage) return uiText(departmentSubpage === "tasks" ? "Tasks" : "Projects");
    if (location.pathname.startsWith("/departments")) return department?.name ?? uiText("Departments");
    return page?.section.title ?? uiText("Home");
  }
  const pageTitle = currentTitle();
  const disabled = busy || Boolean(navigation?.editor?.busy);
  const content = (
    <MemberPageRecordContext value={setOpened}><MemberPageBoundary path={location.pathname} translate={uiText}>
      <Suspense key={workKey} fallback={<MemberRouteSkeleton />}>
        {showPage && <>
          {children ?? <Outlet />}
          <MemberRouteTiming />
        </>}
      </Suspense>
    </MemberPageBoundary></MemberPageRecordContext>
  );

  const tour = useGetStarted(go, disabled, breadcrumb?.href, compact || !showPage);
  function go(to: string, opener?: HTMLElement, replace = false, from?: string) {
    if (disabled) return;
    if (isMobile) setOpenMobile(false);
    if (navigation?.editor) navigation.editor.navigate(to, opener);
    else {
      const source = from && sidebarDestination(to.split(/[?#]/, 1)[0], from, directory, finance.access === "allowed").breadcrumb?.href;
      // The browser address is current even when React has not rendered the page yet.
      const arriving = to.split(/[?#]/, 1)[0] !== window.location.pathname;
      navigate(to, { replace, state: {
        ...(source && source === from ? { from } : {}),
        ...(arriving ? { visit: crypto.randomUUID() } : {}),
      } });
      window.scrollTo({ top: 0 });
    }
  }
  async function logout() {
    if (disabled) return;
    if (navigation?.editor) {
      navigation.editor.signOut();
      return;
    }
    setBusy(true);
    try {
      await signOutMember();
      navigate("/login", { replace: true });
    } catch {
      notify("Could not sign out", "Please try again.", { variant: "error", href: null });
      setBusy(false);
    }
  }

  return (
    <>
      <MemberPagePreferences />
      <MemberFeedbackDialog>
        {!compact && showPage && <AppSidebar
          getStarted={tour.sidebar}
          activeUrl={activeUrl}
          variant="inset"
          onNavigate={go}
          onSignOut={() => void logout()}
          disabled={disabled}
        />}
      </MemberFeedbackDialog>
      <div className={`flex min-w-0 flex-1 flex-col ${compact ? "" : "md:m-2 md:ml-0 md:h-[calc(100svh-var(--spacing)*4)] md:min-h-0"}`}>
      {compact ? <PhoneNavigation disabled={disabled} onNavigate={go} onSignOut={() => void logout()} /> : tour.panel}
      <SidebarInset className={compact ? "min-w-0" : `member-workspace-content min-w-0 md:min-h-0 md:overflow-clip md:rounded-xl md:border md:border-border/70 md:shadow-sm ${chatId ? "bg-card dark:bg-background" : ""}`}>
        {mail || /^\/members\/[^/]+/.test(location.pathname) ? (
          <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
            {content}
          </div>
        ) : (
          <>
            {chatId ? (
              <header className="flex h-member-header shrink-0 items-center gap-3 pl-3">
                {chat && <>
                  <h1 className="min-w-0 truncate text-sm font-medium">{chat.title}</h1>
                  <ChatActions key={chat.id} chat={chat} />
                </>}
              </header>
            ) : !compact && !/^\/(?:chats\/?)?$/.test(location.pathname) && !directoryIndex && !directoryRecord && location.pathname !== "/settings/workspace" && (
            <header className="flex h-member-header shrink-0 items-center border-b">
              <div className="flex min-w-0 items-center gap-2 px-5">
                <Breadcrumb className="min-w-0">
                  <BreadcrumbList className="min-w-0 flex-nowrap">
                    {page && (
                      <>
                        <BreadcrumbItem className="hidden lg:block">
                          {page.team.title}
                        </BreadcrumbItem>
                        <BreadcrumbSeparator className="hidden lg:block" />
                      </>
                    )}
                    {budgetDetail && <>
                      <BreadcrumbItem><BreadcrumbLink asChild><a {...destinationLink(financeRoutes.budgets, disabled, go)}>{uiText("Budgets")}</a></BreadcrumbLink></BreadcrumbItem>
                      <BreadcrumbSeparator />
                    </>}
                    {breadcrumb && <>
                      <BreadcrumbItem className="min-w-0">
                        <BreadcrumbLink asChild>
                          <a className="truncate" {...destinationLink(breadcrumb.href, disabled, go)}>
                            {breadcrumb.name ?? uiText(breadcrumb.label)}
                          </a>
                        </BreadcrumbLink>
                      </BreadcrumbItem>
                      <BreadcrumbSeparator />
                    </>}
                    {department && departmentSubpage && location.pathname !== vehicleCatalogPath && <>
                      <BreadcrumbItem>
                        <BreadcrumbLink asChild>
                          <a {...destinationLink(departmentPath(department.name), disabled, go)}>{department.name}</a>
                        </BreadcrumbLink>
                      </BreadcrumbItem>
                      <BreadcrumbSeparator />
                    </>}
                    {opened && <>
                      <BreadcrumbItem className="min-w-0">
                        <BreadcrumbLink asChild><a className="truncate" {...destinationLink(opened.href, disabled, go)}>{opened.parent}</a></BreadcrumbLink>
                      </BreadcrumbItem>
                      <BreadcrumbSeparator />
                    </>}
                    <BreadcrumbItem className="min-w-0">
                      <BreadcrumbPage className="flex min-w-0 items-center gap-2 font-medium">
                        {project && <IconCube aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
                        <span className="truncate">{opened?.name ?? pageTitle}</span>
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>
              </div>
            </header>
            )}
            <div ref={contentScroll} data-slot="member-page-content" className={compact ? "member-phone-page flex flex-1 flex-col gap-4 p-4" : `flex min-h-0 flex-1 flex-col gap-4 p-4 ${bounded ? "md:overflow-hidden" : "md:overflow-y-auto md:overscroll-none"}`}>
              {content}
            </div>
          </>
        )}
      </SidebarInset>
      </div>
    </>
  );
}

export function MemberShell({ children }: { children?: ReactNode }) {
  return (
    <SidebarProvider open>
      <ChatProvider><Workspace>{children}</Workspace></ChatProvider>
    </SidebarProvider>
  );
}
