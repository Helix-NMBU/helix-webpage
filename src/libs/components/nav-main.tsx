"use client";

import { useEffect, useRef } from "react";
import { IconChevronRight, type TablerIcon } from "@tabler/icons-react";
import { useMemberLanguage } from "@/features/MemberPlatform/MemberLanguage";
import { useSidebarExpansion, type SidebarSection } from "@/features/MemberPlatform/sidebar-expansion";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import {
  SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem,
} from "@libs/components/ui/sidebar";

export type Destination = { title: string; url: string; icon?: TablerIcon };
type Group = { id: SidebarSection; title: string };
type Module = Group & { icon: TablerIcon; items: Destination[] };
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
  if (nested) return (
    <SidebarMenuSubButton
      {...props}
      href={disabled ? undefined : item.url}
      aria-disabled={disabled}
      onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (!disabled) onNavigate(item.url, event.currentTarget);
      }}
    >
      {label}
    </SidebarMenuSubButton>
  );
  return (
    <SidebarMenuButton {...props} disabled={disabled} onClick={event => onNavigate(item.url, event.currentTarget)}>
      {label}
    </SidebarMenuButton>
  );
}

function NavModule({ item, ...nav }: Navigation & { item: Module }) {
  const { t } = useMemberLanguage();
  const active = item.items.some(child => child.url === nav.activeUrl);
  const { open, toggle } = useSidebarExpansion(nav.owner, item.id, active ? nav.pathname : null, false);
  return (
    <Collapsible open={open} onOpenChange={toggle} className="group/module">
      <CollapsibleTrigger asChild>
        <SidebarMenuButton className="h-auto! min-h-7.5" disabled={nav.disabled} isActive={active && !open}>
          <item.icon aria-hidden="true" />
          <span className="leading-tight">{t(item.title)}</span>
          <IconChevronRight aria-hidden="true" className="ml-auto size-4 transition-transform group-data-[state=open]/module:rotate-90" />
        </SidebarMenuButton>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub className="mr-0 border-l-0 pr-0">
          {item.items.map(child => (
            <SidebarMenuSubItem key={child.url}>
              <NavDestination item={child} nested {...nav} />
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function NavMain({ section, items, ...nav }: Navigation & { section?: Group; items: NavItem[] }) {
  const visible = items.filter(item => !("items" in item) || item.items.length);
  const active = visible.some(item => "items" in item
    ? item.items.some(child => child.url === nav.activeUrl)
    : item.url === nav.activeUrl);
  const menu = (
    <SidebarMenu>
      {visible.map(item => (
        <SidebarMenuItem key={"items" in item ? item.id : item.url}>
          {"items" in item ? <NavModule item={item} {...nav} /> : <NavDestination item={item} {...nav} />}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
  if (!visible.length) return null;
  if (!section) return <SidebarGroup>{menu}</SidebarGroup>;
  return (
    <SidebarGroup>
      <NavigationSection owner={nav.owner} section={section} disabled={nav.disabled} activePath={active ? nav.pathname : null}>
        {menu}
      </NavigationSection>
    </SidebarGroup>
  );
}

function NavigationSection({ owner, section, activePath, disabled, children }: {
  owner: string | null;
  section: Group;
  activePath: string | null;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const { t } = useMemberLanguage();
  const { open, toggle } = useSidebarExpansion(owner, section.id, activePath, true);
  const title = t(section.title);
  return (
    <Collapsible open={open} onOpenChange={toggle} className="group/section">
      <CollapsibleTrigger asChild>
        <SidebarGroupLabel asChild>
          <button type="button" disabled={disabled} aria-label={t("Toggle {name}", { name: title })} className="w-full cursor-pointer">
            <span>{title}</span>
            <IconChevronRight aria-hidden="true" className="ml-auto size-3 transition-transform group-data-[state=open]/section:rotate-90" />
          </button>
        </SidebarGroupLabel>
      </CollapsibleTrigger>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  );
}
