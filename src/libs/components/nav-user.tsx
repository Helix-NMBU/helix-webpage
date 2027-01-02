import { ProviderUsage } from "@/features/MemberPlatform/ProviderUsage";
import { isPlatformAdministrator, useMemberFeatureAccess } from "@/features/MemberPlatform/MemberFeatureAccess";
import { useMemberLanguage } from "@/features/MemberPlatform/MemberLanguage";
import { useId, useRef, useState } from "react";
import { IconChevronDown, IconDots, IconLogout, IconSettings, IconAdjustmentsHorizontal, IconBrightness, IconUser } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Label } from "@libs/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@libs/components/ui/popover";
import { Separator } from "@libs/components/ui/separator";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@libs/components/ui/sidebar";
import {
  useMemberTheme,
  type MemberTheme,
} from "@/features/MemberPlatform/MemberTheme";
import { useMemberAccount } from "@/features/MemberPlatform/MemberAccountContext";
import { AccountAvatar } from "@/features/MemberPlatform/AccountAvatar";

export function NavUser({
  position,
  onNavigate,
  onSignOut,
  disabled,
}: {
  position: string | null | undefined;
  onNavigate: (to: string, opener?: HTMLElement) => void;
  onSignOut: () => void;
  disabled: boolean;
}) {
  const { t: uiText } = useMemberLanguage();
  const { isMobile } = useSidebar();
  const { theme, setTheme } = useMemberTheme();
  const account = useMemberAccount();
  const { member } = useMemberFeatureAccess();
  const trigger = useRef<HTMLButtonElement>(null);
  const name = account?.name || account?.email || uiText("Helix member");
  const assignedPosition = position?.trim() ? position : undefined;
  const profile = useId();
  const [open, setOpen] = useState(false);
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <SidebarMenuButton
              data-tour-target="account"
              ref={trigger}
              size="lg"
              id={profile}
              aria-description={assignedPosition}
              aria-labelledby={`${profile} ${profile}-details`}
              aria-label={uiText("Profile menu")}
              className="h-10 py-1 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <AccountAvatar name={name} />
              <div className="grid min-w-0 flex-1 text-left text-[13px] leading-tight">
                <span id={profile + "-details"} className="truncate font-medium" title={account?.email}>
                  {name}
                </span>
                {assignedPosition && (
                  <span className="truncate text-xs text-muted-foreground" title={assignedPosition}>{assignedPosition}</span>
                )}
              </div>
              <IconDots aria-hidden="true" className="ml-auto size-4 text-muted-foreground group-data-[collapsible=icon]:hidden" />
            </SidebarMenuButton>
          </PopoverTrigger>
          <PopoverContent
            aria-label={uiText("Account menu")}
            className="w-64 gap-0 p-1"
            side={isMobile ? "top" : "right"}
            align="end"
            sideOffset={4}
          >
            <Button
              size="sm"
              variant="ghost"
              className="h-8 min-h-8 w-full justify-start gap-2 px-2 py-1 font-normal"
              disabled={disabled}
              onClick={(event) => {
                setOpen(false);
                onNavigate("/profile", event.currentTarget);
              }}
            >
              <IconUser aria-hidden="true" />
              {uiText("Profile")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 min-h-8 w-full justify-start gap-2 px-2 py-1 font-normal"
              disabled={disabled}
              onClick={(event) => {
                setOpen(false);
                onNavigate("/settings", trigger.current ?? event.currentTarget);
              }}
            >
              <IconSettings aria-hidden="true" />
              {uiText("Settings")}
            </Button>
            {isPlatformAdministrator(member) && <Button
              size="sm"
              variant="ghost"
              className="h-8 min-h-8 w-full justify-start gap-2 px-2 py-1 font-normal"
              disabled={disabled}
              onClick={(event) => {
                setOpen(false);
                onNavigate("/settings/workspace", trigger.current ?? event.currentTarget);
              }}
            >
              <IconAdjustmentsHorizontal aria-hidden="true" />
              {uiText("Workspace settings")}
            </Button>}
            <div className="flex h-8 items-center justify-between gap-2 rounded-md px-2 text-sm">
              <Label id="member-appearance-label" className="flex items-center gap-2 font-normal">
                <IconBrightness aria-hidden="true" className="size-4 text-muted-foreground" />
                {uiText("Appearance")}
              </Label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="xs"
                    variant="outline"
                    aria-labelledby="member-appearance-label member-appearance-value"
                    className="shadow-none"
                  >
                    <span id="member-appearance-value">{uiText(theme.charAt(0).toUpperCase() + theme.slice(1))}</span>
                    <IconChevronDown aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={4}>
                  <DropdownMenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as MemberTheme)}>
                    <DropdownMenuRadioItem value="light">{uiText("Light")}</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="dark">{uiText("Dark")}</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <ProviderUsage disabled={disabled} onNavigate={(to, opener) => {
              setOpen(false);
              onNavigate(to, trigger.current ?? opener);
            }} />
            <Separator className="my-0.5" />
            <Button
              size="sm"
              variant="ghost"
              className="h-8 min-h-8 w-full justify-start gap-2 px-2 py-1 font-normal"
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              <IconLogout aria-hidden="true" />
              {uiText("Sign out")}
            </Button>
          </PopoverContent>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
