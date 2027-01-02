import { lazy, useCallback, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { ProfileContentSkeleton, ReviewCardsSkeleton, WorkspaceShellSkeleton } from "./LoadingSkeletons";
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { DeferredPage } from "@libs/components/DeferredPage";
import { Button } from "@libs/components/ui/button";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import CVBankLogin from "../CVBank/Login";
import {
  clearMemberLanding,
  ensureMemberLanding,
  watchMemberSession,
  type MemberLanding,
} from "../MemberCV/session";
import { MemberViewportGate } from "./MemberViewportGate";
import { MemberThemeProvider } from "./MemberTheme";
import { MemberNavigationProvider } from "./MemberNavigation";
import { memberPages } from "./member-pages";
import { WorkspaceSettings } from "./WorkspaceSettings";
import { MemberShell } from "./MemberShell";
import { reportMemberRender } from "./performance";
import { vehicleCatalogPath } from "../VehicleCatalog/access";
import { MemberErrors, FeedbackToaster, useNotify } from "./MemberNotifications";
import { MemberAccountProvider } from "./MemberAccountContext";
import { MemberLanguageProvider } from "./MemberLanguage";
import { isLocalMemberMode } from "./local-mode";
import { selectLocalMemberProfile } from "./local-member-profile-selection";
import { MemberFeatureAccessProvider, RequireEnabledFeature, RequireMemberFeature, useMemberFeatureAccess } from "./MemberFeatureAccess";
import { clearGmailSessionCache } from "./gmail-session-cache";
import { clearMemberSessionState } from "./member-session-state";
import { RecruitmentAccess, RecruitmentAccessProvider } from "./RecruitmentAccess";
import { FinanceAccessProvider, FinanceGate } from "./FinanceAccess";
import { taskScopeKeys, taskScopes } from "../ProjectManagement/task-scopes";
import { financeRoutes } from "../Finance/routes";
import { HomePage } from "../MemberHome/HomePage";
import { WorkspaceProvider } from "../Workspace/WorkspaceContext";
import {
  ChatPage,
  MemberSettingsPreview,
  TeamWorkspacePreview,
} from "./WorkspacePreview";
import "@fontsource-variable/inter/opsz.css";
import "./member-platform.css";
import "./member-theme.css";

const loadMemberCV = () => import("../MemberCV/MemberCV");
const loadCvSections = () => import("../MemberCV/MemberCvSections");
const FundingApplications = lazy(() => import("../Finance/FundingApplications"));
const FinanceReviews = lazy(() => import("../PartnerDeals/FinanceReviews"));
const WonDeals = lazy(memberPages.WonDeals);
const PartnerDirectory = lazy(memberPages.PartnerDirectory);
const SponsorPipeline = lazy(memberPages.SponsorPipeline);
const PartnerRequests = lazy(memberPages.PartnerRequests);
const PartnerAccess = lazy(memberPages.PartnerAccess);
const UserGuide = lazy(() => import("./UserGuide"));
const CalendarPage = lazy(memberPages.CalendarPage);
const MailWorkspace = lazy(memberPages.MailWorkspace);
const RecruitmentPortal = lazy(memberPages.RecruitmentPortal);
const DepartmentBudgetPage = lazy(() => import("../Finance/DepartmentBudgetPage"));
const ManagementPurchasesPage = lazy(memberPages.ManagementPurchasesPage);
const FinanceEntry = lazy(memberPages.FinanceEntry);
const MemberProfile = lazy(() => import("../Workspace/MemberProfile"));
const MembersPage = lazy(memberPages.MembersPage);
const ProjectDetailPage = lazy(memberPages.ProjectDetailPage);
const DepartmentHomePage = lazy(memberPages.DepartmentHomePage);
const ProjectsPage = lazy(memberPages.ProjectsPage);
const DepartmentsPage = lazy(memberPages.DepartmentsPage);
const SystemsPage = lazy(memberPages.SystemsPage);
const SchedulePage = lazy(memberPages.SchedulePage);
const InventoryPage = lazy(memberPages.InventoryPage);
const VehicleCatalogPage = lazy(memberPages.VehicleCatalogPage);
const DepartmentProjectsPage = lazy(memberPages.DepartmentProjectsPage);
const ModuleTasksPage = lazy(memberPages.ModuleTasksPage);
const DepartmentTasksPage = lazy(memberPages.DepartmentTasksPage);
const ProjectManagement = lazy(memberPages.ProjectManagement);
const TaskDetailPage = lazy(() => import("../ProjectManagement/TaskDetail"));

export function MemberProfileRoute() {
  const { pathname, search } = useLocation();
  const onSettled = useCallback((outcome: "rendered" | "failed") => reportMemberRender(pathname, outcome), [pathname]);
  const query = new URLSearchParams(search);
  const sections = query.get("cv-editor") === "sections"
    || (isLocalMemberMode() && query.get("cv-prototype") === "1");
  return <DeferredPage throwOnError key={sections ? "sections" : "profile"} load={sections ? loadCvSections : loadMemberCV} onSettled={onSettled} fallback={<ProfileContentSkeleton />} />;
}

export function MemberAccess({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [landing, setLanding] = useState<MemberLanding | null>(null);
  useLayoutEffect(() => {
    if (landing?.phase === "unavailable") return reportMemberRender(location.pathname, "failed");
  }, [landing?.phase, location.pathname]);
  const [attempt, setAttempt] = useState(0);
  const notify = useNotify();
  const retryAccess = useCallback(() => {
    clearMemberLanding();
    setLanding(null);
    setAttempt((value) => value + 1);
  }, []);
  useEffect(() => {
    if (landing?.phase === "unavailable") notify("Sign-in unavailable", "Member sign-in is temporarily unavailable. Please try again.", {
      id: "member-access", variant: "error", href: null, action: { label: "Try again", onClick: retryAccess },
    });
  }, [landing?.phase, notify, retryAccess]);

  useEffect(() => {
    let active = true;
    void ensureMemberLanding()
      .then(async (next) => {
        // Capture the fixture role before page preferences remove setup parameters.
        if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && next.phase === "signed-in") {
          selectLocalMemberProfile(isLocalMemberMode());
        }
        if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode() && next.phase === "signed-in" && ["season", "forecast"].includes(new URLSearchParams(window.location.search).get("financeScenario") ?? "")) {
          try { const scenarios = await import("../Finance/local-season-scenario"); if (new URLSearchParams(window.location.search).get("financeScenario") === "forecast") await scenarios.prepareLocalPipelineForecastScenario(); else await scenarios.prepareLocalSeasonScenario(); }
          catch (error) { if (active) notify("Could not prepare test data", error instanceof Error ? error.message : "Try again.", { variant: "error", href: null, action: { label: "Try again", onClick: retryAccess } }); }
        }
        if (import.meta.env.DEV && import.meta.env.MODE === "member-local" && isLocalMemberMode() && next.phase === "signed-in" && new URLSearchParams(window.location.search).get("testData") === "full") {
          try { await (await import("./local-platform-scenario")).prepareLocalPlatformScenario(); }
          catch (error) { if (active) notify("Could not prepare test data", error instanceof Error ? error.message : "Try again.", {variant: "error", href: null, action: {label: "Try again", onClick: retryAccess}}); }
        }
        if (active) setLanding(next);
      })
      .catch(() => {
        if (active)
          setLanding({
            phase: "unavailable",
            token: null,
            userId: null,
            status: null,
            error: null,
          });
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  // Explicit sign-out can leave the member routes before the session watcher
  // observes expiry. Keep mail, drafts and filters only within this workspace.
  useEffect(() => () => { clearGmailSessionCache(); clearMemberSessionState(); }, []);
  useEffect(() => {
    // The CV editor manages its own session expiry and unsaved input.
    if (location.pathname === "/profile") return;
    return watchMemberSession(() => {
      clearGmailSessionCache();
      clearMemberSessionState();
      navigate("/login", { replace: true });
    }, undefined, { current: landing?.userId ?? null });
  }, [navigate, location.pathname, landing?.userId]);

  if (!landing)
    return (
      <WorkspaceShellSkeleton label="Verifying your Helix account" />
    );
  if (landing.phase === "signed-out") {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: `${location.pathname}${location.search}${location.hash}`,
        }}
      />
    );
  }
  if (landing.phase === "unavailable")
    return (
      <main className="member-platform-status">
        <Button
          type="button"
          variant="outline"
          onClick={retryAccess}
        >
          Try again
        </Button>
      </main>
    );
  const memberWorkspace = (
    <MemberErrors key={landing.userId}>
      <MemberFeatureAccessProvider key={landing.userId} userId={landing.userId}>
        <RecruitmentAccessProvider key={landing.userId} userId={landing.userId ?? ""}>
          <WorkspaceProvider key={landing.userId}><FinanceAccessProvider key={landing.userId} userId={landing.userId ?? ""}>{children ?? <Outlet />}</FinanceAccessProvider></WorkspaceProvider>
        </RecruitmentAccessProvider>
      </MemberFeatureAccessProvider>
    </MemberErrors>
  );
  return (
    <MemberAccountProvider account={landing.account ?? null}>
      <MemberLanguageProvider>{memberWorkspace}</MemberLanguageProvider>
    </MemberAccountProvider>
  );
}

function LegacyMemberRedirect({ to }: { to: string }) {
  const location = useLocation();
  return (
    <Navigate
      to={{ pathname: to, search: location.search, hash: location.hash }}
      replace
    />
  );
}

/** Engineering projects are an area in Projects. Older links keep their filters and layout. */
function EngineeringProjectsRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set("area", "production");
  return <Navigate to={{ pathname: "/projects", search: params.toString(), hash: location.hash }} replace />;
}

