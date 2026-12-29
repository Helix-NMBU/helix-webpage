import { useSidebarExpansion } from "./sidebar-expansion";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useMatch, useNavigate } from "react-router-dom";
import { IconChevronRight, IconDots, IconMessageCircle } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { Input } from "@libs/components/ui/input";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@libs/components/ui/sidebar";
import { chatRepository } from "./chat-repository";
import { chatPageSize, type Chat, type ChatMessage, type ChatSummary } from "./member-chat";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";

function useChatHistory() {
  const [repo] = useState(chatRepository);
  const notify = useNotify();
  const navigate = useNavigate();
  const location = useLocation();
  const chatId = useMatch("/chats/:chatId")?.params.chatId;
  const [history, setHistory] = useState<ChatSummary[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [current, setCurrent] = useState<Chat | null>(null);
  const [busy, setBusy] = useState(false);
  const { authUserId } = useMemberFeatureAccess();
  const { open: expanded, toggle: setExpanded, reveal } = useSidebarExpansion(authUserId, "chats", chatId ?? null, false);
  const page = useRef<typeof location | null>(location);
  const revision = useRef(0);

  const load = useCallback(
    async (offset: number) => {
      const request = ++revision.current;
      setLoading(true);
      try {
        const rows = await repo.list(offset);
        if (request !== revision.current) return;
        if (!Array.isArray(rows)) throw new Error("Invalid chat history");
        setHistory((previous) =>
          offset ? [...previous, ...rows.filter((row) => !previous.some((item) => item.id === row.id))] : rows,
        );
        setMore(rows.length === chatPageSize);
      } catch {
        if (request === revision.current)
          notify("Could not load chats", "Try again.", {
            variant: "error",
            href: null,
            action: { label: "Try again", onClick: () => setRetry((n) => n + 1) },
          });
      } finally {
        if (request === revision.current) setLoading(false);
      }
    },
    [repo, notify],
  );

  useEffect(() => {
    void load(0);
    return () => {
      revision.current++;
    };
  }, [load, retry]);

  useEffect(() => {
    if (!chatId) {
      setCurrent(null);
      return;
    }
    if (current?.id === chatId) return;
    let active = true;
    void repo
      .read(chatId)
      .then((chat) => {
        if (chat?.id !== chatId || !Array.isArray(chat.turns)) throw new Error("Invalid chat");
        if (active) setCurrent(chat);
      })
      .catch(() => {
        if (!active) return;
        notify("Could not open chat", "Check your connection or choose another chat.", {
          variant: "error",
          href: null,
          action: { label: "Try again", onClick: () => navigate(`/chats/${chatId}`) },
        });
        navigate("/chats", { replace: true });
      });
    return () => {
      active = false;
    };
  }, [chatId, current?.id, repo, notify, navigate]);

  useEffect(() => {
    page.current = location;
    return () => {
      page.current = null;
    };
  }, [location]);

  async function save(message: ChatMessage) {
    if (busy) return false;
    setBusy(true);
    try {
      const chat = await repo.send(chatId, message);
      if (!page.current) return false;
      const { id, title } = chat;
      setHistory((rows) => [{ id, title }, ...rows.filter((row) => row.id !== id)]);
      if (loading) void load(0);
      if (page.current === location) {
        setCurrent(chat);
        reveal();
        if (!chatId) navigate(`/chats/${id}`);
      }
      return true;
    } catch {
      if (page.current) notify("Could not save message", "Try again.", { variant: "error", href: null });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function edit(chat: Chat, title: string | null) {
    if (busy) return false;
    setBusy(true);
    try {
      if (title === null) {
        await repo.remove(chat.id);
        setHistory((rows) => rows.filter((row) => row.id !== chat.id));
        setCurrent((previous) => (previous?.id === chat.id ? null : previous));
        if (page.current === location) navigate("/chats", { replace: true });
      } else {
        await repo.rename(chat.id, title);
        setHistory((rows) => rows.map((row) => (row.id === chat.id ? { ...row, title } : row)));
        setCurrent((previous) => (previous?.id === chat.id ? { ...previous, title } : previous));
      }
      if (loading) void load(0);
      return true;
    } catch {
      notify("Could not update chat", "Try again.", { variant: "error", href: null });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    chatId,
    chat: current?.id === chatId ? current : null,
    history,
    busy,
    save,
    edit,
    expanded,
    setExpanded,
    more,
    loading,
    loadMore: () => load(history.length),
  };
}

const ChatContext = createContext<ReturnType<typeof useChatHistory> | null>(null);
export function ChatProvider({ children }: { children: ReactNode }) {
  const value = useChatHistory();
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
export function useChats() {
  const value = useContext(ChatContext);
  if (!value) throw new Error("ChatProvider is missing");
  return value;
}

export function ChatSidebar({
  disabled,
  onNavigate,
}: {
  disabled: boolean;
  onNavigate: (url: string, opener: HTMLElement) => void;
}) {
  const { t } = useMemberLanguage();
  const { chatId, history, expanded, setExpanded, more, loading, loadMore } = useChats();
  const activeRow = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (expanded) activeRow.current?.scrollIntoView?.({ block: "nearest" });
  }, [chatId, expanded, history[0]?.id]);
  if (!history.length) return null;
  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <Collapsible open={expanded} onOpenChange={setExpanded} className="group/chats">
        <CollapsibleTrigger asChild>
          <SidebarGroupLabel asChild className="w-full">
            <button type="button" aria-label={t("Toggle {name}", { name: t("Chats") })}>
              <IconChevronRight
                aria-hidden="true"
                className="mr-1.5 size-3 transition-transform duration-200 motion-reduce:transition-none group-data-[state=open]/chats:rotate-90"
              />
              {t("Chats")}
            </button>
          </SidebarGroupLabel>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenu>
            {history.map(({ id, title }) => (
              <SidebarMenuItem key={id}>
                <SidebarMenuButton
                  ref={chatId === id ? activeRow : undefined}
                  isActive={chatId === id}
                  aria-current={chatId === id ? "page" : undefined}
                  disabled={disabled}
                  title={title}
                  onClick={(event) => onNavigate(`/chats/${id}`, event.currentTarget)}
                >
                  <IconMessageCircle aria-hidden="true" stroke={1.6} className="text-sidebar-foreground/75" />
                  <span>{title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
            {more && (
              <SidebarMenuItem>
                <SidebarMenuButton disabled={loading} onClick={loadMore}>
                  {t("Show more")}
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </CollapsibleContent>
      </Collapsible>
    </SidebarGroup>
  );
}

export function ChatActions({ chat }: { chat: Chat }) {
  const { t } = useMemberLanguage();
  const { edit, busy } = useChats();
  const [action, setAction] = useState<"rename" | "delete" | null>(null);
  const [title, setTitle] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const deleting = action === "delete";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={trigger}
            className="mr-4 ml-auto shrink-0"
            variant="ghost"
            size="icon-sm"
            aria-label={t("Chat options")}
          >
            <IconDots aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => {
              setTitle(chat.title);
              setAction("rename");
            }}
          >
            {t("Rename chat")}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setAction("delete")}>
            {t("Delete chat")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
      >
        <DialogContent
          closeLabel={t("Close")}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <form
            className="grid gap-5"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await edit(chat, deleting ? null : title.trim())) setAction(null);
            }}
          >
            <DialogHeader>
              <DialogTitle>{t(deleting ? "Delete chat?" : "Rename chat")}</DialogTitle>
              <DialogDescription className="wrap-anywhere">
                {deleting
                  ? t("This permanently deletes “{title}” and all its messages.", { title: chat.title })
                  : t("Choose a title for this conversation.")}
              </DialogDescription>
            </DialogHeader>
            {!deleting && (
              <Input
                aria-label={t("Chat title")}
                value={title}
                maxLength={100}
                onChange={(event) => setTitle(event.target.value)}
              />
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAction(null)}>
                {t("Cancel")}
              </Button>
              <Button
                type="submit"
                variant={deleting ? "destructive" : "default"}
                disabled={busy || (!deleting && !title.trim())}
              >
                {t(deleting ? "Delete" : "Save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
