import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { IconChevronUp, IconChevronDown, IconX, IconPencil, IconLink } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { attributeIcons, outline } from "./DirectoryControls";
import { DirectoryProperty, type DirectoryActions } from "./DirectoryProperty";
import { Domain, Relation, Seasons, Status } from "./DirectoryRecord";
import { RecordIcon } from "./RecordIcon";
import { RecordOverview } from "./RecordOverview";
import { dealLabel } from "./deal-presentation";
import {
  dealSeasons,
  dealUrl,
  displayName,
  money,
  recordId,
  recordUrl,
  type Entry,
  type Row,
} from "./directory-model";
import { labels, type Field } from "./directory-filters";
import { callLink, mailLink, recordModel, type RecordModel } from "./record-model";
import { stageLabels, type Season } from "./types";
import { dateLabel } from "../MemberPlatform/dates";

function SidebarGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Collapsible defaultOpen className="border-b border-border/70 px-3.5 py-2.5">
      <CollapsibleTrigger className="group flex h-7 items-center gap-1 rounded text-xs font-medium text-muted-foreground hover:text-foreground">
        {title}
        <IconChevronDown aria-hidden className="size-3 transition-transform group-data-closed:-rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent className="py-1">{children}</CollapsibleContent>
    </Collapsible>
  );
}
function Property({ field, label, children }: { field: Field; label?: string; children?: ReactNode }) {
  const Icon = attributeIcons[field];
  const title = label ?? labels[field];
  return (
    <div className="grid min-h-8 grid-cols-[34%_minmax(0,1fr)] items-center gap-2 text-[13px]">
      <dt title={title} className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon aria-hidden className="size-3.5 shrink-0" stroke={1.65} />
        <span className="truncate">{title}</span>
      </dt>
      <dd className="min-w-0 wrap-anywhere [&_a[href^=mailto]]:text-blue-500 [&_a[href^=https]]:text-blue-500">
        {children || <span className="text-muted-foreground/75">No value</span>}
      </dd>
    </div>
  );
}

function Details({
  model,
  actions,
  seasons,
}: {
  model: RecordModel;
  actions: DirectoryActions;
  seasons: Season[];
}) {
  const { company, contact, sponsor, status, upcoming, team, phones, emails } = model;
  const editable = (
    column: "name" | "email" | "phone" | "jobTitle" | "domain" | "description",
    value: ReactNode,
  ) => (
    <DirectoryProperty inline={column !== "description"} row={model} column={column} actions={actions}>
      {value || <span className="text-muted-foreground/75">Set {labels[column].toLowerCase()}</span>}
    </DirectoryProperty>
  );
  return (
    <SidebarGroup title="Record Details">
      <dl>
        {contact ? (
          <>
            <Property field="name">{editable("name", contact.name)}</Property>
            <Property field="email" label="Email address">
              {editable(
                "email",
                <a href={mailLink(contact.email)} className="hover:underline">
                  {contact.email}
                </a>,
              )}
            </Property>
            <Property field="phone">
              {editable(
                "phone",
                contact.phone && (
                  <a href={callLink(contact.phone)} className="hover:underline">
                    {contact.phone}
                  </a>
                ),
              )}
            </Property>
            <Property field="company">
              <Relation kind="company" {...company} />
            </Property>
            <Property field="jobTitle">{editable("jobTitle", contact.jobTitle)}</Property>
          </>
        ) : (
          <>
            <Property field="status">
              <Status value={status} />
            </Property>
            <Property field="team" label="Team">
              {team.length > 0 && (
                <div className="flex flex-wrap gap-1 py-1">
                  {team.map((p) => (
                    <Relation key={p.id} kind="contact" id={p.id} name={p.name || p.email} />
                  ))}
                </div>
              )}
            </Property>
            <Property field="phone" label="Phone numbers">
              {phones.length
                ? phones.map((p) => (
                    <a
                      key={p.id}
                      className="block truncate hover:underline"
                      title={p.name}
                      href={callLink(p.phone!)}
                    >
                      {p.phone}
                    </a>
                  ))
                : null}
            </Property>
            <Property field="email" label="Email addresses">
              {emails.length > 0 &&
                emails.map((p) => (
                  <a
                    key={p.id}
                    className="block truncate hover:underline"
                    title={p.name}
                    href={mailLink(p.email)}
                  >
                    {p.email}
                  </a>
                ))}
            </Property>
            <Property field="domain">
              {editable("domain", company.domain && <Domain value={company.domain} />)}
            </Property>
            <Property field="description">
              {editable(
                "description",
                company.description && <span className="whitespace-pre-wrap">{company.description}</span>,
              )}
            </Property>
          </>
        )}
        <Property field="upcoming">{upcoming && dateLabel(upcoming)}</Property>
        {!contact && (
          <>
            <Property field="seasons">
              {!!sponsor.seasons.size && <Seasons ids={sponsor.seasons} seasons={seasons} />}
            </Property>
            <Property field="total" label="Lifetime value">
              {!!sponsor.count && money(sponsor.total)}
            </Property>
            <Property field="cash" label="Lifetime cash">
              {!!sponsor.count && money(sponsor.cash)}
            </Property>
            <Property field="inKind" label="Lifetime in-kind">
              {!!sponsor.count && money(sponsor.inKind)}
            </Property>
            <Property field="levels" label="Sponsor tiers">
              {[...sponsor.levels].join(", ")}
            </Property>
          </>
        )}
      </dl>
      {!contact && sponsor.unvalued && (
        <p className="mt-2 text-xs text-muted-foreground">
          Totals exclude contributions without a recorded value.
        </p>
      )}
    </SidebarGroup>
  );
}