/** Parts are in the list of the car. Older links keep the part they lead to. */
function PartsRedirect() {
  const { search, hash, state } = useLocation();
  const params = new URLSearchParams(search);
  params.set("view", "list");
  if (!params.has("placement") && !params.has("tab")) params.set("parts", "1");
  return <Navigate to={{ pathname: "/production/systems", search: params.toString(), hash }} state={state} replace />;
}
/** Stock and test history moved to Inventory. */
function SystemsRoute() {
  const { search, hash, state } = useLocation();
  const params = new URLSearchParams(search), tab = params.get("tab");
  if (tab !== "inventory" && tab !== "testing") return <SystemsPage />;
  params.set("tab", tab === "inventory" ? "stock" : tab);
  params.delete("view");
  return <Navigate to={{ pathname: "/production/inventory", search: params.toString(), hash }} state={state} replace />;
}
/** A subsystem used to open in the schedule. Tasks and older links still lead there. */
function ScheduleRoute() {
  const { search, hash, state } = useLocation();
  const params = new URLSearchParams(search);
  if (!params.has("component") && !params.has("step")) return <SchedulePage />;
  for (const name of ["view", "group", "collapsed"]) params.delete(name);
  return <Navigate to={{ pathname: "/production/systems", search: params.toString(), hash }} state={state} replace />;
}

