import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  IconArrowUp, IconCheck, IconChevronDown, IconClipboardCheck, IconMailPlus,
  IconNews, IconSpeakerphone, IconTimeline,
} from "@tabler/icons-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Tooltip, TooltipContent, TooltipTrigger } from "@libs/components/ui/tooltip";
import { AvatarGroup } from "@libs/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { Badge } from "@libs/components/ui/badge";
import { Button } from "@libs/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@libs/components/ui/card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@libs/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@libs/components/ui/select";
import { Separator } from "@libs/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@libs/components/ui/table";
import { previewPage, previewTeams } from "./workspace-preview-data";
import { useMemberAccount } from "./MemberAccountContext";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { mostUsedConnections } from "./app-usage";
import { GmailLogo } from "./GmailLogo";
import { EmailSignatureSettings } from "./EmailSignatureSettings";
import { connectionApps, useCalendarConnection, useGmailConnection } from "./app-connections";
import { setCachedGmailConnection } from "./gmail-session-cache";
import { AppConnectionsSettings } from "./AppConnectionsSettings";
import { useNotify } from "./MemberNotifications";
import { Label } from "@libs/components/ui/label";
import { ChatThread } from "./ChatThread";
import { useChats } from "./MemberChats";
import { Skeleton } from "@libs/components/ui/skeleton";
import type { Chat } from "./member-chat";
import { useMemberLanguage } from "./MemberLanguage";

