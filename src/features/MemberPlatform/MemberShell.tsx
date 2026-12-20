import { Suspense } from "react";
import { MemberRouteSkeleton } from "./LoadingSkeletons";
import { IconCube, IconReceipt } from "@tabler/icons-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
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
import { FeatureToggleMenu } from "./FeatureToggleMenu";
import { useMemberNavigation } from "./MemberNavigation";
import { previewPage } from "./workspace-preview-data";
import { departmentBudgetPath, financePageTitle, financeRoutes } from "../Finance/routes";
import { useFinanceAccess } from "./FinanceAccess";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { reportMemberRender } from "./performance";
import { useWorkspace, workAccessKey } from "../Workspace/WorkspaceContext";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import { departmentPath } from "../Workspace/types";
import { MemberPagePreferences } from "./MemberPagePreferences";
import { RegisterPurchaseDialog } from "../Finance/RegisterPurchaseDialog";
import { isManagementMember } from "../Finance/purchase-access";
import { Button } from "@libs/components/ui/button";

// Mount inside Suspense so the fallback never finishes a navigation.
function MemberRouteTiming() {
  const { pathname } = useLocation();
  const workspace = useWorkspace();
  const member = useMemberFeatureAccess();
  const needsDirectory = pathname === "/" || /^\/(projects|members|departments|(?:production|business)\/(?:projects|tasks))\/*$/i.test(pathname);
  const directory = !needsDirectory || workspace?.data ? "ready" : workspace?.loading ? "loading" : "unavailable";
  const recruiting = /^\/recruiting\/*$/i.test(pathname);
  const access = pathname === "/" || recruiting ? member.status : "ready";
  useLayoutEffect(() => {
    // Mail and Profile signal their own list or deferred module readiness.
    if (/^\/(mail|profile)\/*$/i.test(pathname)) return;
    if (recruiting && access !== "unavailable") return;
    if (!needsDirectory && !recruiting) return reportMemberRender(pathname, "rendered");
    if (access === "unavailable" || directory === "unavailable") return reportMemberRender(pathname, "failed");
    if (access === "ready" && directory === "ready") return reportMemberRender(pathname, "usable");
  }, [pathname, needsDirectory, recruiting, access, directory]);
  return null;
}

function Workspace({ children }: { children?: ReactNode }) {
  const { t: uiText } = useMemberLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const contentScroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (contentScroll.current) contentScroll.current.scrollTop = 0; }, [location.pathname]);
  const { setOpenMobile, isMobile } = useSidebar();
  const navigation = useMemberNavigation();
  const [busy, setBusy] = useState(false);
  const notify = useNotify();
  const profile = location.pathname === "/profile";
  const mail = location.pathname.startsWith("/mail");
  const taskDetail = /^\/tasks\/[^/]+\/?$/.test(location.pathname);
  const taskBoard = /^\/(?:(?:departments\/[^/]+|production|business)\/)?(?:tasks|projects)\/?$/.test(location.pathname) && new URLSearchParams(location.search).get("view") === "board";
  const record = new URLSearchParams(location.search).get("record");
  const directoryRecord = /^\/(companies|contacts)\/?$/.test(location.pathname) && record && record !== "new";
  const projectIndex = /^\/(?:(?:departments\/[^/]+|production|business)\/)?projects\/?$/.test(location.pathname);
  const directoryIndex = projectIndex || /^\/(members|departments)\/?$/.test(location.pathname);
  const projectDetail = /^\/projects\/[^/]+\/?$/.test(location.pathname);
  const projectTimeline = projectIndex && new URLSearchParams(location.search).get("view") === "timeline";
  const { chat, chatId } = useChats();
  const bounded = !!chatId || projectDetail || projectTimeline || taskDetail || taskBoard || /^\/(sponsor-pipeline|companies|contacts)\/?$/.test(location.pathname);
  const page = previewPage(location.pathname);
  const seasonOverview = location.pathname === "/season-overview" || location.pathname.startsWith("/project-management");
  const directory = useWorkspace()?.data;
  const { member } = useMemberFeatureAccess();
  const isAdmin = member?.roles.some(role => role.key === "platform_administrator");
  const canRegisterPurchase = isManagementMember(directory);
  const department = directory?.departments?.find(item => location.pathname === departmentPath(item.name) || location.pathname.startsWith(`${departmentPath(item.name)}/`));
  const budgetDetail = location.pathname.startsWith(`${financeRoutes.budgets}/`);
  const budgetDirectory = useFinanceAccess().budgets;
  const budgetDepartment = [...(budgetDirectory?.departments ?? []), ...(directory?.departments ?? [])].find(item => location.pathname === departmentBudgetPath(item.name));
  const project = directory?.projects?.find(item => location.pathname === `/projects/${item.id}`);
  const departmentSubpage = department && location.pathname !== departmentPath(department.name)
    ? location.pathname.slice(departmentPath(department.name).length + 1).split("/")[0]
    : null;
  const workspaceTitle = location.pathname.startsWith("/members") ? "Members" : location.pathname.startsWith("/projects") ? project?.name ?? "Projects" : location.pathname.startsWith("/departments") ? department ? departmentSubpage ? departmentSubpage[0].toUpperCase() + departmentSubpage.slice(1) : department.name : uiText("Departments") : null;
  const pageTitle = (location.pathname === "/companies" ? "Companies" : location.pathname === "/contacts" ? "Contacts" : location.pathname === vehicleCatalogPath ? "Vehicle systems" : location.pathname === "/finance/sponsor-reviews" ? "Sponsor funding reviews" : location.pathname === "/sponsor-pipeline" ? "Pipeline" : location.pathname === "/partner-deals" ? "Partner agreements" : null) ?? (budgetDetail ? budgetDepartment?.name ?? "Department budget" : null) ?? financePageTitle(location.pathname) ?? workspaceTitle ?? (seasonOverview ? "Season Overview" : location.pathname.startsWith("/tasks") ? taskDetail ? "Task details" : "Tasks" : profile
    ? "Profile"
    : location.pathname === "/user-guide"
      ? uiText("User Guide")
    : location.pathname === "/settings"
      ? uiText("Settings")
      : location.pathname === "/recruiting"
        ? "Recruiting"
      : location.pathname === "/calendar"
        ? uiText("Calendar")
        : mail
          ? uiText("Inbox")
          : (page?.section.title ?? "Home"));
  const disabled = busy || Boolean(navigation?.editor?.busy);
  const content = (
    <MemberPageBoundary path={location.pathname} translate={uiText}>
      <Suspense key={workAccessKey(location.pathname, directory)} fallback={<MemberRouteSkeleton />}>
        {children ?? <Outlet />}
        <MemberRouteTiming />
      </Suspense>
    </MemberPageBoundary>
  );

  function go(to: string, opener?: HTMLElement) {
    if (disabled) return;
    if (isMobile) setOpenMobile(false);
    if (navigation?.editor) navigation.editor.navigate(to, opener);
    else {
      navigate(to);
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
        <AppSidebar
          variant="inset"
          onNavigate={go}
          onSignOut={() => void logout()}
          disabled={disabled}
        />
      </MemberFeedbackDialog>
      <div className="flex min-w-0 flex-1 flex-col md:m-2 md:ml-0 md:h-[calc(100svh-1rem)] md:min-h-0">
      <SidebarInset className={`member-workspace-content min-w-0 md:min-h-0 md:overflow-clip md:rounded-xl md:border md:border-border/70 md:shadow-sm ${chatId ? "bg-card dark:bg-background" : ""}`}>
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
            ) : location.pathname !== "/" && !directoryIndex && !directoryRecord && (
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
                      <BreadcrumbItem><BreadcrumbLink asChild><button type="button" disabled={disabled} onClick={event => go(financeRoutes.budgets, event.currentTarget)}>Budgets</button></BreadcrumbLink></BreadcrumbItem>
                      <BreadcrumbSeparator />
                    </>}
                    {taskDetail && <>
                      <BreadcrumbItem><BreadcrumbLink asChild><button type="button" disabled={disabled} onClick={event => go("/tasks", event.currentTarget)}>Tasks</button></BreadcrumbLink></BreadcrumbItem>
                      <BreadcrumbSeparator />
                    </>}
                    {project && <>
                      <BreadcrumbItem>
                        <BreadcrumbLink asChild>
                          <button type="button" disabled={disabled} onClick={event => go("/projects", event.currentTarget)}>Projects</button>
                        </BreadcrumbLink>
                      </BreadcrumbItem>
                      <BreadcrumbSeparator />
                    </>}
                    {department && departmentSubpage && <>
                      <BreadcrumbItem>
                        <BreadcrumbLink asChild>
                          <button type="button" disabled={disabled} onClick={event => go(departmentPath(department.name), event.currentTarget)}>{department.name}</button>
                        </BreadcrumbLink>
                      </BreadcrumbItem>
                      <BreadcrumbSeparator />
                    </>}
                    <BreadcrumbItem className="min-w-0">
                      <BreadcrumbPage className="flex min-w-0 items-center gap-2 font-medium">
                        {project && <IconCube aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
                        <span className="truncate">{pageTitle}</span>
                      </BreadcrumbPage>
                    </BreadcrumbItem>
                  </BreadcrumbList>
                </Breadcrumb>
              </div>
            </header>
            )}
            <div ref={contentScroll} data-slot="member-page-content" className={`flex min-h-0 flex-1 flex-col gap-4 p-4 ${bounded ? "md:overflow-hidden" : "md:overflow-y-auto md:overscroll-none"}`}>
              {content}
            </div>
          </>
        )}
      </SidebarInset>
      {(isAdmin || canRegisterPurchase) && <footer aria-label={uiText("Workspace actions")} className="flex h-8 shrink-0 items-center px-1">
        {isAdmin && <FeatureToggleMenu disabled={disabled} />}
        {canRegisterPurchase && <RegisterPurchaseDialog><Button type="button" variant="ghost" size="xs" className="ml-auto gap-1.5 px-1.5 font-normal text-muted-foreground" disabled={disabled}><IconReceipt aria-hidden="true" className="size-3.5" />Register a purchase</Button></RegisterPurchaseDialog>}
      </footer>}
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
