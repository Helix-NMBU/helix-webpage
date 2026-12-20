import { DirectoryProperty, type DirectoryActions } from "./DirectoryProperty";
import { DeleteRecord } from "./DeleteRecord";
import { RecordIcon } from "./RecordIcon";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { IconAdjustmentsHorizontal, IconSearch } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@libs/components/ui/empty";
import { Input } from "@libs/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@libs/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from "@libs/components/ui/table";
import { MEMBER_ACCESS_CHANGED } from "../MemberPlatform/member-access-api";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { pipelineRepository, PipelineError } from "./repository";
import {
  DirectoryEditor,
  DirectoryRecord,
  CompanyPicker,
  Status,
  Relation,
  Domain,
  Seasons,
  dateLabel,
} from "./DirectoryRecord";
import {
  entries,
  recordId,
  displayName,
  columns,
  companyColumns,
  contactColumns,
  dealUrl,
  compareRows,
  matches,
  money,
  summarize,
  type Kind,
  type Column,
  type Row,
} from "./directory-model";
import type { DirectoryRepository, PipelineData, Season } from "./types";

function Choices({
  label,
  value,
  options,
  onChange,
  primary = false,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (v: string) => void;
  primary?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        size="sm"
        aria-label={label}
        className={
          primary
            ? "font-medium"
            : "h-7 gap-1.5 px-2 text-xs font-normal text-muted-foreground data-[size=sm]:h-7"
        }
      >
        {!primary && <span className="text-muted-foreground">{label === "Sort" ? "Sort by" : label}</span>}
        <SelectValue>{label === "Filter" && value === "all" ? "" : options[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {Object.entries(options).map(([id, name]) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
const financial = ["cash", "inKind", "total"] as const;
function valueColumn(column: Column): column is (typeof financial)[number] {
  return column === "cash" || column === "inKind" || column === "total";
}
function Cell({
  row,
  column,
  seasons,
  open,
}: {
  row: Row;
  column: Column;
  seasons: Season[];
  open: () => void;
}) {
  const { company, contact, people, deals, sponsor } = row;
  const person = people[0],
    deal = deals[0];
  const missing = <span className="text-muted-foreground/60">—</span>;
  switch (column) {
    case "status":
      return <Status value={row.status} />;
    case "levels":
      return [...sponsor.levels].join(", ") || missing;
    case "seasons":
      return sponsor.seasons.size ? <Seasons ids={sponsor.seasons} seasons={seasons} /> : missing;
    case "domain":
      return company.domain ? <Domain value={company.domain} /> : missing;
    case "description":
      return <span title={company.description}>{company.description || missing}</span>;
    case "team":
      return person ? (
        <div className="flex items-center gap-1">
          <Relation kind="contact" id={person.id} name={person.name || person.email} />
          {people.length > 1 && (
            <Link
              className="px-1 text-xs text-muted-foreground hover:underline"
              aria-label={"Show all contacts for " + company.name}
              to={"/contacts?company=" + encodeURIComponent(company.id)}
            >
              +{people.length - 1}
            </Link>
          )}
        </div>
      ) : (
        <Link
          to={"/contacts?record=new&company=" + encodeURIComponent(company.id)}
          className="text-muted-foreground hover:underline"
        >
          Add contact
        </Link>
      );
    case "company":
      return <Relation kind="company" id={company.id} name={company.name} domain={company.domain} />;
    case "email":
      return contact?.email ? (
        <a
          className="text-primary hover:underline"
          href={"mailto:" + encodeURIComponent(contact.email).replace("%40", "@")}
        >
          {contact.email}
        </a>
      ) : (
        missing
      );
    case "phone":
      return contact?.phone ? (
        <a className="hover:underline" href={"tel:" + contact.phone.replace(/[^+0-9]/g, "")}>
          {contact.phone}
        </a>
      ) : (
        missing
      );
    case "jobTitle":
      return contact?.jobTitle || missing;
    case "deals":
      return deal ? (
        <div className="flex items-center gap-1.5">
          <Link className="truncate hover:underline" title={deal.title} to={dealUrl(deal)}>
            {deal.title}
          </Link>
          {deals.length > 1 && (
            <button
              type="button"
              aria-label={"Show all deals for " + displayName(row)}
              onClick={open}
              className="shrink-0 rounded border px-1 text-xs text-muted-foreground hover:bg-muted"
            >
              +{deals.length - 1}
            </button>
          )}
        </div>
      ) : (
        missing
      );
    case "upcoming":
      return row.upcoming ? dateLabel(row.upcoming) : missing;
    default:
      return sponsor.count ? (
        <span className="tabular-nums">
          {money(sponsor[column])}
          {sponsor.unvalued && column !== "cash" && <sup>*</sup>}
        </span>
      ) : (
        missing
      );
  }
}

function Grid({
  actions,
  rows,
  visible,
  kind,
  title,
  seasons,
  open,
}: {
  actions: DirectoryActions;
  rows: Row[];
  visible: Column[];
  kind: Kind;
  title: string;
  seasons: Season[];
  open: (row: Row) => void;
}) {
  const totals = { cash: 0n, inKind: 0n, total: 0n };
  for (const row of rows) for (const col of financial) totals[col] += row.sponsor[col];
  const incomplete =
    rows.some((r) => r.sponsor.unvalued) && (visible.includes("inKind") || visible.includes("total"));
  const first = "sticky left-0 border-r bg-card px-4";
  return (
    <div className="min-h-0 flex-1 [&>[data-slot=table-container]]:h-full [&>[data-slot=table-container]]:overflow-auto">
      <Table
        aria-label={title}
        className="h-full border-separate border-spacing-0 text-[13px] [&_td]:border-r [&_td]:border-b [&_td]:border-border/75 [&_td]:px-3 [&_td]:py-1 [&_th]:border-r [&_th]:border-b [&_th]:px-3"
      >
        <TableHeader className="sticky top-0 z-20 bg-card [&_th]:h-9 [&_th]:font-medium">
          <TableRow className="hover:bg-transparent">
            <TableHead className={first + " z-10 w-64 min-w-56"}>
              {kind === "company" ? "Company" : "Contact"}
            </TableHead>
            {visible.map((c) => (
              <TableHead key={c} className={valueColumn(c) ? "min-w-36 text-right" : "min-w-36"}>
                {columns[c]}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const id = recordId(row),
              name = displayName(row);
            return (
              <TableRow key={id} className="group h-9 hover:bg-muted/40 focus-within:bg-muted/40">
                <TableCell className={first + " z-10 max-w-72 group-hover:bg-muted"}>
                  <DirectoryProperty row={row} column="name" actions={actions}>
                    <button
                      data-record-id={id}
                      type="button"
                      onClick={() => open(row)}
                      className="flex h-7 w-full items-center gap-2 rounded text-left font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                      aria-label={name}
                    >
                      <RecordIcon name={name} id={id} domain={row.company.domain} person={kind === "contact"} />
                      <span className="truncate">{name}</span>
                    </button>
                  </DirectoryProperty>
                </TableCell>
                {visible.map((c) => (
                  <TableCell key={c} className={"max-w-64 truncate " + (valueColumn(c) ? "text-right" : "")}>
                    <DirectoryProperty row={row} column={c} actions={actions}>
                      <Cell row={row} column={c} seasons={seasons} open={() => open(row)} />
                    </DirectoryProperty>
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
          <tr aria-hidden="true" className="h-full">
            <td colSpan={visible.length + 1} className="border-none p-0!" />
          </tr>
        </TableBody>
        <TableFooter className="sticky bottom-0 z-20 bg-card text-xs text-muted-foreground [&_td]:h-9 [&_td]:border-t">
          <TableRow className="hover:bg-transparent">
            <TableCell className={first + " z-10"}>
              {rows.length} {rows.length === 1 ? kind : title.toLowerCase()}
            </TableCell>
            {visible.map((c) => (
              <TableCell key={c} className="text-right tabular-nums">
                {valueColumn(c) && money(totals[c])}
                {incomplete && (c === "inKind" || c === "total") && <sup>*</sup>}
              </TableCell>
            ))}
          </TableRow>
          {incomplete && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={visible.length + 1}>
                * Totals exclude contributions without a recorded value.
              </TableCell>
            </TableRow>
          )}
        </TableFooter>
      </Table>
    </div>
  );
}
export default function PartnerDirectory({
  kind,
  repository,
}: {
  kind: Kind;
  repository?: DirectoryRepository;
}) {
  const repo = useMemo(() => repository ?? pipelineRepository(), [repository]);
  const notify = useNotify();
  const [data, setData] = useState<PipelineData>();
  const [editing, setEditing] = useState(false);
  const version = useRef(0);
  const deletedId = useRef<string | null>(null);
  const [params, setParams] = useSearchParams();
  const contacts = kind === "contact",
    title = contacts ? "Contacts" : "Companies";
  const selected = params.get("record"),
    creating = selected === "new";
  const query = params.get("q") ?? "";
  const filter = params.get("filter") ?? "all";
  const requestedCompany = contacts ? params.get("company") : null;
  const companyId =
    requestedCompany && data?.organizations.some((c) => c.id === requestedCompany) ? requestedCompany : "all";
  const refresh = useCallback(async () => {
    const request = ++version.current;
    try {
      const result = await repo.load();
      if (!result.canManage) throw new PipelineError("You need pipeline access to view this directory.", 403);
      if (!result.contacts) throw new Error("The company and contact directory is not available yet.");
      if (request === version.current) {
        setData(result);
        return result;
      }
    } catch (error) {
      if (request !== version.current) return;
      setData(undefined);
      notify("Could not load " + title.toLowerCase(), error instanceof Error ? error.message : "Try again.", {
        variant: "error",
        href: null,
        action: { label: "Retry", onClick: () => void refresh() },
      });
    }
  }, [repo, notify, title]);
  useEffect(() => {
    void refresh();
    const reload = () => void refresh();
    window.addEventListener("focus", reload);
    window.addEventListener(MEMBER_ACCESS_CHANGED, reload);
    return () => {
      version.current++;
      window.removeEventListener("focus", reload);
      window.removeEventListener(MEMBER_ACCESS_CHANGED, reload);
    };
  }, [refresh]);
  const all = useMemo(() => (data ? entries(data, kind) : []), [data, kind]);
  const entry = all.find((row) => recordId(row) === selected);
  function change(patch: Record<string, string | null>, replace = true) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch))
      if (value) next.set(key, value);
      else next.delete(key);
    setParams(next, { replace });
  }
  useEffect(() => {
    setEditing(false);
  }, [selected, kind]);
  useEffect(() => {
    // Removal can render before the router finishes returning to the list.
    if (!selected) deletedId.current = null;
    if (!data || !selected || entry || creating || selected === deletedId.current) return;
    notify("Record unavailable", "Choose another record in the directory.", { variant: "error", href: null });
    const next = new URLSearchParams(params);
    next.delete("record");
    setParams(next, { replace: true });
  }, [selected, data, entry, creating, notify, params, setParams]);
  const grid = useRef<HTMLDivElement>(null);
  const lastRow = useRef<string | null>(null);
  useEffect(() => {
    if (selected || !lastRow.current) return;
    const button = Array.from(
      grid.current?.querySelectorAll<HTMLButtonElement>("button[data-record-id]") ?? [],
    ).find((b) => b.dataset.recordId === lastRow.current);
    (button ?? grid.current?.querySelector<HTMLInputElement>('input[type="search"]'))?.focus();
    lastRow.current = null;
  }, [selected]);
  if (!data) return <section aria-label={title} aria-busy="true" />;
  const companies = [...data.organizations].sort((a, b) => a.name.localeCompare(b.name));
  const seasons = [...data.seasons].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const views: Record<string, string> = contacts
    ? { all: "All contacts", open: "Open deals", follow: "Upcoming follow-ups" }
    : { all: "All companies", sponsors: "All sponsors (lifetime)" };
  if (!contacts) for (const season of seasons) views[season.id] = season.code + " sponsors";
  const view =
    params.get("view") && Object.keys(views).includes(params.get("view")!) ? params.get("view")! : "all";
  const season = seasons.find((s) => s.id === view);
  const sponsors = !contacts && view !== "all";
  const sort = params.get("sort") ?? (sponsors ? "value" : view === "follow" ? "next" : "name");
  const options = contacts ? contactColumns : companyColumns;
  const defaults: Column[] = contacts
    ? ["company", "jobTitle", "email", "phone", "deals", "upcoming"]
    : season
      ? ["levels", "cash", "inKind", "total", "team", "deals"]
      : sponsors
        ? ["seasons", "cash", "inKind", "total", "team", "deals"]
        : ["status", "seasons", "team", "deals", "domain"];
  const requested = Array.from(new Set(params.get("columns")?.split(","))).filter((c): c is Column =>
    options.includes(c as Column),
  );
  const visible = requested.length ? requested : defaults;
  const term = query.toLowerCase().trim();
  const rows = all
    .map((e) => summarize(e, season?.id))
    .filter(
      (r) =>
        (companyId === "all" || r.company.id === companyId) &&
        (!sponsors || r.sponsor.count > 0) &&
        (!contacts || matches(r, "", view)) &&
        matches(r, term, filter),
    )
    .sort((a, b) => compareRows(a, b, sort) || compareRows(a, b, "name"));
  const show = (id?: string) => {
    if (id) lastRow.current = id;
    change({ record: id ?? null }, !!selected);
  };
  const actions = { repo, refresh, onDenied: () => { version.current++; setData(undefined); } };
  const returnAfterDelete = () => {
    const index = rows.findIndex((row) => recordId(row) === selected);
    const next = rows[index + 1] ?? rows[index - 1];
    deletedId.current = selected;
    lastRow.current = next ? recordId(next) : selected;
    // Discard older in-flight reads so they cannot put a deleted row back.
    version.current++;
    setData((current) => {
      if (!current) return current;
      if (contacts) return { ...current, contacts: current.contacts?.filter((c) => c.id !== selected) };
      return { ...current, organizations: current.organizations.filter((o) => o.id !== selected) };
    });
    show();
  };
  const editor = (creating || editing) && (
    <DirectoryEditor
      key={selected}
      kind={kind}
      entry={entry}
      companyId={companyId === "all" ? "" : companyId}
      companies={companies}
      repo={repo}
      onClose={() => {
        if (creating) change({ record: null });
        else setEditing(false);
      }}
      onDenied={() => setData(undefined)}
      onSaved={async (id, keepOpen) => {
        const result = await refresh();
        if (keepOpen) return;
        setEditing(false);
        if (result && id && creating)
          change({ record: id, company: null, q: null, filter: null, view: null });
        else if (creating) change({ record: null });
      }}
    />
  );
  const sorts: Record<string, string> = {
    name: "Name A–Z",
    reverse: "Name Z–A",
    deals: "Most deals",
    next: "Next follow-up",
    ...(contacts ? { company: "Company" } : { value: "Highest value" }),
  };
  const filters: Record<string, string> = {
    all: "All records",
    ...(view === "all" ? { linked: "With deals", unlinked: "Without deals" } : {}),
    ...(contacts
      ? { "no-phone": "Missing phone", "no-title": "Missing job title" }
      : { open: "With open deals", follow: "With follow-up", "no-team": "Missing contacts" }),
  };
  const filtered =
    !!query ||
    filter !== "all" ||
    companyId !== "all" ||
    view !== "all" ||
    params.has("sort") ||
    params.has("columns");
  return (
    <div ref={grid} className="-m-4 flex min-h-0 flex-1 flex-col overflow-hidden bg-card">
      {entry ? (
        <DirectoryRecord
          actions={actions}
          key={recordId(entry)}
          entry={entry}
          rows={rows}
          view={views[view]}
          seasons={seasons}
          onShow={show}
          onEdit={() => setEditing(true)}
          deleteAction={
            <DeleteRecord
              key={[recordId(entry), (entry.contact ?? entry.company).revision, entry.deals.length, entry.contact ? 0 : entry.people.length].join(":")}
              entry={entry}
              repo={repo}
              onRefresh={refresh}
              onDenied={() => {
                version.current++;
                setData(undefined);
              }}
              onDeleted={returnAfterDelete}
            />
          }
        />
      ) : (
        <>
          <h1 className="sr-only">{title}</h1>
          <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5">
            <Choices
              label="View"
              primary
              value={view}
              options={views}
              onChange={(v) =>
                change({ view: v === "all" ? null : v, sort: null, filter: null, columns: null })
              }
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <MemberIconButton icon={IconAdjustmentsHorizontal} label="View settings" variant="outline" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
                {options.map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c}
                    checked={visible.includes(c)}
                    disabled={visible.length === 1 && visible[0] === c}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(checked) =>
                      change({
                        columns: (checked ? [...visible, c] : visible.filter((v) => v !== c)).join(","),
                      })
                    }
                  >
                    {columns[c]}
                  </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => change({ columns: null })}>Reset columns</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="relative ml-auto w-56">
              <IconSearch
                size={15}
                aria-hidden
                className="pointer-events-none absolute top-2 left-2.5 text-muted-foreground"
              />
              <Input
                type="search"
                aria-label={"Search " + title.toLowerCase()}
                placeholder={"Search " + title.toLowerCase()}
                value={query}
                onChange={(e) => change({ q: e.target.value })}
                className="h-8 pl-8 text-sm"
              />
            </div>
            <Button size="sm" disabled={contacts && !data.contacts} onClick={() => change({ record: "new" })}>
              New {kind}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
            <Choices label="Sort" options={sorts} value={sort} onChange={(v) => change({ sort: v })} />
            <Choices
              label="Filter"
              options={filters}
              value={filter}
              onChange={(v) => change({ filter: v === "all" ? null : v })}
            />
            {contacts && companies.length > 0 && (
              <CompanyPicker
                filter
                companies={companies}
                value={companyId}
                onChange={(id) => change({ company: id === "all" ? null : id })}
              />
            )}
            {filtered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  change({ filter: null, q: null, company: null, view: null, columns: null, sort: null })
                }
              >
                Reset view
              </Button>
            )}
          </div>
          {rows.length ? (
            <Grid
              actions={actions}
              rows={rows}
              title={title}
              kind={kind}
              visible={visible}
              seasons={seasons}
              open={(row) => show(recordId(row))}
            />
          ) : (
            <Empty className="m-auto max-h-80">
              <EmptyHeader>
                <EmptyTitle>{all.length ? "No matches" : "No " + title.toLowerCase() + " yet"}</EmptyTitle>
                <EmptyDescription>
                  {all.length
                    ? "Try another search or view."
                    : contacts
                      ? "Create a contact and choose or add their company."
                      : "Add a company to connect its people and deals."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </>
      )}
      {editor}
    </div>
  );
}
