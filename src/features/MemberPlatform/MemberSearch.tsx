import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconAddressBook, IconBuilding, IconCheckbox, IconCube, IconFile, IconSearch, IconUser, IconUserSquare, type TablerIcon,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@libs/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@libs/components/ui/dialog";
import { recordUrl } from "../PartnerDeals/directory-model";
import type { PipelineData } from "../PartnerDeals/types";
import { projectRepository } from "../ProjectManagement/repository";
import type { ProjectWorkspace } from "../ProjectManagement/types";
import { departmentPath, type WorkspaceDirectory } from "../Workspace/types";
import { useWorkAccessKey, useWorkspace } from "../Workspace/WorkspaceContext";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { MEMBER_ACCESS_CHANGED } from "./member-access-api";
import { createMemberDataCache } from "./member-data-cache";
import { allowToastAction } from "./allowToastAction";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";
import { searchItems, type SearchGroup, type SearchItem } from "./member-search";

export type SearchPage = { title: string; url: string; icon?: TablerIcon; section?: string; keywords?: string[] };
type Records = { tasks?: ProjectWorkspace["tasks"]; directory?: Pick<PipelineData, "organizations" | "contacts"> };

const emptyRecords: Records = {};

class PartialSearchError extends Error {
  constructor(readonly records: Records) { super("Some results could not be loaded"); }
}

const icons: Record<SearchGroup, TablerIcon> = {
  Pages: IconFile, Projects: IconCube, Tasks: IconCheckbox, Members: IconUser,
  Departments: IconUserSquare, Companies: IconBuilding, Contacts: IconAddressBook,
};

function workspaceItems(directory: WorkspaceDirectory): SearchItem[] {
  const teams = new Map(directory.departments.map(team => [team.id, team.name]));
  return [
    ...directory.projects.map(project => ({
      id: project.id, group: "Projects" as const, title: project.name, url: `/projects/${project.id}`,
      detail: project.departments.flatMap(id => teams.get(id) ?? []).join(", ") || undefined,
    })),
    ...directory.members.map(member => ({
      id: member.id, group: "Members" as const, title: member.name, url: `/members/${member.id}`,
      detail: member.helixRole ?? undefined,
      keywords: directory.departments.filter(team => team.memberIds.includes(member.id)).map(team => team.name),
    })),
    ...directory.departments.map(team => ({
      id: team.id, group: "Departments" as const, title: team.name, url: departmentPath(team.name),
    })),
  ];
}

function recordItems({ tasks, directory }: Records, projects: WorkspaceDirectory["projects"]): SearchItem[] {
  const names = new Map(projects.map(project => [project.id, project.name]));
  const companies = new Map(directory?.organizations.map(company => [company.id, company.name]));
  return [
    // Milestones are opened from their project.
    ...(tasks ?? []).filter(task => task.kind === "task").map(task => ({
      id: task.id, group: "Tasks" as const, title: task.title, url: `/tasks/${task.id}`,
      detail: names.get(task.projectId ?? ""), closed: task.status === "done",
    })),
    ...(directory?.organizations ?? []).map(company => ({
      id: company.id, group: "Companies" as const, title: company.name, url: recordUrl("company", company.id),
      detail: company.domain || undefined,
    })),
    ...(directory?.contacts ?? []).map(contact => ({
      id: contact.id, group: "Contacts" as const, title: contact.name || contact.email, url: recordUrl("contact", contact.id),
      detail: companies.get(contact.organizationId), keywords: [contact.email],
    })),
  ];
}

const apple = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? "");

