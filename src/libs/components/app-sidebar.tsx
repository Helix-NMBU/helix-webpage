import { taskScopes } from "@/features/ProjectManagement/task-scopes";
import { useMemberLanguage } from "@/features/MemberPlatform/MemberLanguage";
import * as React from "react";
import {
  IconAdjustmentsHorizontal,
  IconBriefcase,
  IconHeartHandshake,
  IconTarget,
  IconChecklist,
  IconShoppingCart,
  IconCalendar,
  IconTool,
  IconSpeakerphone,
  IconEdit,
  IconFileText,
  IconLayoutKanban,
  IconLayoutDashboard,
  IconContract,
  IconSmartHome,
  IconCube,
  IconUsers,
  IconUserSquare,
  IconBuilding,
  IconBuildingWarehouse,
  IconAddressBook,
  IconCheckbox,
  IconInbox,
  IconKey,
  IconMessages,
  IconReceipt,
  IconWallet,
  IconUsersGroup,
  IconUser,
  IconSettings,
  IconSitemap,
  IconTimeline,
  IconSubtask,
} from "@tabler/icons-react";
import { useLocation } from "react-router-dom";
import { preloadMemberPage } from "@/features/MemberPlatform/member-pages";
import { NavMain, type Destination, type NavItem } from "@libs/components/nav-main";
import { NavUser } from "@libs/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@libs/components/ui/sidebar";
import { MemberIconButton } from "@/features/MemberPlatform/MemberIconButton";
import { MemberSearch, type SearchPage } from "@/features/MemberPlatform/MemberSearch";
import { ChatSidebar } from "@/features/MemberPlatform/MemberChats";
import { MemberFeedbackTrigger } from "@/features/MemberPlatform/MemberFeedbackDialog";
import { hasModuleWork } from "@/features/MemberPlatform/sidebar-destination";
import { useWorkspace } from "@/features/Workspace/WorkspaceContext";
import { useRecruitmentAccess } from "@/features/MemberPlatform/RecruitmentAccess";
import { useFinanceAccess } from "@/features/MemberPlatform/FinanceAccess";
import { isPlatformAdministrator, useMemberFeatureAccess } from "@/features/MemberPlatform/MemberFeatureAccess";
import { isManagementMember } from "@/features/Finance/purchase-access";
import { financeRoutes } from "@/features/Finance/routes";
import { canBrowseBom } from "@/features/Bom/access";
import { canManageVehicleCatalog, vehicleCatalogPath } from "@/features/VehicleCatalog/access";

function modulePages(item: NavItem, section?: string): SearchPage[] {
  return "items" in item ? item.items.flatMap(child => modulePages(child, item.title)) : [{ ...item, section }];
}

export type MemberSidebarActions = {
  getStarted?: React.ReactNode;
  activeUrl: string;
  onNavigate: (to: string, opener?: HTMLElement) => void;
  onSignOut: () => void;
  disabled: boolean;
};

