import { PartnerDirectorySkeleton } from "../MemberPlatform/LoadingSkeletons";
import { AddressInput } from "./AddressInput";
import { DirectoryRecord } from "./DirectoryProfile";
import { DirectorySort, outline } from "./DirectoryControls";
import { DirectoryTransfer } from "./DirectoryTransfer";
import { DirectoryFilters } from "./DirectoryFilters";
import {
  activeRules,
  matchesRules,
  parseConditions,
  readSort,
  writeSort,
  compareRows,
  type Rule,
  type Sort,
} from "./directory-filters";
import { DirectoryProperty, type DirectoryActions } from "./DirectoryProperty";
import { DeleteRecord } from "./DeleteRecord";
import { RecordIcon } from "./RecordIcon";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { IconAdjustmentsHorizontal, IconSearch, IconChevronDown, IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@libs/components/ui/empty";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@libs/components/ui/dropdown-menu";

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
  CompanyPicker,
  Status,
  Relation,
  Domain,
  Seasons,
} from "./DirectoryRecord";
import { dateLabel } from "../MemberPlatform/dates";
import {
  entries,
  recordId,
  displayName,
  columns,
  companyColumns,
  contactColumns,
  dealUrl,
  matches,
  money,
  summarize,
  type Kind,
  type Column,
  type Row,
} from "./directory-model";
import type { DirectoryRepository, PipelineData, Season } from "./types";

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
          className="inline-flex h-6 items-center rounded-md px-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={"New contact for " + company.name}
        >
          <span aria-hidden="true" className="mr-1">
            +
          </span>{" "}
          New contact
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