function TeamFeatureRoute() {
  const { teamId = "" } = useParams();
  return <RequireMemberFeature feature={`team.${teamId}`}><TeamWorkspacePreview /></RequireMemberFeature>;
}

function RecruitmentFeatureRoute() {
  return <RequireMemberFeature feature="recruitment.manage"><RecruitmentAccess><RecruitmentPortal /></RecruitmentAccess></RequireMemberFeature>;
}

function FinanceReviewsRoute() {
  const { member, status, reload } = useMemberFeatureAccess();
  if (status === "loading") return <ReviewCardsSkeleton label="Loading funding reviews" />;
  if (status === "unavailable") return <Button variant="outline" className="self-start" onClick={reload}>Try again</Button>;
  if (!member?.sponsorPages.financeReviews) return <Navigate to="/" replace />;
  return <FinanceGate page="overview"><FinanceReviews /></FinanceGate>;
}

export default function MemberPlatform() {
  return (
    <MemberThemeProvider>
      <MemberViewportGate>
      <TooltipProvider>
        <MemberNavigationProvider>
        <div className="member-platform portal-root">
          <Routes>
            <Route path="/login" element={<CVBankLogin />} />
            <Route path="/" element={<MemberAccess />}>
              <Route element={<MemberShell />}>
                <Route index element={<HomePage />} />
                <Route path="chats" element={<ChatPage />} />
                <Route path="chats/:chatId" element={<ChatPage />} />
                <Route path="profile" element={<MemberProfileRoute />} />
                <Route path="calendar" element={<RequireEnabledFeature feature="calendar"><CalendarPage /></RequireEnabledFeature>} />
                <Route path="recruiting" element={<LegacyMemberRedirect to="/recruiting/applications" />} />
                <Route path="recruiting/applications" element={<RecruitmentFeatureRoute />} />
                <Route path="recruiting/positions" element={<RecruitmentFeatureRoute />} />
                <Route path="companies" element={<PartnerDirectory key="companies" kind="company" />} />
                <Route path="contacts" element={<PartnerDirectory key="contacts" kind="contact" />} />
                <Route path="sponsor-pipeline" element={<SponsorPipeline />} />
                <Route path="partner-deals" element={<WonDeals />} />
                <Route path="partner-requests" element={<PartnerRequests />} />
                <Route path="partner-access" element={<PartnerAccess />} />
                <Route path="finance/funding-applications" element={<FundingApplications />} />
                <Route path="finance/sponsor-reviews" element={<FinanceReviewsRoute />} />
                <Route path="finance" element={<FinanceEntry page="overview" />} />
                <Route path={financeRoutes.purchases} element={<ManagementPurchasesPage />} />
                <Route path="departments/management/purchases" element={<LegacyMemberRedirect to={financeRoutes.purchases} />} />
                <Route path="finance/budgets/:budgetDepartmentSlug" element={<DepartmentBudgetPage />} />
                <Route path="finance/budgets" element={<FinanceEntry page="budgets" />} />
                <Route path="finance/financing" element={<LegacyMemberRedirect to={financeRoutes.overview} />} />
                <Route path="finance/funding" element={<LegacyMemberRedirect to={financeRoutes.overview} />} />
                <Route path="teams/finance" element={<LegacyMemberRedirect to="/finance" />} />
                <Route path="teams/finance/budget" element={<LegacyMemberRedirect to="/finance/budgets" />} />
                <Route path="teams/finance/expenses" element={<LegacyMemberRedirect to={financeRoutes.purchases} />} />
                <Route path="teams/finance/*" element={<LegacyMemberRedirect to="/finance" />} />
                <Route path="admin/access" element={<LegacyMemberRedirect to="/members" />} />
                <Route path="mail" element={<RequireEnabledFeature feature="inbox"><MailWorkspace /></RequireEnabledFeature>} />
                <Route path="members/:memberId/:view?" element={<MemberProfile />} />
                <Route path="members" element={<MembersPage />} />
                <Route path="projects" element={<ProjectsPage />} />
                <Route path="production/projects" element={<EngineeringProjectsRedirect />} />
                <Route path="business/projects" element={<ProjectsPage moduleScope="business" />} />
                <Route path="projects/:projectId" element={<ProjectDetailPage />} />
                <Route path="departments" element={<DepartmentsPage />} />
                <Route path="departments/:departmentId/tasks" element={<DepartmentTasksPage />} />
                <Route path="production/systems" element={<SystemsRoute />} />
                <Route path="production/bom" element={<PartsRedirect />} />
                <Route path="production/schedule" element={<ScheduleRoute />} />
                <Route path="production/inventory" element={<InventoryPage />} />
                <Route path={vehicleCatalogPath.slice(1)} element={<VehicleCatalogPage />} />
                <Route path="departments/management/season-structure" element={<LegacyMemberRedirect to={vehicleCatalogPath} />} />
                <Route path="departments/:departmentId/projects" element={<DepartmentProjectsPage />} />
                <Route path="departments/:departmentId" element={<DepartmentHomePage />} />
                {taskScopeKeys.map(key => {
                  const page = <ModuleTasksPage moduleKey={key} />;
                  return <Route key={key} path={taskScopes[key].path}
                    element={key === "finance" ? <FinanceGate page="tasks">{page}</FinanceGate> : page} />;
                })}
                <Route path="tasks" element={<ProjectManagement key="tasks" personal />} />
                <Route path="tasks/:taskId" element={<TaskDetailPage />} />
                <Route path="season-overview" element={<ProjectManagement key="season" />} />
                <Route path="project-management" element={<LegacyMemberRedirect to="/season-overview" />} />
                <Route path="project-management/*" element={<LegacyMemberRedirect to="/season-overview" />} />
                <Route path="teams/mechanical-production/:sectionId" element={<LegacyMemberRedirect to="/departments/mechanical-and-production" />} />
                <Route path="user-guide" element={<UserGuide />} />
                <Route path="settings" element={<MemberSettingsPreview />} />
                <Route path="settings/workspace" element={<WorkspaceSettings />} />
                <Route path="teams/:teamId/:sectionId" element={<TeamFeatureRoute />} />
                <Route path="recruiting/login" element={<LegacyMemberRedirect to="/recruiting/applications" />} />
                <Route path="recruitment" element={<LegacyMemberRedirect to="/recruiting/applications" />} />
                <Route path="recruitment/*" element={<LegacyMemberRedirect to="/recruiting/applications" />} />
                <Route path="member/login" element={<LegacyMemberRedirect to="/login" />} />
                <Route path="member/profile" element={<LegacyMemberRedirect to="/profile" />} />
                <Route path="cv-bank" element={<LegacyMemberRedirect to="/login" />} />
                <Route path="cv-bank/login" element={<LegacyMemberRedirect to="/login" />} />
                <Route path="cv-bank/profile" element={<LegacyMemberRedirect to="/profile" />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Route>
          </Routes>
          <FeedbackToaster />
        </div>
        </MemberNavigationProvider>
      </TooltipProvider>
      </MemberViewportGate>
    </MemberThemeProvider>
  );
}