export function AppSidebar({
  getStarted,
  activeUrl,
  onNavigate,
  onSignOut,
  disabled,
  ...props
}: React.ComponentProps<typeof Sidebar> & MemberSidebarActions) {
  const { t: uiText } = useMemberLanguage();
  const location = useLocation();
  const content = React.useRef<HTMLDivElement>(null);
  function revealCurrentPage() {
    content.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: "nearest" });
  }
  const recruitment = useRecruitmentAccess();
  const finance = useFinanceAccess();
  const featureAccess = useMemberFeatureAccess();
  const workspaceSession = useWorkspace();
  const workspace = workspaceSession?.data;
  const position = workspaceSession?.loading ? null
    : workspace?.members.find(member => member.id === workspace.viewerId)?.helixRole;
  const sponsor = featureAccess.member?.sponsorPages;
  const toggles = featureAccess.member?.featureToggles;
  const production: Destination[] = [
    ...(canBrowseBom(workspace) ? [
      { title: "Systems", url: "/production/systems", icon: IconSubtask, keywords: ["Parts", "Components", "Bill of materials", "BOM", "CCBOM", "Cost report"] },
      { title: "Schedule", url: "/production/schedule", icon: IconTimeline, keywords: ["Orders", "Machines"] },
      { title: "Inventory", url: "/production/inventory", icon: IconBuildingWarehouse, keywords: ["Stock", "Materials", "Bolts", "Tools", "Storage"] },
    ] : []),
    ...(hasModuleWork(workspace, "production") ? [{ title: "Tasks", url: taskScopes.production.path, icon: IconCheckbox }] : []),
  ];
  const partnerships: Destination[] = [];
  if (sponsor?.pipeline) {
    partnerships.push({ title: "Pipeline", url: "/sponsor-pipeline", icon: IconLayoutKanban });
    if (sponsor.directory) partnerships.push(
      { title: "Companies", url: "/companies", icon: IconBuilding },
      { title: "Contacts", url: "/contacts", icon: IconAddressBook },
    );
  }
  if (sponsor?.agreements) partnerships.push({ title: "Agreements", url: "/partner-deals", icon: IconContract });
  if (sponsor?.requests) partnerships.push(
    { title: "Partner requests", url: "/partner-requests", icon: IconMessages },
    { title: "Partner access", url: "/partner-access", icon: IconKey },
  );
  // Agreement viewers keep the page while it is empty. Loading it still needs project access.
  if (hasModuleWork(workspace, "deliverables") || (sponsor?.agreements && workspace?.projectAccess)) {
    partnerships.push({ title: taskScopes.deliverables.title, url: taskScopes.deliverables.path, icon: IconChecklist });
  }
  const marketing: Destination[] = hasModuleWork(workspace, "business") ? [
    { title: "Projects", url: "/business/projects", icon: IconCube },
    { title: "Tasks", url: taskScopes.business.path, icon: IconCheckbox },
  ] : [];
  const business = [
    { id: "partnerships" as const, title: "Partnerships", icon: IconHeartHandshake, items: partnerships },
    { id: "marketing" as const, title: "Marketing", icon: IconTarget, items: marketing },
  ].filter(group => group.items.length);

  const financeLinks: Destination[] = finance.access === "allowed" ? [
    { title: "Income & Spend", url: financeRoutes.overview, icon: IconReceipt },
    { title: "Budgets", url: financeRoutes.budgets, icon: IconWallet },
  ] : [];
  if (isManagementMember(workspace)) {
    financeLinks.push({ title: "Purchases", url: financeRoutes.purchases, icon: IconShoppingCart });
  }
  if (finance.access === "allowed" && hasModuleWork(workspace, "finance")) {
    financeLinks.push({ title: "Tasks", url: taskScopes.finance.path, icon: IconCheckbox });
  }
  const modules: NavItem[] = [
    { id: "production", title: "Engineering", icon: IconTool, items: production },
    { id: "business", title: "Business & Marketing", icon: IconSpeakerphone, items: business },
    { id: "finance", title: "Finance", icon: IconWallet, items: financeLinks },
  ];
  const recruitingAllowed = featureAccess.canAccess("recruitment.manage") && recruitment.access === "allowed";
  if (recruitingAllowed) modules.push({
    id: "recruiting", title: "Recruiting", icon: IconUsersGroup, items: [
      { title: "Applications", url: "/recruiting/applications", icon: IconFileText },
      { title: "Positions", url: "/recruiting/positions", icon: IconBriefcase },
    ],
  });
  const personal: Destination[] = [
    { title: "Home", url: "/", icon: IconSmartHome },
    ...(toggles?.calendar ? [{ title: "Calendar", url: "/calendar", icon: IconCalendar }] : []),
    { title: "My tasks", url: "/tasks", icon: IconCheckbox },
  ];
  const work: Destination[] = [
    ...(workspace?.projectAccess ? [{ title: "Season Overview", url: "/season-overview", icon: IconLayoutDashboard }] : []),
    { title: "Projects", url: "/projects", icon: IconCube },
  ];
  const organization: Destination[] = [
    { title: "Members", url: "/members", icon: IconUsers },
    { title: "Departments", url: "/departments", icon: IconUserSquare },
  ];
  // Search offers the same destinations as the sidebar and the pages reached from them, so it never lists a page the member cannot open.
  const searchPages: SearchPage[] = [
    ...personal,
    ...(toggles?.inbox ? [{ title: "Inbox", url: "/mail", icon: IconInbox }] : []),
    ...work,
    ...modules.flatMap(item => modulePages(item)),
    ...(canManageVehicleCatalog(workspace) ? [{ title: "Edit systems", url: vehicleCatalogPath, icon: IconSitemap, section: "Engineering" }] : []),
    ...organization,
    { title: "New chat", url: "/chats", icon: IconEdit },
    { title: "Profile", url: "/profile", icon: IconUser },
    { title: "Settings", url: "/settings", icon: IconSettings },
    ...(isPlatformAdministrator(featureAccess.member) ? [{ title: "Workspace settings", url: "/settings/workspace", icon: IconAdjustmentsHorizontal }] : []),
    { title: "User Guide", url: "/user-guide", icon: IconFileText },
  ];
  const nav = {
    activeUrl,
    pathname: location.pathname,
    owner: featureAccess.authUserId,
    onIntent: preloadMemberPage,
    onNavigate,
    disabled,
  };

  // Late access results can push the active destination below the viewport.
  React.useLayoutEffect(revealCurrentPage, [
    activeUrl, location.pathname, production.length, partnerships.length, marketing.length, financeLinks.length,
    recruitingAllowed, workspace?.projectAccess, toggles?.calendar,
  ]);
  // Opening a group animates its height, so its current page is only in place at the end.
  function revealAfterOpening(event: React.AnimationEvent<HTMLElement>) {
    const group = event.target as HTMLElement;
    if (group.dataset.slot === "collapsible-content" && group.dataset.state === "open"
      && group.querySelector('[aria-current="page"]')) revealCurrentPage();
  }
  return (
    <Sidebar className="member-sidebar" {...props}>
      <SidebarHeader className="shrink-0 flex-row items-center gap-1.5 py-2">
        <MemberSearch pages={searchPages} companies={!!sponsor?.pipeline && !!sponsor.directory} disabled={disabled} onNavigate={onNavigate} />
        <div className="flex shrink-0 items-center gap-1.5">
          {toggles?.inbox && <MemberIconButton
            icon={IconInbox}
            data-tour-target="inbox"
            label="Inbox"
            data-active={location.pathname.startsWith("/mail")}
            aria-current={location.pathname.startsWith("/mail") ? "page" : undefined}
            className="text-sidebar-foreground/80 hover:bg-sidebar-accent data-[active=true]:bg-sidebar-accent"
            disabled={disabled}
            onPointerEnter={() => preloadMemberPage("/mail")}
            onFocus={() => preloadMemberPage("/mail")}
            onClick={event => onNavigate("/mail", event.currentTarget)}
          />}
          <MemberIconButton
            icon={IconEdit}
            label="New chat"
            className="size-7 rounded-full border-sidebar-border bg-background text-foreground hover:bg-sidebar-accent dark:hover:bg-sidebar-accent"
            aria-current={/^\/chats\/?$/.test(location.pathname) ? "page" : undefined}
            disabled={disabled}
            onClick={event => onNavigate("/chats", event.currentTarget)}
          />
        </div>
      </SidebarHeader>
      <SidebarContent ref={content} className="gap-1" onAnimationEnd={revealAfterOpening}>
        <NavMain {...nav} items={personal} />
        <NavMain {...nav} section="Workspace" items={work} />
        <NavMain {...nav} section="Modules" items={modules} />
        <NavMain {...nav} section="Organization" items={organization} />
        <ChatSidebar disabled={disabled} onNavigate={onNavigate} />
      </SidebarContent>
      <SidebarFooter className="no-scrollbar max-h-[50svh] shrink-0 gap-1.5 overflow-y-auto py-1">
        <SidebarMenu className="text-sidebar-foreground/85 [&_svg]:text-sidebar-foreground/70">
          {getStarted}
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={uiText("User Guide")}
              isActive={location.pathname === "/user-guide"}
              aria-current={location.pathname === "/user-guide" ? "page" : undefined}
              asChild
            >
              <a
                href={disabled ? undefined : "/user-guide"}
                aria-disabled={disabled}
                onClick={event => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  if (!disabled) onNavigate("/user-guide", event.currentTarget);
                }}
              >
                <IconFileText aria-hidden="true" />
                <span>{uiText("User Guide")}</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {toggles?.feedback && <SidebarMenuItem>
            <MemberFeedbackTrigger disabled={disabled} />
          </SidebarMenuItem>}
        </SidebarMenu>
        <SidebarSeparator className="mx-0" />
        <NavUser
          position={position}
          onNavigate={onNavigate}
          onSignOut={onSignOut}
          disabled={disabled}
        />
      </SidebarFooter>
    </Sidebar>
  );
}
