import { calendarRequest } from "./calendar-api";
import { useRef, useState } from "react";
import { IconChevronRight, IconSearch } from "@tabler/icons-react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@libs/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@libs/components/ui/dialog";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@libs/components/ui/input-group";
import { Switch } from "@libs/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@libs/components/ui/tabs";
import { connectionApps, connectionLabels, useCalendarConnection, useGmailConnection } from "./app-connections";
import { memberGmailRequest } from "./gmail-api";
import { clearGmailSessionCache, getCachedGmailConnection, setCachedGmailConnection } from "./gmail-session-cache";
import { GmailLogo } from "./GmailLogo";
import { useMemberAccount } from "./MemberAccountContext";
import { useMemberFeatureAccess } from "./MemberFeatureAccess";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";

export function AppConnectionsSettings() {
  const { t } = useMemberLanguage();
  const email = useMemberAccount()?.email ?? "";
  const { reload } = useMemberFeatureAccess();
  const { gmailStatus, setGmailStatus, boundUserId } = useGmailConnection(email, getCachedGmailConnection(email));
  const navigate = useNavigate();
  const notify = useNotify();
  const [search, setSearch] = useState("");
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const appSwitch = useRef<HTMLButtonElement | null>(null);
  const connectedTab = useRef<HTMLButtonElement>(null);
  const connected = gmailStatus === "connected";
  const { calendar, calendarStatus, setCalendarStatus, owner } = useCalendarConnection();
  const [disconnectCalendar, setDisconnectCalendar] = useState(false);
  const groups = [
    { id: "all", label: "All apps", apps: connectionApps },
    { id: "connected", label: "Connected", apps: connectionApps.filter(app => app.id === "gmail" && connected || app.id === "google-calendar" && calendar) },
    { id: "upcoming", label: "Coming soon", apps: connectionApps.filter(app => app.id !== "gmail" && app.id !== "google-calendar") },
  ];
  const query = search.trim().toLowerCase();

  async function disconnect() {
    setDisconnecting(true);
    try {
      if (disconnectCalendar) {
        await calendarRequest(owner, "", { operation: "disconnect" });
        setCalendarStatus("disconnected");
        reload();
        return;
      }
      const response = await memberGmailRequest("/api/gmail-disconnect", boundUserId, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw new Error();
      clearGmailSessionCache(email);
      setCachedGmailConnection(email, false);
      setGmailStatus("disconnected");
      reload();
    } catch {
      notify(disconnectCalendar ? "Could not disconnect Calendar." : "Could not disconnect Gmail.", "Please try again.", { variant: "error", href: "/settings#app-connections" });
    } finally {
      setDisconnecting(false);
      setDisconnectOpen(false);
    }
  }

  return (
    <Card id="app-connections" tabIndex={-1} className="scroll-mt-8 shadow-none">
      <CardHeader>
        <CardTitle className="text-xl">App connections</CardTitle>
        <CardDescription>Manage the apps connected to your Helix member account.</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="all" className="gap-5">
          <div className="@container flex flex-wrap items-center justify-between gap-3">
            <TabsList aria-label="App connections" className="gap-1 bg-transparent p-0">
              {groups.map(group => (
                <TabsTrigger
                  key={group.id}
                  ref={group.id === "connected" ? connectedTab : undefined}
                  value={group.id}
                  className="flex-none rounded-lg text-[13px] data-[state=active]:bg-muted group-data-[variant=default]/tabs-list:data-active:shadow-none"
                >
                  {group.label}
                  <span className="font-normal text-muted-foreground">{group.apps.length}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            <InputGroup className="h-8 w-full rounded-lg @xl:w-56 bg-muted/50 shadow-none">
              <InputGroupInput
                type="search"
                aria-label="Search apps"
                placeholder="Search apps"
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
              <InputGroupAddon><IconSearch aria-hidden="true" /></InputGroupAddon>
            </InputGroup>
          </div>
          {groups.map(group => {
            const results = group.apps.filter(app => app.name.toLowerCase().includes(query));
            return (
              <TabsContent key={group.id} value={group.id}>
                {results.length === 0 && (
                  <p className="py-6 text-center text-muted-foreground">
                    {group.apps.length ? "No results found." : "No connected apps."}
                  </p>
                )}
                {results.map(app => {
                  const gmail = app.id === "gmail";
                  const isCalendar = app.id === "google-calendar";
                  const status = gmail ? connectionLabels[gmailStatus] : isCalendar ? connectionLabels[calendarStatus] : "Coming soon";
                  return (
                    <Collapsible key={app.id} id={app.id} tabIndex={-1} className="border-b">
                      <div className="flex items-center gap-3 py-3">
                        <div aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl border bg-white">
                          {gmail ? <GmailLogo className="size-6" /> : <img src={`/integrations/${app.id}.svg`} alt="" className="size-6" />}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-medium">{app.name}</p>
                          <p className="text-[13px] leading-5 text-muted-foreground">{t(app.description)}</p>
                        </div>
                        <Switch
                          aria-label={app.name}
                          aria-description={status}
                          checked={isCalendar ? calendar : gmail && connected}
                          className="data-unchecked:bg-foreground/25 dark:data-unchecked:bg-foreground/30"
                          disabled={disconnecting || (isCalendar ? calendarStatus === "checking" : !gmail || gmailStatus === "checking")}
                          onClick={event => { appSwitch.current = event.currentTarget; }}
                          onCheckedChange={next => {
                            setDisconnectCalendar(isCalendar);
                            if (next) navigate(isCalendar ? "/calendar" : "/mail");
                            else setDisconnectOpen(true);
                          }}
                        />
                        <CollapsibleTrigger asChild>
                          <Button variant="ghost" size="icon-sm" className="-mr-2 text-muted-foreground aria-expanded:[&>svg]:rotate-90" aria-label={`${app.name} details`}>
                            <IconChevronRight aria-hidden="true" />
                          </Button>
                        </CollapsibleTrigger>
                      </div>
                      <CollapsibleContent className="space-y-2 pb-4 pl-12 text-[13px] text-muted-foreground">
                        <p>{status}{gmail && connected && email ? ` · ${email}` : ""}</p>
                        {isCalendar ? <Button asChild size="sm" variant="outline" className="text-foreground"><Link to="/calendar">{calendar ? "Open Calendar" : "Connect Google Calendar"}</Link></Button> : gmail ? (
                          <Button asChild size="sm" variant="outline" className="text-foreground">
                            <Link to="/mail">{t(connected ? "Open Inbox" : "Connect Gmail account")}</Link>
                          </Button>
                        ) : (
                          <p>This app will need separate permission to access your Google account.</p>
                        )}
                      </CollapsibleContent>
                    </Collapsible>
                  );
                })}
              </TabsContent>
            );
          })}
        </Tabs>
      </CardContent>
      <Dialog open={disconnectOpen} onOpenChange={open => { if (!disconnecting) setDisconnectOpen(open); }}>
        <DialogContent
          showCloseButton={!disconnecting}
          onCloseAutoFocus={event => {
            event.preventDefault();
            (appSwitch.current?.isConnected ? appSwitch.current : connectedTab.current)?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Disconnect {disconnectCalendar ? "Google Calendar" : "Gmail"}?</DialogTitle>
            <DialogDescription>
              {disconnectCalendar ? "Helix will remove the saved connection. Your events will remain in Google Calendar." : "Helix will stop accessing this Gmail account and remove its saved connection. Your messages will remain in Gmail."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisconnectOpen(false)} disabled={disconnecting}>Cancel</Button>
            <Button variant="destructive" onClick={() => void disconnect()} disabled={disconnecting}>
              {disconnecting ? "Disconnecting…" : "Disconnect"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