export function MemberSearch({ pages, companies, disabled, onNavigate }: {
  pages: SearchPage[];
  companies: boolean;
  disabled: boolean;
  onNavigate: (to: string, opener?: HTMLElement) => void;
}) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const workspace = useWorkspace()?.data;
  const { authUserId } = useMemberFeatureAccess();
  const workAccess = useWorkAccessKey("/tasks", workspace);
  const tasks = !!workspace?.projectAccess;
  const scope = JSON.stringify([authUserId, workspace?.viewerId, workspace?.season, workAccess, tasks, companies]);
  const cache = useRef(createMemberDataCache<Records>());
  const recordGeneration = useRef(0);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<{ scope: string; records: Records }>({ scope, records: {} });
  const records = result.scope === scope ? result.records : emptyRecords;
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // Changing the language must not repeat the request.
  const text = useRef(t);
  text.current = t;

  function change(next: boolean) {
    if (next) {
      if (disabled) return;
      opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
      setQuery("");
      setResult({ scope, records: cache.current.peek(scope) ?? {} });
    }
    setSearching(false);
    setLoading(false);
    setOpen(next);
  }
  const toggle = useRef(() => {});
  toggle.current = () => change(!open);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.shiftKey || event.altKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      // Another modal hides the sidebar. Do not open search on top of it.
      const own = trigger.current?.getAttribute("aria-expanded") === "true";
      if (own || !trigger.current?.closest('[aria-hidden="true"], [inert]')) toggle.current();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    const sessionCache = cache.current;
    const invalidate = () => {
      recordGeneration.current++;
      sessionCache.invalidate();
      setResult({ scope, records: {} });
      setAttempt(count => count + 1);
    };
    window.addEventListener(MEMBER_ACCESS_CHANGED, invalidate);
    window.addEventListener("helix-workspace-updated", invalidate);
    window.addEventListener("helix-partner-records-updated", invalidate);
    return () => {
      sessionCache.invalidate();
      window.removeEventListener(MEMBER_ACCESS_CHANGED, invalidate);
      window.removeEventListener("helix-workspace-updated", invalidate);
      window.removeEventListener("helix-partner-records-updated", invalidate);
    };
  }, [scope]);

  useEffect(() => {
    if (!searching || (!tasks && !companies)) return;
    let active = true;
    const generation = recordGeneration.current;
    setLoading(!cache.current.peek(scope));
    void cache.current.read(scope, async () => {
      const [work, directory] = await Promise.allSettled([
        tasks ? projectRepository().then(repository => repository.load()) : null,
        companies ? import("../PartnerDeals/repository").then(module => module.pipelineRepository().load()) : null,
      ]);
      const found = work.status === "fulfilled" ? work.value?.tasks : undefined;
      const people = directory.status === "fulfilled" ? directory.value ?? undefined : undefined;
      const records = { tasks: Array.isArray(found) ? found : undefined, directory: Array.isArray(people?.organizations) ? people : undefined };
      if ((tasks && !Array.isArray(found)) || (companies && !Array.isArray(people?.organizations))) throw new PartialSearchError(records);
      return records;
    }).then(records => {
      if (active && generation === recordGeneration.current) setResult({ scope, records });
    }).catch((error: unknown) => {
      if (!active || generation !== recordGeneration.current) return;
      setResult({ scope, records: error instanceof PartialSearchError ? error.records : {} });
      notify(text.current("Some results could not be loaded"), text.current("Try again."), {
        id: "member-search", variant: "error", href: null,
        action: { label: text.current("Try again"), onClick: () => { cache.current.invalidate(); setAttempt(count => count + 1); } },
      });
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [searching, tasks, companies, scope, attempt, notify]);

  const groups = useMemo(() => !open ? [] : searchItems([
    ...pages.map(page => ({
      id: page.url, group: "Pages" as const, title: t(page.title), url: page.url,
      detail: page.section && t(page.section), keywords: page.keywords?.flatMap(word => [word, t(word)]),
    })),
    ...(workspace ? [...workspaceItems(workspace), ...recordItems(records, workspace.projects)] : []),
  ], query), [open, pages, workspace, records, query, t]);

  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Meta+K Control+K"
        className="w-36 min-w-0 shrink justify-start gap-2 rounded-lg border-sidebar-border bg-background px-2.5 font-normal text-muted-foreground hover:bg-sidebar-accent hover:text-foreground dark:hover:bg-sidebar-accent"
        onClick={() => change(true)}
      >
        <IconSearch aria-hidden="true" />
        <span className="truncate">{t("Search")}</span>
        <kbd aria-hidden="true" className="ml-auto font-sans text-xs text-muted-foreground">{apple ? "⌘K" : "Ctrl K"}</kbd>
      </Button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent
          showCloseButton={false}
          className="top-[12vh] translate-y-0 gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-3xl"
          onInteractOutside={allowToastAction}
          onCloseAutoFocus={event => {
            event.preventDefault();
            (opener.current?.isConnected ? opener.current : trigger.current)?.focus();
          }}
        >
          <DialogTitle className="sr-only">{t("Search")}</DialogTitle>
          <DialogDescription className="sr-only">{t("Search pages, projects, tasks and people")}</DialogDescription>
          <Command shouldFilter={false} vimBindings={false} label={t("Search")}>
            <CommandInput
              value={query}
              onValueChange={value => { setQuery(value); if (value.trim()) setSearching(true); }}
              className="h-14 text-base"
              aria-label={t("Search")}
              placeholder={t("Search pages, projects, tasks and people")}
            />
            <CommandList aria-busy={loading} className="max-h-[min(28rem,60vh)] scroll-py-2 p-1 overscroll-contain">
              <CommandEmpty>{t(loading ? "Searching…" : "No results found.")}</CommandEmpty>
              {groups.map(({ group, items }) => (
                <CommandGroup key={group} heading={t(group)}>
                  {items.map(item => {
                    const Icon = (group === "Pages" && pages.find(page => page.url === item.url)?.icon) || icons[group];
                    return (
                      <CommandItem key={item.id} value={`${group}:${item.id}`} className="min-h-10 rounded-xl px-3" onSelect={() => {
                        change(false);
                        onNavigate(item.url, trigger.current ?? undefined);
                      }}>
                        <Icon aria-hidden="true" className="text-muted-foreground" />
                        <span className="min-w-0 truncate">{item.title}</span>
                        {item.detail && <span className="ml-auto max-w-[45%] shrink-0 truncate pl-3 text-xs text-muted-foreground">{item.detail}</span>}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
