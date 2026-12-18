import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  IconArrowUp, IconCheck, IconChevronDown, IconClipboardCheck, IconDots, IconMailPlus,
  IconNews, IconSpeakerphone, IconTimeline,
} from "@tabler/icons-react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Tooltip, TooltipContent, TooltipTrigger } from "@libs/components/ui/tooltip";
import { AvatarGroup } from "@libs/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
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
import { connectionApps, useGmailConnection } from "./app-connections";
import { AppConnectionsSettings } from "./AppConnectionsSettings";
import { useNotify } from "./MemberNotifications";
import { Label } from "@libs/components/ui/label";
import { platformText, useMemberLanguage, type PlatformLanguage } from "./MemberLanguage";

function ConnectionLink({ target, label, children }: {
  target: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="ghost" size="icon-sm" className="relative rounded-full bg-card shadow-xs ring-2 ring-muted hover:z-10 hover:bg-card focus-visible:z-10 focus-visible:ring-ring">
          <Link to={`/settings#${target}`} aria-label={label}>
            {children}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

const chatGPT = { id: "chatgpt", name: "ChatGPT", icon: "/openai-logo.png" } as const;

function ModelPicker() {
  const { member, status } = useMemberFeatureAccess();
  const [selection, setSelection] = useState("");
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
          aria-label={selected ? `Select model, ${selected.provider.name} ${selected.name}` : "Select model"}
        >
          {selected && <img src={selected.provider.icon} alt="" className="size-4 shrink-0 rounded-full bg-white" />}
          <span className="truncate">{selected?.name ?? "Select model"}</span>
          <IconChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-60">
        {models.length ? (
          <DropdownMenuRadioGroup value={selected?.key ?? ""} onValueChange={setSelection}>
            {models.map(model => (
              <DropdownMenuRadioItem key={model.key} value={model.key}>
                <img src={model.provider.icon} alt={model.provider.name} className="size-5 shrink-0 rounded-full bg-white" />
                <span className="truncate">{model.name}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          <DropdownMenuLabel>{status === "loading" ? "Loading models…" : "No models available"}</DropdownMenuLabel>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings#model-providers">Manage model providers</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HomeConnections() {
  const email = useMemberAccount()?.email ?? "";
  const { gmailStatus } = useGmailConnection(email);
  const visibleApps = mostUsedConnections(email, connectionApps.map(app => ({
    ...app,
    connected: app.id === "gmail" && gmailStatus === "connected",
  })));

  return (
    <div className="flex items-center justify-between gap-2 py-1 pr-3 pl-2">
      <ModelPicker />
      <AvatarGroup role="group" aria-label="App connections" className="isolate -space-x-1.5 text-muted-foreground">
        {visibleApps.map(({ id, name }) => (
          <ConnectionLink key={id} target={id === "gmail" ? "app-connections" : id} label={name}>
            {id === "gmail"
              ? <GmailLogo className="size-4" />
              : <img src={`/integrations/${id}.svg`} alt="" className="size-4 object-contain" />}
          </ConnectionLink>
        ))}
        <ConnectionLink target="app-connections" label="View all app connections">
          <IconDots aria-hidden="true" className="size-4" />
        </ConnectionLink>
      </AvatarGroup>
    </div>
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
  const name = useMemberAccount()?.name.trim();
  const firstName = name && !name.includes("@") ? name.split(/\s+/)[0] : null;
  const featureAccess = useMemberFeatureAccess();
  const accessibleTeams = previewTeams.filter((team) => featureAccess.canAccess(`team.${team.id}`));
  const [text, setText] = useState("");
  const [scope, setScope] = useState("all");
  const [turn, setTurn] = useState<{ question: string; scope: string } | null>(
    null,
  );
  const form = useRef<HTMLFormElement>(null);

  function send(message: string) {
    if (!message.trim()) return;
    setTurn({ question: message, scope });
    setText("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    send(text.trim());
  }

  return (
    <section
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-2 py-8 sm:px-6"
      aria-labelledby="workspace-home-title"
    >
      <div className="space-y-2 text-center">
        <h1
          id="workspace-home-title"
          className="text-3xl font-semibold tracking-tight text-balance wrap-anywhere"
        >
          {firstName
            ? `What are we working on, ${firstName}?`
            : "What are we working on?"}
        </h1>
        <p className="text-sm text-balance text-muted-foreground">
          Ask about your projects, deadlines, or team updates.
        </p>
      </div>

      {turn && (
        <div className="space-y-4" aria-live="polite">
          <p className="ml-auto w-fit max-w-full whitespace-pre-wrap break-words rounded-xl bg-muted px-4 py-3 text-sm">
            {turn.question}
          </p>
          <Card className="gap-4 shadow-none">
            <CardHeader>
              <CardTitle className="text-sm">
                Helix assistant
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm leading-6">
              <div className="typeset typeset-chat">
                <p>
                  {turn.scope === "business-marketing"
                    ? "The partner spotlight is planned for the newsletter. The workshop stories campaign is ready for review."
                    : turn.scope === "mechanical-production"
                      ? "The frame assembly is in workshop preparation. The mounting bracket is ready for design review."
                      : "The workshop stories campaign is ready for review, and the production team is preparing the frame assembly."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {accessibleTeams
                  .filter(
                    (team) => turn.scope === "all" || turn.scope === team.id,
                  )
                  .map((team) => (
                    <Button key={team.id} asChild variant="outline" size="sm">
                      <Link to={`/teams/${team.id}/${team.sections[0].id}`}>
                        {team.title}
                      </Link>
                    </Button>
                  ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="space-y-3">
        <form ref={form} onSubmit={submit} className="rounded-4xl bg-muted p-1">
          <InputGroup className="rounded-3xl border-border/80 bg-card shadow-sm dark:bg-card">
            <InputGroupTextarea
              aria-label="Ask Helix"
              placeholder="Ask anything about your Helix workspace..."
              value={text}
              maxLength={2000}
              onChange={(event) => setText(event.target.value)}
              className="max-h-56 min-h-20 px-5 py-4"
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  form.current?.requestSubmit();
                }
              }}
            />
            <InputGroupAddon align="block-end" className="px-4 pb-3">
              <Select value={scope} onValueChange={setScope}>
                <SelectTrigger
                  aria-label="Workspace context"
                  size="sm"
                  className="max-w-[calc(100%_-_48px)] rounded-full border-border px-3 text-xs text-foreground shadow-none hover:bg-muted"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All teams</SelectItem>
                  {accessibleTeams.map((team) => (
                    <SelectItem key={team.id} value={team.id}>
                      {team.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <InputGroupButton
                type="submit"
                size="icon-sm"
                variant="default"
                className="ml-auto rounded-full disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                disabled={!text.trim()}
                aria-label="Send message"
              >
                <IconArrowUp />
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <HomeConnections />
        </form>
        <div
          className="flex flex-wrap justify-center gap-2 pt-1"
          role="group"
          aria-label="Helix suggestions"
        >
          {suggestions.map(({ icon: Icon, label, prompt }) => (
            <Button
              key={prompt}
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-full bg-card px-2.5 text-xs font-normal shadow-none"
              onClick={() => send(prompt)}
            >
              <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
              {label}
            </Button>
          ))}
        </div>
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
  const notify = useNotify();
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle className="text-base">{t("CV interface language")}</CardTitle>
      </CardHeader>
      <CardContent>
        <Label className="sr-only" htmlFor="cv-interface-language">{t("CV interface language")}</Label>
        <Select value={language} onValueChange={(next: PlatformLanguage) => {
          setLanguage(next);
          notify(platformText(next, "Language updated"), platformText(next, "Your language preference is saved in this browser."), { id: "platform-language", href: null });
        }}>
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
            {!chatGPTConnected && <Button size="sm" variant="outline" onClick={() => notify("Connection unavailable", "ChatGPT connections are currently unavailable. Please try again later.", { id: "chatgpt-connection", variant: "info", href: "/settings#chatgpt" })}>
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