// Opening a filter or typing must not render every row again.
const Grid = memo(function Grid({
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
  const first = "sticky left-0 bg-background px-4";
  return (
    <div className="min-h-0 flex-1 [&>[data-slot=table-container]]:h-full [&>[data-slot=table-container]]:overflow-auto">
      <Table
        aria-label={title}
        className="h-full border-separate border-spacing-0 text-[13px] [&_tbody_td]:border-r [&_td]:border-b [&_td]:border-border/75 [&_td]:px-3 [&_td]:py-1 [&_th]:border-r [&_th]:border-b [&_th]:px-3"
      >
        <TableHeader className="sticky top-0 z-20 bg-background [&_th]:text-muted-foreground [&_th]:h-9 [&_th]:font-medium">
          <TableRow className="hover:bg-transparent">
            <TableHead className={first + " z-10 w-64 min-w-56"}>
              {kind === "company" ? "Company" : "Contact"}
            </TableHead>
            {visible.map((c) => (
              <TableHead
                key={c}
                className={
                  valueColumn(c) ? "min-w-36 text-right" : c === "description" ? "min-w-56" : "min-w-40"
                }
              >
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
              <TableRow key={id} className="group h-9 hover:bg-muted/60 focus-within:bg-muted/60">
                <TableCell
                  className={first + " z-10 max-w-72 group-hover:bg-muted group-focus-within:bg-muted"}
                >
                  <DirectoryProperty inline row={row} column="name" actions={actions}>
                    <button
                      data-record-id={id}
                      type="button"
                      onClick={() => open(row)}
                      className="flex h-7 w-full items-center gap-2 rounded text-left font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                      aria-label={name}
                    >
                      <RecordIcon
                        name={name}
                        id={id}
                        domain={row.company.domain}
                        person={kind === "contact"}
                      />
                      <span className="truncate">{name}</span>
                    </button>
                  </DirectoryProperty>
                </TableCell>
                {visible.map((c) => (
                  <TableCell key={c} className={"max-w-64 truncate " + (valueColumn(c) ? "text-right" : "")}>
                    <DirectoryProperty inline row={row} column={c} actions={actions}>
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
        <TableFooter className="sticky bottom-0 z-20 bg-background text-xs text-muted-foreground [&_td]:h-9 [&_td]:border-t">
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
});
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
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const version = useRef(0);
  const deletedId = useRef<string | null>(null);
  const [params, setParams] = useSearchParams();
  // A second interaction can precede the router committing a search or filter change.
  const latestParams = useRef(params);
  useLayoutEffect(() => {
    latestParams.current = params;
  }, [params]);
  const contacts = kind === "contact",
    title = contacts ? "Contacts" : "Companies";
  const selected = params.get("record"),
    creating = selected === "new";
  const query = params.get("q") ?? "";
  const searchInput = useRef<HTMLInputElement>(null);
  // Keep typing responsive while a long list catches up.
  const term = useDeferredValue(query).toLowerCase().trim();
  const any = params.get("match") === "any";
  const requestedCompany = contacts ? params.get("company") : null;
  const companyId =
    requestedCompany && data?.organizations.some((c) => c.id === requestedCompany) ? requestedCompany : "all";
  const refresh = useCallback(async () => {
    const request = ++version.current;
    setFailed(false);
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
      setFailed(true);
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
    const next = new URLSearchParams(latestParams.current);
    for (const [key, value] of Object.entries(patch))
      if (value) next.set(key, value);
      else next.delete(key);
    latestParams.current = next;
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
    (
      button ??
      grid.current?.querySelector<HTMLInputElement>('input[type="search"]') ??
      grid.current?.querySelector<HTMLButtonElement>("[data-directory-toolbar] button")
    )?.focus();
    lastRow.current = null;
  }, [selected]);
  const companies = useMemo(
    () => [...(data?.organizations ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [data],
  );
  const seasons = useMemo(
    () => [...(data?.seasons ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [data],
  );
  const views: Record<string, string> = contacts
    ? { all: "All contacts", open: "Open deals", follow: "Upcoming follow-ups" }
    : { all: "All companies", sponsors: "All sponsors (lifetime)" };
  if (!contacts) for (const season of seasons) views[season.id] = season.code + " sponsors";
  const view =
    params.get("view") && Object.keys(views).includes(params.get("view")!) ? params.get("view")! : "all";
  const season = seasons.find((s) => s.id === view);
  const sponsors = !contacts && view !== "all";
  const lifetime = view === "sponsors";
  const sorts = readSort(
    params.get("sort") ?? (sponsors ? "value" : view === "follow" ? "next" : null),
    kind,
  );
  // A view starts with an editable condition. An explicit empty array clears that default.
  const seasonId = season?.id;
  const summarized = useMemo(() => all.map((e) => summarize(e, seasonId)), [all, seasonId]);
  const rules =
    !params.has("filter") && lifetime
      ? summarized.some((row) => row.sponsor.count && !row.sponsor.seasons.size)
        ? [{ field: "status" as const, operator: "is", value: "Sponsor" }]
        : [{ field: "seasons" as const, operator: "is not empty", value: "" }]
      : parseConditions(params.get("filter"), kind);
  const conditions = activeRules(rules);
  const options = contacts ? contactColumns : companyColumns;
  const defaults: Column[] = contacts
    ? ["company", "jobTitle", "email", "phone", "deals", "upcoming"]
    : season
      ? ["levels", "cash", "inKind", "total", "team", "deals"]
      : sponsors
        ? ["seasons", "cash", "inKind", "total", "team", "deals"]
        : ["domain", "description", "team", "status", "seasons", "deals"];
  const requested = Array.from(new Set(params.get("columns")?.split(","))).filter((c): c is Column =>
    options.includes(c as Column),
  );
  const shown = (requested.length ? requested : defaults).join(",");
  const visible = useMemo(() => shown.split(",") as Column[], [shown]);
  // Compare by content, so an unfinished filter keeps the same rows.
  const applied = JSON.stringify([conditions, sorts]);
  const rows = useMemo(() => {
    const [active, order] = JSON.parse(applied) as [Rule[], Sort[]];
    return summarized
      .filter(
        (r) =>
          (companyId === "all" || r.company.id === companyId) &&
          (!seasonId || r.sponsor.count > 0) &&
          matches(r, term, contacts ? view : "all") &&
          matchesRules(r, active, any),
      )
      .sort((a, b) => compareRows(a, b, order));
  }, [summarized, applied, companyId, seasonId, term, contacts, view, any]);
  const show = (id?: string) => {
    if (id) lastRow.current = id;
    change({ record: id ?? null }, !!selected);
  };
  const latestShow = useRef(show);
  useLayoutEffect(() => {
    latestShow.current = show;
  });
  const openRow = useCallback((row: Row) => latestShow.current(recordId(row)), []);
  const actions = useMemo(
    () => ({
      repo,
      refresh,
      onDenied: () => {
        version.current++;
        setData(undefined);
        setFailed(true);
      },
    }),
    [repo, refresh],
  );
  if (!data)
    return failed ? (
      <Button variant="outline" className="self-start" onClick={() => void refresh()}>
        Try again
      </Button>
    ) : (
      <PartnerDirectorySkeleton title={title} />
    );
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
      onDenied={() => {
        setData(undefined);
        setFailed(true);
      }}
      onSaved={async (id, keepOpen) => {
        const result = await refresh();
        if (keepOpen) return;
        setEditing(false);
        if (result && id && creating)
          change({ record: id, company: null, q: null, filter: null, match: null, view: null });
        else if (creating) change({ record: null });
      }}
    />
  );
  const searchLabel = "Search " + title.toLowerCase();
  const viewLabel = (key: string) =>
    key === "sponsors" ? "All Sponsors (Lifetime)" : key === "all" ? "All " + title : views[key];
  return (
    <div ref={grid} className="-m-4 flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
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
              key={[
                recordId(entry),
                (entry.contact ?? entry.company).revision,
                entry.deals.length,
                entry.contact ? 0 : entry.people.length,
              ].join(":")}
              entry={entry}
              repo={repo}
              onRefresh={refresh}
              onDenied={() => {
                version.current++;
                setData(undefined);
                setFailed(true);
              }}
              onDeleted={returnAfterDelete}
            />
          }
        />
      ) : (
        <>
          <h1 className="sr-only">{title}</h1>
          <div
            className="shrink-0 divide-y divide-border/70 border-b border-border/70 bg-background"
            data-directory-toolbar=""
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className={outline + " min-w-0 max-w-full"}
                    aria-label={"View: " + viewLabel(view)}
                  >
                    <span className="truncate">{viewLabel(view)}</span>
                    <IconChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-60">
                  <DropdownMenuLabel>Views</DropdownMenuLabel>
                  {Object.keys(views).map((key) => (
                    <DropdownMenuCheckboxItem
                      key={key}
                      checked={view === key}
                      onCheckedChange={() =>
                        change({
                          view: key === "all" ? null : key,
                          sort: null,
                          columns: null,
                          filter: null,
                          match: null,
                        })
                      }
                    >
                      {viewLabel(key)}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" className={outline}>
                    <IconAdjustmentsHorizontal aria-hidden />
                    View settings
                    <IconChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
                  </Button>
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
                  <DropdownMenuItem onSelect={() => change({ columns: null })}>
                    Reset columns
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      change({
                        filter: null,
                        match: null,
                        q: null,
                        company: null,
                        columns: null,
                        sort: null,
                      });
                    }}
                  >
                    Reset view
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                <DirectoryTransfer kind={kind} rows={rows} visible={visible} data={data} actions={actions} />
                <Button
                  size="sm"
                  className="h-7 gap-1.5 rounded-[8px] border-white/10 bg-[#286df3] px-2 text-sm font-[450] tracking-[-0.008em] text-white shadow-sm hover:bg-[#1f61e4]"
                  disabled={contacts && !data.contacts}
                  onClick={() => change({ record: "new" })}
                >
                  <IconPlus aria-hidden stroke={1.7} />
                  {contacts ? "New Contact" : "New Company"}
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <div className="flex h-7 items-center rounded-[8px] border px-1 focus-within:ring-1 focus-within:ring-ring">
                <IconSearch aria-hidden className="ml-1 size-4 text-muted-foreground" />
                <AddressInput
                  ref={searchInput}
                  type="search"
                  aria-label={searchLabel}
                  placeholder={searchLabel}
                  value={query}
                  onValueChange={(q) => change({ q })}
                  className="h-6 w-48 border-none px-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent [&::-webkit-search-cancel-button]:hidden"
                />
                {query && (
                  <MemberIconButton
                    label="Clear search"
                    icon={IconX}
                    size="icon-xs"
                    onClick={() => {
                      change({ q: null });
                      searchInput.current?.focus();
                    }}
                  />
                )}
              </div>
              <DirectorySort
                kind={kind}
                lifetime={lifetime}
                sorts={sorts}
                onChange={(next) => change({ sort: writeSort(next) })}
              />
              <span className="h-5 w-px bg-border/70" aria-hidden />
              <DirectoryFilters
                kind={kind}
                lifetime={lifetime}
                rules={rules}
                seasons={seasons}
                companies={companies}
                any={any}
                onChange={(next, matchAny) =>
                  change({
                    filter: next.length || lifetime ? JSON.stringify(next) : null,
                    match: matchAny && next.length > 1 ? "any" : null,
                  })
                }
              />
              {companyId !== "all" && (
                <CompanyPicker
                  filter
                  companies={companies}
                  value={companyId}
                  onChange={(id) => change({ company: id === "all" ? null : id })}
                />
              )}
            </div>
          </div>
          {rows.length ? (
            <Grid
              actions={actions}
              rows={rows}
              title={title}
              kind={kind}
              visible={visible}
              seasons={seasons}
              open={openRow}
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
