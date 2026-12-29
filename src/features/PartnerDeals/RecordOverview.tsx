import { useCallback, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  IconActivity,
  IconBuilding,
  IconCheckbox,
  IconFile,
  IconFolder,
  IconLayoutDashboard,
  IconMail,
  IconNotes,
  IconPlus,
  IconUsers,
  type TablerIcon,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@libs/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@libs/components/ui/tabs";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { MemberAvatar } from "../ProjectManagement/TaskAssignees";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { taskStatusNames } from "./AgreementDeliverables";
import { CommentThread } from "./CommentThread";
import { CompanyNotes, noteDate, useCompanyNotes, useNoteAuthor } from "./CompanyNotes";
import { attributeIcons } from "./DirectoryControls";
import type { DirectoryActions } from "./DirectoryProperty";
import { Relation } from "./DirectoryRecord";
import { RecordIcon } from "./RecordIcon";
import { dealLabel } from "./deal-presentation";
import { dealUrl, money, recordUrl } from "./directory-model";
import { callLink, mailLink, type RecordModel } from "./record-model";
import type { Deal } from "./types";
import { dateLabel } from "../MemberPlatform/dates";

const row =
  "flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-muted/55 focus-visible:ring-inset";
const muted = "shrink-0 text-xs text-muted-foreground";
const blue = "truncate text-blue-600 hover:underline dark:text-blue-400";
const panel = "min-h-0 space-y-7 px-5 py-5 @[760px]/record:overflow-y-auto";

function Count({ value }: { value: number }) {
  return (
    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-[5px] border bg-muted/55 px-1 text-[10px] font-medium tabular-nums">
      {value}
    </span>
  );
}

function Highlight({
  label,
  icon: Icon,
  children,
  empty,
}: {
  label: string;
  icon: TablerIcon;
  children?: ReactNode;
  empty?: string;
}) {
  return (
    <div className="flex min-h-[82px] min-w-0 flex-col justify-between gap-3 rounded-xl border border-border/75 px-3 py-2.5">
      <dt className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        {label}
        <Icon className="size-3.5 shrink-0" stroke={1.6} aria-hidden />
      </dt>
      <dd className="flex min-w-0 flex-col items-start text-[13px] font-medium wrap-anywhere">
        {children || <span className="font-normal text-muted-foreground/80">{empty || "No value"}</span>}
      </dd>
    </div>
  );
}

function Highlights({ model }: { model: RecordModel }) {
  const { contact, company, team, status, upcoming, active, current, value, sponsor, nextTask, deals } =
    model;
  return (
    <section>
      <h2 className="mb-2 px-2.5 text-[13px] font-medium text-muted-foreground">Highlights</h2>
      <dl className="grid grid-cols-1 gap-2 @[370px]:grid-cols-2 @[620px]:grid-cols-3">
        {contact ? (
          <>
            <Highlight label="Linked deals" icon={attributeIcons.deals}>
              {String(deals.length)}
            </Highlight>
            <Highlight label="Next follow-up" icon={attributeIcons.upcoming} empty="No follow-up scheduled">
              {upcoming && dateLabel(upcoming)}
            </Highlight>
            <Highlight label="Company" icon={IconBuilding}>
              <Relation kind="company" {...company} />
              {company.domain && (
                <span className="mt-0.5 max-w-full truncate text-xs font-normal text-muted-foreground">
                  {company.domain}
                </span>
              )}
            </Highlight>
            <Highlight label="Email addresses" icon={IconMail} empty="No email addresses">
              {contact.email && (
                <a className={blue + " max-w-full"} title={contact.email} href={mailLink(contact.email)}>
                  {contact.email}
                </a>
              )}
            </Highlight>
            <Highlight label="Phone numbers" icon={attributeIcons.phone} empty="No phone numbers">
              {contact.phone && (
                <a className="hover:underline" href={callLink(contact.phone)}>
                  {contact.phone}
                </a>
              )}
            </Highlight>
            <Highlight label="Job title" icon={attributeIcons.jobTitle} empty="No job title">
              {contact.jobTitle}
            </Highlight>
          </>
        ) : (
          <>
            <Highlight label="Sponsor Status" icon={attributeIcons.status}>
              {status}
              <span aria-hidden className="mt-2 flex w-full gap-0.5">
                {["No deals", "No open deals", "In pipeline", "Sponsor"].map((key, i) => (
                  <span
                    key={key}
                    className={
                      "h-1 flex-1 rounded-full " +
                      ["bg-zinc-400", "bg-amber-500", "bg-blue-500", "bg-emerald-500"][i] +
                      (key === status ? "" : " opacity-15")
                    }
                  />
                ))}
              </span>
            </Highlight>
            <Highlight label="Team" icon={IconUsers} empty="No contacts">
              {team.length > 0 && (
                <div className="flex w-full items-center gap-1.5">
                  <Relation kind="contact" id={team[0].id} name={team[0].name || team[0].email} />
                  {team.length > 1 && <span className={muted}>+{team.length - 1}</span>}
                </div>
              )}
            </Highlight>
            <Highlight label="Next due task" icon={IconCheckbox} empty="No upcoming task">
              {nextTask?.deadline && (
                <Link className="max-w-full hover:underline" to={"/tasks/" + nextTask.id}>
                  <span className="block truncate" title={nextTask.title}>
                    {nextTask.title}
                  </span>
                  <span className={muted}>{dateLabel(nextTask.deadline)}</span>
                </Link>
              )}
            </Highlight>
            <Highlight
              label={(active ? active.code + " " : "") + "Sponsor Tier"}
              icon={attributeIcons.levels}
              empty="No sponsor tier"
            >
              {current && [...current.levels].join(", ")}
            </Highlight>
            <Highlight label="Current Deal Value" icon={attributeIcons.total} empty="No current deal value">
              {value !== null && money(value)}
            </Highlight>
            <Highlight label="Lifetime Value" icon={attributeIcons.total} empty="No lifetime value">
              {!!sponsor.count && money(sponsor.total)}
            </Highlight>
          </>
        )}
      </dl>
    </section>
  );
}

function NoteSheet({
  deals,
  actions,
  children,
}: {
  deals: Deal[];
  actions: DirectoryActions;
  children: ReactElement;
}) {
  const [selected, setSelected] = useState<string>();
  const deal = deals.length === 1 ? deals[0] : deals.find((d) => d.id === selected);
  const notify = useNotify();
  const report = useCallback(
    (error: unknown, title: string) => {
      notify(title, error instanceof Error ? error.message : "Please try again.", {
        variant: "error",
        href: null,
      });
    },
    [notify],
  );
  return (
    <Sheet
      onOpenChange={(open) => {
        if (!open) setSelected(undefined);
      }}
    >
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent aria-describedby={undefined} className="gap-0 data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b pr-14">
          <SheetTitle>{deal ? dealLabel(deal) : "Select a deal"}</SheetTitle>
        </SheetHeader>
        {deal ? (
          <CommentThread
            key={deal.id}
            repo={actions.repo}
            recordId={deal.id}
            report={report}
            onChanged={async () => {
              await actions.refresh();
            }}
          >
            {deal.negotiationNotes && (
              <div>
                <h3 className="mb-1 text-xs text-muted-foreground">Negotiation notes</h3>
                <p className="whitespace-pre-wrap wrap-anywhere">{deal.negotiationNotes}</p>
              </div>
            )}
          </CommentThread>
        ) : (
          <div className="overflow-y-auto p-3">
            {deals.map((d) => (
              <button className={row} key={d.id} onClick={() => setSelected(d.id)}>
                {dealLabel(d)}
              </button>
            ))}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

type Section = { name: string; icon: TablerIcon; rows: ReactElement[]; empty: string; action?: ReactNode };
function SectionList({ section, onView }: { section: Section; onView?: () => void }) {
  const { name, rows, empty, action } = section;
  const preview = onView !== undefined;
  return (
    <section>
      <div className="mb-1 flex min-h-7 items-center gap-1.5 pl-2.5 text-muted-foreground">
        <h2 className="text-[13px] font-medium">{name}</h2>
        {name !== "Activity" && <Count value={rows.length} />}
        <div className="ml-auto flex items-center gap-1">
          {preview && rows.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs font-normal"
              aria-label={"View all " + name.toLowerCase()}
              onClick={onView}
            >
              View all
            </Button>
          )}
          {action}
        </div>
      </div>
      {rows.length ? (
        <ul className="overflow-hidden rounded-xl border border-border/75 py-0.5">
          {(preview ? rows.slice(0, 3) : rows).map((item) => (
            <li key={item.key}>{item}</li>
          ))}
        </ul>
      ) : (
        (!preview || name === "Activity") && (
          <p className="rounded-xl border border-border/75 p-3 text-[13px] text-muted-foreground">{empty}</p>
        )
      )}
    </section>
  );
}

export function RecordOverview({ model, actions }: { model: RecordModel; actions: DirectoryActions }) {
  const [tab, setTab] = useState("Overview");
  const tabButtons = useRef(new Map<string, HTMLButtonElement>());
  function viewAll(name: string) {
    setTab(name);
    tabButtons.current.get(name)?.focus();
  }
  const members = useWorkspace()?.data?.members;
  const { activity, company, contact, people, emails, files, tasks, notes, deals } = model;
  const [writing, setWriting] = useState(false);
  const stopWriting = useCallback(() => setWriting(false), []);
  const companyNotes = useCompanyNotes(actions.repo, contact ? undefined : company.id);
  const noteAuthor = useNoteAuthor();
  const dealNotes: Section = {
    name: contact ? "Notes" : "Deal notes",
    icon: IconNotes,
    empty: "No deal notes yet.",
    action: deals.length > 0 && (
      <NoteSheet actions={actions} deals={deals}>
        <MemberIconButton size="icon-xs" icon={IconPlus} label="Add a deal note" />
      </NoteSheet>
    ),
    rows: notes.map((d) => (
      <NoteSheet key={d.id} actions={actions} deals={[d]}>
        <button type="button" className={row}>
          <span className="max-w-[55%] truncate">{dealLabel(d)}</span>
          <span className="truncate text-muted-foreground">{d.negotiationNotes}</span>
          {!!d.commentCount && (
            <span className={"ml-auto " + muted}>
              {d.commentCount} {d.commentCount === 1 ? "comment" : "comments"}
            </span>
          )}
        </button>
      </NoteSheet>
    )),
  };
  const sections: Section[] = [
    {
      name: "Activity",
      icon: IconActivity,
      empty: "No deal activity yet.",
      rows: activity.map(({ deal, date, action, memberId }, i) => {
        const member = memberId && members?.find((m) => m.id === memberId);
        return (
          <Link key={i} className={row} to={dealUrl(deal)}>
            {member ? (
              <MemberAvatar member={member} />
            ) : (
              <RecordIcon id={company.id} name={company.name} domain={company.domain} />
            )}
            <span className="min-w-0 flex-1 truncate">
              {member && member.name + " "}
              <span className="text-muted-foreground">{member ? action.toLowerCase() : action}</span>{" "}
              <span className="underline decoration-border underline-offset-2">{dealLabel(deal)}</span>
            </span>
            {date && (
              <time className={muted} dateTime={date}>
                {dateLabel(date.slice(0, 10))}
              </time>
            )}
          </Link>
        );
      }),
    },
    {
      name: "Emails",
      icon: IconMail,
      empty: "No contact email addresses.",
      rows: emails.map((p) => (
        <a key={p.id} className={row} href={mailLink(p.email)}>
          <RecordIcon person id={p.id} name={p.name || p.email} />
          {p.name && <span className="max-w-[38%] truncate">{p.name}</span>}
          <span className={blue}>{p.email}</span>
        </a>
      )),
    },
    contact
      ? {
          name: "Company",
          icon: IconBuilding,
          empty: "No linked company.",
          rows: [
            <Link key={company.id} className={row} to={recordUrl("company", company.id)}>
              <RecordIcon {...company} />
              <span className="truncate">{company.name}</span>
              <span className="truncate text-muted-foreground">{company.domain}</span>
            </Link>,
          ],
        }
      : {
          name: "Team",
          icon: IconUsers,
          empty: "No contacts yet.",
          rows: people.map((p) => (
            <Link key={p.id} className={row} to={recordUrl("contact", p.id)}>
              <RecordIcon person id={p.id} name={p.name || p.email} />
              <span className="truncate">{p.name || p.email}</span>
              <span className="truncate text-muted-foreground">{p.jobTitle}</span>
              {p.name && <span className="ml-auto truncate text-muted-foreground">{p.email}</span>}
            </Link>
          )),
        },
    contact
      ? dealNotes
      : {
          name: "Notes",
          icon: IconNotes,
          empty: "No notes yet.",
          action: (
            <MemberIconButton
              size="icon-xs"
              icon={IconPlus}
              label="Add a note"
              onClick={() => {
                setTab("Notes");
                setWriting(true);
              }}
            />
          ),
          rows: [
            ...(companyNotes.notes ?? []).map((note) => (
              <button key={note.id} type="button" className={row} onClick={() => viewAll("Notes")}>
                <span className="max-w-[35%] shrink-0 truncate">{noteAuthor(note).name}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{note.body}</span>
                <span className={muted}>{noteDate(note)}</span>
              </button>
            )),
            ...dealNotes.rows,
          ],
        },
    {
      name: "Tasks",
      icon: IconCheckbox,
      empty: "No linked tasks.",
      rows: tasks.map((t) => {
        const content = (
          <>
            <span className="flex-1 truncate">{t.title}</span>
            {t.canOpen && t.deadline && <span className={muted}>{dateLabel(t.deadline)}</span>}
            <span className={muted}>{taskStatusNames[t.status] ?? t.status}</span>
          </>
        );
        return t.canOpen ? (
          <Link key={t.id} className={row} to={"/tasks/" + t.id}>
            {content}
          </Link>
        ) : (
          <div key={t.id} className={row + " hover:bg-transparent"}>
            {content}
          </div>
        );
      }),
    },
    {
      name: "Files",
      icon: IconFolder,
      empty: "No linked agreements.",
      rows: files.map(({ deal, href }) => (
        <a key={deal.id} className={row} href={href} target="_blank" rel="noreferrer">
          <IconFile aria-hidden className="size-4" />
          Agreement · {dealLabel(deal)}
        </a>
      )),
    },
  ];
  const tabs = [{ name: "Overview", icon: IconLayoutDashboard, rows: [] }, ...sections];
  return (
    <Tabs value={tab} onValueChange={setTab} className="@container min-h-0 min-w-0 gap-0">
      <div className="shrink-0 overflow-x-auto border-b border-border/70 px-3 @max-[750px]:px-2">
        <TabsList
          aria-label="Record sections"
          variant="line"
          className="gap-1 p-0 align-top group-data-horizontal/tabs:h-11 @max-[525px]:gap-0"
        >
          {tabs.map(({ name, icon: Icon, rows }) => (
            <TabsTrigger
              key={name}
              value={name}
              ref={(button) => {
                if (button) tabButtons.current.set(name, button);
                else tabButtons.current.delete(name);
              }}
              className="@max-[750px]:px-1 @max-[750px]:gap-1 @max-[655px]:[&_svg]:hidden @max-[525px]:[&_span]:hidden h-7 gap-1.5 rounded-lg px-2 text-[13px] font-[450] data-active:bg-muted/65! group-data-horizontal/tabs:after:-bottom-[9px] group-data-horizontal/tabs:after:h-px [&_svg]:size-3.5 [&_svg]:stroke-[1.7]"
            >
              <Icon aria-hidden />
              {name}
              {name !== "Activity" && name !== "Overview" && <Count value={rows.length} />}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value="Overview" className={panel}>
        <Highlights model={model} />
        {sections
          .filter((s) => ["Activity", "Emails", "Notes", "Tasks"].includes(s.name))
          .map((s) => (
            <SectionList key={s.name} section={s} onView={() => viewAll(s.name)} />
          ))}
      </TabsContent>
      {sections.map((s) => (
        <TabsContent key={s.name} value={s.name} className={panel}>
          {s.name === "Notes" && !contact ? (
            <>
              <CompanyNotes
                key={company.id}
                state={companyNotes}
                writing={writing}
                onWriting={stopWriting}
              />
              {deals.length > 0 && <SectionList section={dealNotes} />}
            </>
          ) : (
            <SectionList section={s} />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