function ConnectionLink({ label, children }: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="ghost" size="icon-sm" className="relative w-auto min-w-8 rounded-full px-1 hover:z-10 hover:bg-transparent focus-visible:z-10 focus-visible:ring-ring dark:hover:bg-transparent">
          <Link to="/settings#app-connections" aria-label={label}>
            {children}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

const chatGPT = { id: "chatgpt", name: "ChatGPT", icon: "/openai-logo.png" } as const;

type ModelSelection = { selection: string; setSelection: (value: string) => void };

function ModelPicker({ selection, setSelection }: ModelSelection) {
  const { t } = useMemberLanguage();
  const { member, status } = useMemberFeatureAccess();
  const models = [chatGPT].flatMap(provider => {
    const access = member?.modelProviders?.[provider.id];
    if (status !== "ready" || access?.connected !== true || !Array.isArray(access.availableModels)) return [];
    return access.availableModels.flatMap(model => {
      if (typeof model?.id !== "string" || typeof model.name !== "string") return [];
      const id = model.id.trim();
      const name = model.name.trim();
      if (!id || !name || id.toLowerCase() === "auto" || name.toLowerCase() === "auto") return [];
      return [{ key: `${provider.id}:${id}`, name, provider }];
    });
  });
  const selected = models.find(model => model.key === selection);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-w-0 shrink gap-1.5 rounded-full px-2 text-xs hover:bg-card"
          aria-label={selected ? t("Select model, {model}", { model: `${selected.provider.name} ${selected.name}` }) : t("Select model")}
        >
          {selected && <img src={selected.provider.icon} alt="" className="size-4 shrink-0 rounded-full bg-white" />}
          <span className="truncate">{selected?.name ?? t("Select model")}</span>
          <IconChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className={models.length ? "w-60" : "w-max"}>
        {models.length > 0 && (
          <>
            <DropdownMenuRadioGroup value={selected?.key ?? ""} onValueChange={setSelection}>
              {models.map(model => (
                <DropdownMenuRadioItem key={model.key} value={model.key}>
                  <img src={model.provider.icon} alt={model.provider.name} className="size-5 shrink-0 rounded-full bg-white" />
                  <span className="truncate">{model.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem asChild>
          <Link to="/settings#model-providers">{t("+ Add provider")}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ConnectionBadge({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-6 items-center justify-center rounded-full bg-card shadow-xs ring-1 ring-muted">
      {children}
    </span>
  );
}

function ConnectedApps() {
  const email = useMemberAccount()?.email ?? "";
  const { member, status } = useMemberFeatureAccess();
  const flags = member?.email === email ? member.appConnections : undefined;
  useEffect(() => {
    if (email && typeof flags?.gmail === "boolean") setCachedGmailConnection(email, flags.gmail);
  }, [email, flags]);
  // Local fixtures and older API responses use the integration-specific status reads.
  if (status === "ready" && member && !member.appConnections) return <LiveConnectionBadges email={email} />;
  return <ConnectionBadges email={email} gmail={flags?.gmail === true} calendar={flags?.calendar === true} />;
}

function LiveConnectionBadges({ email }: { email: string }) {
  const { gmailStatus } = useGmailConnection(email);
  const { calendar } = useCalendarConnection();
  return <ConnectionBadges email={email} gmail={gmailStatus === "connected"} calendar={calendar} />;
}

function ConnectionBadges({ email, gmail, calendar }: { email: string; gmail: boolean; calendar: boolean }) {
  const { t } = useMemberLanguage();
  const visibleApps = mostUsedConnections(email, connectionApps.map(app => ({
    ...app,
    connected: app.id === "google-calendar" ? calendar : app.id === "gmail" && gmail,
  })));

  return (
    <AvatarGroup role="group" aria-label={t("App connections")} className="text-muted-foreground">
      <ConnectionLink label={t("View all app connections")}>
        {visibleApps.length ? (
          <span className="flex -space-x-1.5">
            {visibleApps.map(({ id, name }) => (
              <ConnectionBadge key={id}>
                {id === "gmail" ? (
                  <GmailLogo className="size-3.5" />
                ) : (
                  <img src={`/integrations/${id}.svg`} alt={name} className="size-3.5 object-contain" />
                )}
              </ConnectionBadge>
            ))}
          </span>
        ) : (
          <span className="px-1 text-xs">{t("Connect apps")}</span>
        )}
      </ConnectionLink>
    </AvatarGroup>
  );
}

const suggestions = [
  { icon: IconNews, label: "Team updates", prompt: "Summarize Helix team updates" },
  { icon: IconMailPlus, label: "Draft a sponsor update", prompt: "Draft a Helix sponsor update" },
  { icon: IconClipboardCheck, label: "Approvals", prompt: "What needs approval in Helix?" },
  { icon: IconTimeline, label: "Production plan", prompt: "Show the Helix production plan" },
  { icon: IconSpeakerphone, label: "Plan a campaign", prompt: "Help plan Helix's next campaign" },
];

export function WorkspaceHomePreview() {
  const { chat, chatId } = useChats();
  const location = useLocation();
  if (chatId && !chat) return <Skeleton className="mx-auto mt-6 h-20 w-full max-w-2xl" />;
  return <ChatWorkspace key={chatId ?? location.key} chat={chat} />;
}

function ChatWorkspace({ chat }: { chat: Chat | null }) {
  const { t: uiText } = useMemberLanguage();
  const name = useMemberAccount()?.name.trim();
  const firstName = name && !name.includes("@") ? name.split(/\s+/)[0] : null;
  const [text, setText] = useState("");
  const { save, busy } = useChats();
  const last = chat?.turns[chat.turns.length - 1];
  const [selection, setSelection] = useState(last?.model ?? "");
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (chat?.id) input.current?.focus({ preventScroll: true });
  }, [chat?.id]);

  async function send(message: string) {
    const question = message.trim();
    if (!question || busy) return;
    if (await save({ question, scope: "all", model: selection })) {
      setText("");
      input.current?.focus({ preventScroll: true });
    }
  }

  const modelPicker = <ModelPicker selection={selection} setSelection={setSelection} />;

  return (
    <section
      className={chat ? "flex min-h-0 flex-1 flex-col gap-3" : "mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-2 py-8 sm:px-6"}
      aria-labelledby={chat ? undefined : "workspace-home-title"}
      aria-label={chat?.title}
    >
      {chat ? <ChatThread chat={chat} /> : (
        <div className="space-y-2 text-center">
          <h1 id="workspace-home-title" className="text-3xl font-semibold tracking-tight text-balance wrap-anywhere">
            {firstName ? uiText("What are we working on, {name}?", { name: firstName }) : uiText("What are we working on?")}
          </h1>
          <p className="text-sm text-balance text-muted-foreground">
            {uiText("Ask about your projects, deadlines, or team updates.")}
          </p>
        </div>
      )}

      <div className={chat ? "mx-auto w-full max-w-3xl shrink-0 px-6 pb-1" : "space-y-3"}>
        <form onSubmit={event => { event.preventDefault(); void send(text); }}>
          <InputGroup className={chat
            ? "rounded-2xl border-border/80 bg-card shadow-sm has-[[data-slot=input-group-control]:focus-visible]:border-sidebar-primary/40 has-[[data-slot=input-group-control]:focus-visible]:ring-0 dark:bg-card"
            : "rounded-3xl border-border/80 bg-card shadow-sm outline-2 outline-solid outline-muted has-[[data-slot=input-group-control]:focus-visible]:ring-0 dark:bg-card"}
          >
            <InputGroupTextarea
              ref={input}
              readOnly={busy}
              aria-label={uiText("Ask Helix")}
              placeholder={uiText(chat ? "Reply…" : "Ask anything about your Helix workspace...")}
              value={text}
              maxLength={2000}
              onChange={event => setText(event.target.value)}
              className={chat ? "max-h-[22svh] min-h-14 px-4 pt-3.5 pb-2" : "max-h-56 min-h-20 px-5 py-4"}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <InputGroupAddon align="block-end" className={chat ? "justify-end gap-2 px-2 pb-2" : "px-4 pb-3"}>
              {chat && modelPicker}
              <InputGroupButton
                type="submit"
                size="icon-sm"
                variant="default"
                className={chat
                  ? "rounded-full bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90"
                  : "ml-auto rounded-full disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"}
                disabled={busy || !text.trim()}
                aria-label={uiText("Send message")}
              >
                <IconArrowUp aria-hidden="true" />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {!chat && (
            <div className="mx-8 -mt-3 flex items-center justify-between gap-2 rounded-b-xl bg-muted px-3 pt-5 pb-1">
              {modelPicker}
              <ConnectedApps />
            </div>
          )}
        </form>
        {!chat && <div
          className="flex flex-wrap justify-center gap-2 pt-1"
          role="group"
          aria-label={uiText("Helix suggestions")}
        >
          {suggestions.map(({ icon: Icon, label, prompt }) => (
            <Button
              key={prompt}
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-full bg-card px-2.5 text-xs font-normal shadow-none"
              disabled={busy}
              onClick={() => void send(uiText(prompt))}
            >
              <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
              {uiText(label)}
            </Button>
          ))}
        </div>}
      </div>
    </section>
  );
}

export function TeamWorkspacePreview() {
  const { pathname } = useLocation();
  const page = previewPage(pathname);
  if (!page) return <Navigate to="/" replace />;
  const { team, section } = page;
  return (
    <section
      className="mx-auto w-full max-w-5xl space-y-8 px-2 py-8 sm:px-6"
      aria-labelledby="team-page-title"
    >
      <div className="space-y-3">
        <div className="text-sm text-muted-foreground">
          {team.title}
        </div>
        <h1
          id="team-page-title"
          className="text-3xl font-medium tracking-tight"
        >
          {section.title}
        </h1>
        <p className="text-muted-foreground">{section.description}</p>
      </div>
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">{section.title}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                {section.columns.map((column) => (
                  <TableHead key={column}>{column}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {section.rows.map((row) => (
                <TableRow key={row[0]}>
                  <TableCell className="min-w-40 font-medium">
                    {row[0]}
                  </TableCell>
                  <TableCell className="min-w-40 text-muted-foreground">
                    {row[1]}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className="whitespace-nowrap font-normal"
                    >
                      {row[2]}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </section>
  );
}

function CvLanguageSettings() {
  const { language, setLanguage, t } = useMemberLanguage();
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-base">{t("CV interface language")}</CardTitle>
      </CardHeader>
      <CardContent>
        <Label className="sr-only" htmlFor="cv-interface-language">{t("CV interface language")}</Label>
        <Select value={language} onValueChange={setLanguage}>
          <SelectTrigger id="cv-interface-language" className="w-full sm:w-64"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="en">English</SelectItem><SelectItem value="nb">Norsk bokmål</SelectItem></SelectContent>
        </Select>
      </CardContent>
    </Card>
  );
}

export function MemberSettingsPreview() {
  const notify = useNotify();
  const account = useMemberAccount();
  const featureAccess = useMemberFeatureAccess();
  const accessibleTeams = previewTeams.filter((team) => featureAccess.canAccess(`team.${team.id}`));

  const chatGPTConnected = featureAccess.status === "ready" && featureAccess.member?.modelProviders?.chatgpt?.connected === true;
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    if (!target?.closest("#app-connections, #model-providers")) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: "center" });
  }, [hash]);

  return (
    <section
      className="mx-auto w-full max-w-3xl space-y-8 px-2 py-8 sm:px-6"
      aria-labelledby="member-settings-title"
    >
      <div className="space-y-3">
        <h1
          id="member-settings-title"
          className="text-3xl font-medium tracking-tight"
        >
          Settings
        </h1>
        <p className="text-muted-foreground">
          Your connected accounts and workspace access.
        </p>
      </div>
      <CvLanguageSettings />
      <AppConnectionsSettings />
      <Card id="model-providers" tabIndex={-1} className="scroll-mt-8 shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Model providers</CardTitle>
          <CardDescription>Manage the AI accounts you use with Helix.</CardDescription>
        </CardHeader>
        <CardContent>
          <div id="chatgpt" tabIndex={-1} className="flex scroll-mt-8 flex-wrap items-center gap-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-border">
              <img src={chatGPT.icon} alt="" className="size-6 rounded-md object-contain" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-medium">{chatGPT.name}</p>
              <p className="text-sm text-muted-foreground">{chatGPTConnected ? "Connected" : "Not connected"}</p>
            </div>
            {!chatGPTConnected && <Button size="sm" variant="outline" onClick={() => notify("Connection unavailable", "ChatGPT connections are currently unavailable. Please try again later.", { id: "chatgpt-connection", variant: "error", href: "/settings#chatgpt" })}>
              Connect ChatGPT
            </Button>}
          </div>
        </CardContent>
      </Card>
      <EmailSignatureSettings />
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">
            Workspace access
          </CardTitle>
          <CardDescription>
            {account?.email || "Your Helix account"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {accessibleTeams.map((team) => (
            <div key={team.id} className="flex items-center gap-3 text-sm">
              <span className="flex-1">{team.title}</span>
              <IconCheck
                className="size-4 text-muted-foreground"
                aria-label="Access granted"
              />
            </div>
          ))}
          <Separator />
          <p className="text-sm text-muted-foreground">
            {featureAccess.member?.roles.map((item) => item.label).join(", ") || "Helix member"}
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
