import { useMemberLanguage } from "@/features/MemberPlatform/MemberLanguage";
import * as React from "react";
import {
  IconBell,
  IconEdit,
  IconFileText,
  IconHelpCircle,
  IconSettings,
  IconLayoutKanban,
  IconLayoutDashboard,
  IconContract,
  IconSmartHome,
  IconCube,
  IconUsers,
  IconUserSquare,
  IconBuilding,
  IconAddressBook,
  IconCheckbox,
  IconMail,
  IconReceipt,
  IconWallet,
  IconUsersGroup,
  IconSitemap,
} from "@tabler/icons-react";
import { useLocation } from "react-router-dom";
import { preloadMemberPage } from "@/features/MemberPlatform/member-pages";
import { NavMain } from "@libs/components/nav-main";
import { NavUser } from "@libs/components/nav-user";
import { TeamSwitcher } from "@libs/components/team-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@libs/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@libs/components/ui/tooltip";
import { ChatSidebar } from "@/features/MemberPlatform/MemberChats";
import { ProviderUsage } from "@/features/MemberPlatform/ProviderUsage";
import { useMemberNotifications, useNotify } from "@/features/MemberPlatform/MemberNotifications";
import { useProfileFavorites } from "@/features/Workspace/profile-preferences";
import { useWorkspace } from "@/features/Workspace/WorkspaceContext";
import { getDepartmentIcon } from "@/features/Workspace/department-icons";
import { departmentPath } from "@/features/Workspace/types";
import { useRecruitmentAccess } from "@/features/MemberPlatform/RecruitmentAccess";
import { useFinanceAccess } from "@/features/MemberPlatform/FinanceAccess";
import { useMemberFeatureAccess } from "@/features/MemberPlatform/MemberFeatureAccess";
import { financeRoutes } from "@/features/Finance/routes";
import { canManageVehicleCatalog, vehicleCatalogPath } from "@/features/VehicleCatalog/access";

export type MemberSidebarActions = {
  onNavigate: (to: string, opener?: HTMLElement) => void;
  onSignOut: () => void;
  disabled: boolean;
};

