"use client";

import { useEffect, useRef } from "react";
import { IconChevronRight, type TablerIcon } from "@tabler/icons-react";
import { destinationLink } from "@/features/MemberPlatform/destination-link";
import { useMemberLanguage } from "@/features/MemberPlatform/MemberLanguage";
import { useSidebarExpansion, type SidebarSection } from "@/features/MemberPlatform/sidebar-expansion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import {
  SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem,
} from "@libs/components/ui/sidebar";

export type Destination = { title: string; url: string; icon?: TablerIcon };
type Module = { id: Exclude<SidebarSection, "chats">; title: string; icon: TablerIcon; items: NavItem[] };
export type NavItem = Destination | Module;

type Navigation = {
  owner: string | null;
  activeUrl: string;
  pathname: string;
  onIntent: (to: string) => void;
  onNavigate: (to: string, opener?: HTMLElement) => void;
  disabled: boolean;
};

function NavDestination({ item, nested, activeUrl, onIntent, onNavigate, disabled }: Navigation & {
  item: Destination;
  nested?: boolean;
}) {
  const { t } = useMemberLanguage();
  const hoverTimer = useRef<number | undefined>(undefined);
  const cancelHover = () => window.clearTimeout(hoverTimer.current);
  useEffect(() => cancelHover, [disabled]);
  const prepare = () => { cancelHover(); if (!disabled) onIntent(item.url); };
  const active = item.url === activeUrl;
  const props = {
    isActive: active,
    "aria-current": active ? "page" as const : undefined,
    "aria-label": t(item.title),
    onFocus: prepare,
    onPointerEnter: (event: React.PointerEvent) => {
      if (disabled || event.buttons || event.pointerType === "touch") return;
      cancelHover();
      hoverTimer.current = window.setTimeout(prepare, 60);
    },
    onPointerLeave: cancelHover,
  };
  const label = <>{item.icon && <item.icon aria-hidden="true" />}<span>{t(item.title)}</span></>;
  const tourTarget = item.url === "/" ? "home" : item.url === "/calendar" ? "calendar" : undefined;
  const link = <a data-tour-target={tourTarget} {...destinationLink(item.url, disabled, onNavigate)}>{label}</a>;
  return nested
    ? <SidebarMenuSubButton {...props} asChild>{link}</SidebarMenuSubButton>
    : <SidebarMenuButton {...props} asChild>{link}</SidebarMenuButton>;
}

function containsDestination(item: NavItem, url: string): boolean {
  return "items" in item ? item.items.some(child => containsDestination(child, url)) : item.url === url;
}

function NavModule({ item, nested = false, ...nav }: Navigation & { item: Module; nested?: boolean }) {
  const { t } = useMemberLanguage();
  const active = containsDestination(item, nav.activeUrl);
  const { open, toggle } = useSidebarExpansion(nav.owner, item.id, active ? nav.pathname : null, nested);
  return (
    <Collapsible open={open} onOpenChange={toggle} className={nested ? "member-subgroup" : undefined}>
      <CollapsibleTrigger asChild>
        <SidebarMenuButton className="h-auto! min-h-7.5" disabled={nav.disabled} isActive={active && !open}>
          <item.icon aria-hidden="true" />
          <span className="leading-tight">{t(item.title)}</span>
          <IconChevronRight aria-hidden="true" className={open ? "ml-auto size-4 rotate-90 transition-transform" : "ml-auto size-4 transition-transform"} />
        </SidebarMenuButton>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub className="mr-0 border-l-0 pr-0">
          {item.items.map(child => (
            <SidebarMenuSubItem key={"items" in child ? child.id : child.url}>
              {"items" in child ? <NavModule item={child} nested {...nav} /> : <NavDestination item={child} nested {...nav} />}
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function NavMain({ section, items, ...nav }: Navigation & { section?: string; items: NavItem[] }) {
  const { t } = useMemberLanguage();
  const visible = items.filter(item => !("items" in item) || item.items.length);
  if (!visible.length) return null;
  return (
    <SidebarGroup>
      {section && <SidebarGroupLabel asChild><h2>{t(section)}</h2></SidebarGroupLabel>}
      <SidebarMenu>
        {visible.map(item => (
          <SidebarMenuItem key={"items" in item ? item.id : item.url}>
            {"items" in item ? <NavModule item={item} {...nav} /> : <NavDestination item={item} {...nav} />}
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}
