import { DirectoryHeader } from "../MemberPlatform/DirectoryHeader";
import { useState, type ReactNode, type Ref } from "react";
import { IconX } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Table, TableBody, TableCell, TableRow } from "@libs/components/ui/table";
import { useMemberSessionState } from "../MemberPlatform/member-session-state";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { ListGroup } from "../ProjectManagement/ListGroup";
import { Choice, Field } from "../ProjectManagement/TaskFields";
import { TaskLayoutSwitch } from "../ProjectManagement/TaskLayoutSwitch";
import { Search } from "./DirectoryComponents";
import {
  DirectoryDisplayMenu,
  DirectoryFilterMenu,
  type DirectoryFilter,
} from "./DirectoryViewControls";
import "./people-directory.css";

type Filter<Row> = DirectoryFilter & { value: (row: Row) => string | readonly string[] };

type Props<Row> = {
  title: string;
  labels: { all: string; search: string; filter: string; display: string };
  headingRef?: Ref<HTMLHeadingElement>;
  action?: ReactNode;
  rows: Row[];
  filters: Filter<Row>[];
  initialFilters?: Record<string, string>;
  matches: (row: Row, query: string) => boolean;
  columns: ReactNode;
  columnCount?: number;
  renderRow: (row: Row) => ReactNode;
  empty: ReactNode;
  children?: ReactNode;
  /** Another layout of the same rows. The board has its own columns, so grouping does not apply to it. */
  board?: { active: boolean; onChange: (active: boolean) => void; render: (rows: Row[]) => ReactNode };
};

/**
 * A searchable, filterable and groupable table of records. Callers own the rows, columns and sorting.
 * Search, filters and grouping are kept per title while the member stays signed in.
 */
export function RecordDirectory<Row>({
  title,
  labels,
  headingRef,
  action,
  rows,
  filters,
  initialFilters = {},
  matches,
  columns,
  columnCount = 5,
  renderRow,
  empty,
  children,
  board,
}: Props<Row>) {
  const { t } = useMemberLanguage();
  const [search, setSearch] = useMemberSessionState(`${title}:search`, "");
  // Only the member's own choices are kept, so a default such as the season can still move on.
  const [chosen, setChosen] = useMemberSessionState<Record<string, string>>(`${title}:filters`, {});
  const [group, setGroup] = useMemberSessionState(`${title}:group`, "none");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const options = Object.fromEntries(filters.map(({ key, choices }) => {
    const value = chosen[key] ?? initialFilters[key] ?? "all";
    return [key, choices.some((choice) => choice.value === value) ? value : "all"];
  }));
  const active = filters.filter(({ key }) => options[key] !== "all");
  const query = search.trim().toLowerCase();
  const filtered = rows.filter(
    (row) =>
      active.every((filter) => [filter.value(row)].flat().includes(options[filter.key])) && (!query || matches(row, query)),
  );
  const grouping = filters.find((filter) => filter.key === group);
  const groups = new Map<string, Row[]>();
  for (const row of filtered) {
    for (const key of [grouping?.value(row) ?? "all"].flat()) {
      const entries = groups.get(key);
      if (entries) entries.push(row);
      else groups.set(key, [row]);
    }
  }
  const disclosure = {
    isOpen: (id: string) => !collapsed.includes(id),
    toggle: (id: string) =>
      setCollapsed((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id])),
  };
  function changeGrouping(value: string) {
    setGroup(value);
    setCollapsed([]);
  }
  function changeFilter(key: string, value: string) {
    setChosen({ ...chosen, [key]: value });
  }
  function clearFilters() {
    setChosen(Object.fromEntries(filters.map(({ key }) => [key, "all"])));
  }

  return (
    <section aria-label={t(title)} className="people-directory project-directory @container">
      <DirectoryHeader title={t(title)} count={filtered.length} headingRef={headingRef}>
        {action}
      </DirectoryHeader>
      <div className="people-directory-toolbar project-toolbar shrink-0 flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={!active.length}
          className="h-7 rounded-full px-3 text-muted-foreground aria-pressed:bg-secondary aria-pressed:text-foreground"
          onClick={clearFilters}
        >
          {t(labels.all)}
        </Button>
        {active.map(({ key, choices, label }) => {
          const value = choices.find((choice) => choice.value === options[key])?.label ?? label;
          return (
            <Button
              key={key}
              variant="secondary"
              size="sm"
              className="h-7 max-w-48 rounded-full"
              aria-label={t("Remove filter for {value}", { value })}
              onClick={() => changeFilter(key, "all")}
            >
              <span className="truncate">{value}</span>
              <IconX aria-hidden="true" />
            </Button>
          );
        })}
        <div className="project-actions ml-auto flex items-center gap-1.5">
          <div className="w-44">
            <Search
              outside
              label={t(labels.search)}
              value={search}
              onChange={setSearch}
            />
          </div>
          <DirectoryFilterMenu
            label={labels.filter}
            filters={filters}
            options={options}
            onChange={changeFilter}
            onReset={clearFilters}
            alignOffset={-34}
          />
          <DirectoryDisplayMenu
            label={labels.display}
            customized={!!grouping || !!board?.active}
            onReset={() => {
              changeGrouping("none");
              board?.onChange(false);
            }}
          >
            {board && (
              <div className="px-4 pt-3">
                <TaskLayoutSwitch
                  label="Layout"
                  value={board.active ? "board" : "list"}
                  onChange={(value) => board.onChange(value === "board")}
                />
              </div>
            )}
            <div className="project-settings grid gap-2 px-4 py-3">
              <Field id="record-group" label={t("Grouping")}>
                <Choice
                  id="record-group"
                  value={board?.active ? "none" : group}
                  disabled={board?.active}
                  onChange={changeGrouping}
                  options={[
                    { value: "none", label: t("No grouping") },
                    ...filters.map(({ key, label }) => ({ value: key, label })),
                  ]}
                />
              </Field>
            </div>
          </DirectoryDisplayMenu>
        </div>
      </div>
      {board?.active ? board.render(filtered) : <Table aria-label={t(title)} className="projects-table min-w-0!" data-grouped={!!grouping}>
        {columns}
        {!filtered.length && <TableBody>{empty}</TableBody>}
        {!grouping
          ? filtered.length > 0 && <TableBody>{filtered.map(renderRow)}</TableBody>
          : grouping.choices.map(({ value, label }) => {
              const entries = groups.get(value);
              if (!entries) return null;
              return (
                <TableBody key={value}>
                  <TableRow className="project-group-row">
                    <TableCell colSpan={columnCount}>
                      <div className="flex items-center rounded-lg bg-sidebar pr-1 transition-colors hover:bg-muted dark:bg-card">
                        <ListGroup variant="bar" id={value} groups={disclosure} count={entries.length}>
                          <span className="truncate">{label}</span>
                        </ListGroup>
                      </div>
                    </TableCell>
                  </TableRow>
                  {disclosure.isOpen(value) && entries.map(renderRow)}
                </TableBody>
              );
            })}
      </Table>}
      {children}
    </section>
  );
}