export function AppSidebar({
  onNavigate,
  onSignOut,
  disabled,
  ...props
}: React.ComponentProps<typeof Sidebar> & MemberSidebarActions) {
  const { t: uiText } = useMemberLanguage();
  const location = useLocation();
  const { state } = useSidebar();
  const content = React.useRef<HTMLDivElement>(null);
  function revealCurrentPage() {
    content.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: "nearest" });
  }
  const unread = useMemberNotifications()?.unread ?? 0;
  const notificationLabel = unread === 1
    ? uiText("1 unread notification")
    : unread ? uiText("{count} unread notifications", { count: unread }) : uiText("Notifications");
  const recruitment = useRecruitmentAccess();
  const finance = useFinanceAccess();
  const featureAccess = useMemberFeatureAccess();
  const workspaceSession = useWorkspace();
  const workspace = workspaceSession?.data;
  const notify = useNotify();
  const [savingOrder, setSavingOrder] = React.useState(false);
  const favorites = useProfileFavorites(workspace);
  const sponsorPages = featureAccess.member?.sponsorPages;
  const businessPath = departmentPath("Business & Marketing");
  const businessDepartment = workspace?.departments?.find(department => departmentPath(department.name) === businessPath);
  const businessItems = [
    ...(sponsorPages?.pipeline ? [
      { title: "Pipeline", url: "/sponsor-pipeline", icon: IconLayoutKanban },
    ] : []),
    ...(sponsorPages?.pipeline && sponsorPages.directory ? [
      { title: "Companies", url: "/companies", icon: IconBuilding },
      { title: "Contacts", url: "/contacts", icon: IconAddressBook },
    ] : []),
    ...(sponsorPages?.agreements ? [{ title: "Partner agreements", url: "/partner-deals", icon: IconContract }] : []),
  ];
  const businessActive = businessItems.some(item => item.url === location.pathname);
  const managementPath = departmentPath("Management");
  const managementDepartment = workspace?.departments?.find(department => departmentPath(department.name) === managementPath);
  const recruitingAllowed = featureAccess.canAccess("recruitment.manage") && recruitment.access === "allowed";
  const managementItems = [
    ...(canManageVehicleCatalog(workspace) ? [{ title: "Vehicle systems", url: vehicleCatalogPath, icon: IconSitemap }] : []),
    ...(recruitingAllowed ? [{ title: "Recruiting", url: "/recruiting", icon: IconUsersGroup }] : []),
  ];
  const managementActive = managementItems.some(item => item.url === location.pathname);
  const financePath = departmentPath("Finance");
  const financeDepartment = workspace?.departments?.find(department => departmentPath(department.name) === financePath);
  const financeItems = finance.access === "allowed" ? [
    { title: "Income & Spend", url: financeRoutes.overview, icon: IconReceipt },
    { title: "Budgets", url: financeRoutes.budgets, icon: IconWallet },
  ] : [];
  const financeActive = financeItems.some(item => item.url === location.pathname) || location.pathname.startsWith(`${financeRoutes.budgets}/`);
  const spaceItems = [
    ...(workspace?.projectAccess
      ? [
          {
            title: "Season Overview",
            url: "/season-overview",
            icon: IconLayoutDashboard,
            isActive: location.pathname === "/season-overview",
          },
        ]
      : []),
    ...(workspace?.departments?.filter((department) => department.memberIds.includes(workspace.viewerId) || (businessItems.length > 0 && departmentPath(department.name) === businessPath) || (managementItems.length > 0 && departmentPath(department.name) === managementPath) || (financeItems.length > 0 && departmentPath(department.name) === financePath))
      .map((department) => {
        const url = departmentPath(department.name);
        const member = department.memberIds.includes(workspace.viewerId);
        const isBusiness = url === businessPath;
        const isManagement = url === managementPath;
        const isFinance = url === financePath;
        return {
          title: department.name,
          url,
          icon: getDepartmentIcon(department.name),
          isActive: location.pathname === url || location.pathname.startsWith(`${url}/`) || (isBusiness && businessActive) || (isManagement && managementActive) || (isFinance && financeActive),
          subMenuClassName: "border-l-0",
          items: [
            ...(member || (isFinance && workspace.canManageProjects) ? [
              { title: "Home", url, icon: IconSmartHome },
              { title: "Tasks", url: `${url}/tasks`, icon: IconCheckbox },
            ] : []),
            ...(member ? [{ title: "Projects", url: `${url}/projects`, icon: IconCube }] : []),
            ...(isBusiness ? businessItems : []),
            ...(isManagement ? managementItems : []),
            ...(isFinance ? financeItems : []),
          ],
        };
      }) ?? []),
    ...(financeItems.length > 0 && !financeDepartment ? [{ title: "Finance", url: financePath, icon: getDepartmentIcon("Finance"), isActive: financeActive, subMenuClassName: "border-l-0", items: financeItems }] : []),
    ...(managementItems.length > 0 && !managementDepartment ? [{ title: "Management", url: managementPath, icon: getDepartmentIcon("Management"), isActive: managementActive, subMenuClassName: "border-l-0", items: managementItems }] : []),
    ...(businessItems.length > 0 && !businessDepartment ? [{ title: "Business & Marketing", url: businessPath, icon: getDepartmentIcon("Business & Marketing"), isActive: businessActive, subMenuClassName: "border-l-0", items: businessItems }] : []),
  ];
  // Spaces can finish loading after the selected chat has rendered.
  React.useLayoutEffect(() => {
    if (state === "expanded") revealCurrentPage();
    else if (content.current) content.current.scrollTop = 0;
  }, [state, spaceItems.length]);
  const order = workspace?.spaceOrder ?? [];
  spaceItems.sort((a, b) => {
    const ai = order.indexOf(a.url), bi = order.indexOf(b.url);
    return (ai < 0 ? Number.MAX_SAFE_INTEGER : ai) - (bi < 0 ? Number.MAX_SAFE_INTEGER : bi);
  });
  async function reorder(urls: string[]) {
    if (!workspaceSession || savingOrder) return;
    // Keep preferences for spaces temporarily unavailable to the member.
    const next = [...urls, ...order.filter(url => !urls.includes(url))];
    setSavingOrder(true);
    try { await workspaceSession.saveSpaceOrder(next); }
    catch { notify("Could not save space order", "Try rearranging your spaces again.", { variant: "error", href: null }); }
    finally { setSavingOrder(false); }
  }
  return (
    <Sidebar
      collapsible="icon"
      className="member-sidebar"
      {...props}
      onTransitionEnd={(event) => {
        props.onTransitionEnd?.(event);
        // Section labels regain their height while the sidebar opens.
        if (event.target === event.currentTarget && event.propertyName === "width" && state === "expanded") {
          revealCurrentPage();
        }
      }}
    >
      <SidebarHeader className="shrink-0 flex-row items-center justify-between py-2 group-data-[collapsible=icon]:flex-col">
        <TeamSwitcher />
        <div className="flex shrink-0 items-center gap-0.5 group-data-[collapsible=icon]:flex-col">
          <Tooltip>
            <TooltipTrigger asChild>
              <SidebarMenuButton
                aria-label={uiText("Notifications")}
                aria-description={unread ? notificationLabel : undefined}
                isActive={location.pathname === "/notifications"}
                className="relative size-8 shrink-0 justify-center p-0 text-sidebar-foreground/75"
                disabled={disabled}
                onClick={event => onNavigate("/notifications", event.currentTarget)}
              >
                <IconBell aria-hidden="true" className="size-5!" />
                {unread > 0 && <span aria-hidden="true" className="absolute top-1 right-1.5 size-2 rounded-full bg-destructive ring-2 ring-sidebar" />}
              </SidebarMenuButton>
            </TooltipTrigger>
            <TooltipContent side="right">{notificationLabel}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <SidebarMenuButton
                aria-label={uiText("New chat")}
                className="size-8 shrink-0 justify-center p-0 text-sidebar-foreground/75"
                disabled={disabled}
                onClick={event => onNavigate("/", event.currentTarget)}
              >
                <IconEdit aria-hidden="true" className="size-5!" />
              </SidebarMenuButton>
            </TooltipTrigger>
            <TooltipContent side="right">{uiText("New chat")}</TooltipContent>
          </Tooltip>
        </div>
      </SidebarHeader>
      <SidebarContent ref={content} className="gap-1 group-data-[collapsible=icon]:overflow-y-auto">
        <NavMain
          onIntent={preloadMemberPage}
          items={[
            {
              title: "Home",
              url: "/",
              icon: IconSmartHome,
              isActive: location.pathname === "/",
            },
            {
              title: "Mail",
              url: "/mail",
              icon: IconMail,
              isActive: location.pathname.startsWith("/mail"),
            },
            {
              title: "Tasks",
              url: "/tasks",
              icon: IconCheckbox,
              isActive: location.pathname === "/tasks" || location.pathname.startsWith("/tasks/"),
            },
          ]}
          activeUrl={location.pathname}
          onNavigate={onNavigate}
          disabled={disabled}
        />
        {favorites.length > 0 && <NavMain
          title="Favorites"
          collapsible
          items={favorites.map(member => ({ title: member.name, url: `/members/${member.id}`, icon: IconUserSquare, isActive: location.pathname.startsWith(`/members/${member.id}`) }))}
          activeUrl={location.pathname}
          onNavigate={onNavigate}
          disabled={disabled}
        />}
        <NavMain
          onIntent={preloadMemberPage}
          title="Workspace"
          collapsible
          items={[
            {
              title: "Members",
              url: "/members",
              icon: IconUsers,
              isActive: location.pathname === "/members",
            },
            {
              title: "Projects",
              url: "/projects",
              icon: IconCube,
              isActive: location.pathname.startsWith("/projects"),
            },
            {
              title: "Departments",
              url: "/departments",
              icon: IconUserSquare,
              isActive: location.pathname === "/departments",
            },
          ]}
          activeUrl={location.pathname}
          onNavigate={onNavigate}
          disabled={disabled}
        />
        <NavMain
          onIntent={preloadMemberPage}
          title="Your spaces"
          collapsible
          onReorder={reorder}
          items={spaceItems}
          activeUrl={location.pathname.startsWith(`${financeRoutes.budgets}/`) ? financeRoutes.budgets : location.pathname}
          onNavigate={onNavigate}
          disabled={disabled}
        />
        <ChatSidebar disabled={disabled} onNavigate={onNavigate} />
      </SidebarContent>
      <SidebarFooter className="no-scrollbar max-h-[50svh] shrink-0 gap-1.5 overflow-y-auto py-1">
        <ProviderUsage disabled={disabled} onNavigate={onNavigate} />
        <SidebarMenu className="text-sidebar-foreground/85 [&_svg]:text-sidebar-foreground/70">
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={uiText("User Guide")}
              isActive={location.pathname === "/user-guide"}
              aria-current={location.pathname === "/user-guide" ? "page" : undefined}
              disabled={disabled}
              onClick={event => onNavigate("/user-guide", event.currentTarget)}
            >
              <IconFileText aria-hidden="true" />
              <span>{uiText("User Guide")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip={uiText("Support")}>
              <a href="mailto:post@helixnmbu.no?subject=Helix%20member%20platform%20support">
                <IconHelpCircle aria-hidden="true" />
                <span>{uiText("Support")}</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={uiText("Settings")}
              isActive={location.pathname === "/settings"}
              disabled={disabled}
              onClick={event => onNavigate("/settings", event.currentTarget)}
            >
              <IconSettings aria-hidden="true" />
              <span>{uiText("Settings")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarSeparator className="mx-0" />
        <NavUser
          onNavigate={onNavigate}
          onSignOut={onSignOut}
          disabled={disabled}
        />
      </SidebarFooter>
      <SidebarRail aria-label={uiText("Toggle Sidebar")} title={uiText("Toggle Sidebar")} />
    </Sidebar>
  );
}