function QuickActions({ model }: { model: RecordModel }) {
  const { contact, company, emails } = model;
  const query = "company=" + encodeURIComponent(company.id);
  const newDeal =
    "/sponsor-pipeline?" + query + (contact ? "&contact=" + encodeURIComponent(contact.id) : "");
  return (
    <div className="flex flex-wrap gap-1.5">
      {emails.length === 1 && (
        <Button asChild variant="outline" className={outline}>
          <a href={mailLink(emails[0].email)}>Compose email</a>
        </Button>
      )}
      {emails.length > 1 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className={outline}>
              Compose email
              <IconChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {emails.map((p) => (
              <DropdownMenuItem asChild key={p.id}>
                <a href={mailLink(p.email)}>
                  {p.name} · {p.email}
                </a>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {contact?.phone && (
        <Button asChild variant="outline" className={outline}>
          <a href={callLink(contact.phone)}>Call</a>
        </Button>
      )}
      {!contact && (
        <Button asChild variant="outline" className={outline}>
          <Link to={"/contacts?record=new&" + query}>New contact</Link>
        </Button>
      )}
      <Button asChild variant="outline" className={outline}>
        <Link to={newDeal}>New deal</Link>
      </Button>
    </div>
  );
}

type ProfileProps = {
  actions: DirectoryActions;
  entry: Entry;
  rows: Row[];
  view: string;
  seasons: Season[];
  onShow: (id?: string) => void;
  onEdit: () => void;
  deleteAction: ReactNode;
};
export function DirectoryRecord({
  actions,
  entry,
  rows,
  view,
  seasons,
  onShow,
  onEdit,
  deleteAction,
}: ProfileProps) {
  const page = useRef<HTMLElement>(null);
  useLayoutEffect(() => page.current?.focus({ preventScroll: true }), []);
  const model = recordModel(entry, seasons);
  const { company, contact, deals } = model;
  const name = displayName(entry);
  const id = recordId(entry);
  const index = rows.findIndex((row) => recordId(row) === id);
  const notify = useNotify();
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        new URL(recordUrl(contact ? "contact" : "company", id), window.location.origin).href,
      );
    } catch {
      notify("Could not copy link", "Copy the address from the browser instead.", {
        variant: "error",
        href: null,
      });
    }
  }
  return (
    <section
      ref={page}
      tabIndex={-1}
      aria-label={name}
      className="@container/record flex min-h-0 flex-1 flex-col bg-background outline-none"
    >
      <div className="flex h-member-header shrink-0 items-center gap-1 border-b border-border/70 px-2 text-muted-foreground">
        <MemberIconButton label="Close record" icon={IconX} onClick={() => onShow()} />
        {index >= 0 && rows.length > 1 && (
          <>
            <MemberIconButton
              label="Previous record"
              icon={IconChevronUp}
              variant="outline"
              className={outline}
              disabled={index === 0}
              onClick={() => onShow(recordId(rows[index - 1]))}
            />
            <MemberIconButton
              label="Next record"
              icon={IconChevronDown}
              variant="outline"
              className={outline}
              disabled={index === rows.length - 1}
              onClick={() => onShow(recordId(rows[index + 1]))}
            />
            <span className="ml-1.5 truncate text-xs">
              {index + 1} of {rows.length} in {view}
            </span>
          </>
        )}
        <MemberIconButton className="ml-auto" icon={IconLink} label="Copy record link" onClick={copyLink} />
        {deleteAction}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 content-start overflow-y-auto @[760px]/record:grid-cols-[clamp(325px,30%,480px)_minmax(0,1fr)] @[760px]/record:grid-rows-[minmax(0,1fr)] @[760px]/record:overflow-hidden">
        <aside className="min-w-0 border-border/70 @[760px]/record:overflow-y-auto @[760px]/record:border-r">
          <div className="space-y-3 border-b border-border/70 p-3">
            <div className="flex items-center gap-2.5">
              <RecordIcon size="record" name={name} id={id} domain={company.domain} person={!!contact} />
              <h1 className="min-w-0 flex-1 text-base font-semibold wrap-anywhere">{name}</h1>
              <MemberIconButton
                icon={IconPencil}
                label="Edit record"
                className="text-muted-foreground"
                onClick={onEdit}
              />
            </div>
            <QuickActions model={model} />
          </div>
          <Details model={model} actions={actions} seasons={seasons} />
          <SidebarGroup title={"Linked deals (" + deals.length + ")"}>
            {deals.length ? (
              deals.map((d) => (
                <Link
                  key={d.id}
                  className="flex items-center gap-2 rounded-md px-1 py-1.5 text-[13px] hover:bg-muted"
                  to={dealUrl(d)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{dealLabel(d)}</span>
                    {!contact && (d.organizationId !== company.id || d.contactName) && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {d.organizationId !== company.id
                          ? "Funding for " + d.organizationName
                          : d.contactName}
                      </span>
                    )}
                  </span>
                  <Seasons ids={dealSeasons(d)} seasons={seasons} />
                  <span className="text-xs text-muted-foreground">
                    {d.cancelledAt ? "Cancelled" : stageLabels[d.stage]}
                  </span>
                </Link>
              ))
            ) : (
              <p className="text-[13px] text-muted-foreground">No deals linked yet.</p>
            )}
          </SidebarGroup>
        </aside>
        <RecordOverview model={model} actions={actions} />
      </div>
    </section>
  );
}
