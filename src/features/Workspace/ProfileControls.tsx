import { useState } from "react";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import {
  IconAdjustmentsHorizontal,
  IconFilter2,
  IconSortAscending,
  IconSortDescending,
  IconX,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@libs/components/ui/popover";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from "@libs/components/ui/command";
import { Checkbox } from "@libs/components/ui/checkbox";
import { Input } from "@libs/components/ui/input";
import { Choice } from "../ProjectManagement/TaskFields";
import { fieldNames, properties, projectProperties, type Fields, type Field } from "./profile-view";

export type Change = (key: string, value?: string) => void;
type Controls = { fields: Fields; projects: boolean; params: URLSearchParams; change: Change };
export const circle =
  "size-7 rounded-full bg-card text-muted-foreground hover:text-foreground aria-expanded:bg-muted";
export const pill =
  "h-7 rounded-full border bg-card px-2.5 text-xs text-muted-foreground aria-pressed:bg-accent aria-pressed:text-foreground aria-[current=page]:bg-accent aria-[current=page]:text-foreground aria-[current=page]:border-foreground/25";
const filters = (projects: boolean): Field[] =>
  projects ? ["status", "priority", "search"] : (Object.keys(fieldNames) as Field[]);

export function FilterChips({ fields, projects, params, change }: Controls) {
  const active = filters(projects).filter((key) => params.get(key));
  if (!active.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 px-3 pb-2">
      {active.map((key) => (
        <Button
          key={key}
          variant="outline"
          size="sm"
          className="h-6 max-w-full rounded-full text-xs"
          aria-label={"Clear " + fieldNames[key] + " filter"}
          onClick={() => change(key)}
        >
          <span className="truncate">
            {fieldNames[key]} is{" "}
            {fields[key].find((item) => item.value === params.get(key))?.label ?? params.get(key)}
          </span>
          <IconX aria-hidden className="size-3" />
        </Button>
      ))}
    </div>
  );
}

export function ProfileControls({
  fields,
  projects,
  params,
  change,
  columns,
}: { columns: string[] } & Controls) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Field>();
  const board = !projects && params.get("view") === "board";
  const options = projects ? projectProperties : properties;
  const sorting = projects
    ? ["Name", "Priority", "Target date", "Issues", "Status"]
    : ["Updated", "Created", "Priority", "Due date", "Title"];
  const grouping = ["status", "priority", "project", "category", "milestone", "creator", "none"];
  function toggle(next: boolean) {
    setCategory(undefined);
    setOpen(next);
  }
  useShortcut("f", () => toggle(true), { description: "Add filter" });
  const field = (key: string, label: string, values: string[], fallback: string) => (
    <div className="flex items-center justify-between gap-2">
      <label className="shrink-0 text-muted-foreground" htmlFor={"profile-" + key}>
        {label}
      </label>
      <div className="flex items-center gap-1">
        {key === "sort" && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Direction"
            onClick={() => change("reverse", params.has("reverse") ? undefined : "1")}
          >
            {params.has("reverse") ? <IconSortAscending /> : <IconSortDescending />}
          </Button>
        )}
        <Choice
          id={"profile-" + key}
          value={params.get(key) ?? fallback}
          onChange={(value) => change(key, value)}
          options={values.map((value) => ({
            value,
            label: value === "none" ? "No grouping" : (fieldNames[value as Field] ?? value),
          }))}
        />
      </div>
    </div>
  );
  return (
    <>
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="icon-sm"
            className={circle}
            title="Add filter (F)"
            aria-label="Add filter"
          >
            <IconFilter2 />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 p-1">
          {category === "search" ? (
            <Input
              autoFocus
              aria-label="Filter title"
              placeholder="Filter title…"
              value={params.get("search") ?? ""}
              onChange={(event) => change("search", event.target.value || undefined)}
            />
          ) : (
            <Command key={category ?? "filter"}>
              <CommandInput
                autoFocus
                placeholder={category ? "Filter…" : "Add Filter…"}
                aria-label={category ? "Filter" : "Add Filter"}
              />
              <CommandList>
                <CommandEmpty>No results</CommandEmpty>
                {category
                  ? fields[category].map((item) => (
                      <CommandItem
                        key={item.value}
                        value={item.value}
                        keywords={[item.label]}
                        onSelect={() => {
                          change(category, item.value);
                          toggle(false);
                        }}
                      >
                        {item.label}
                      </CommandItem>
                    ))
                  : filters(projects).map((key) => (
                      <CommandItem key={key} onSelect={() => setCategory(key)}>
                        {fieldNames[key]}
                      </CommandItem>
                    ))}
              </CommandList>
            </Command>
          )}
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Display options"
            title="Display options"
            className={circle}
          >
            <IconAdjustmentsHorizontal />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="max-h-[75svh] w-[302px] space-y-3 overflow-y-auto text-xs [&_[data-slot=select-trigger]]:h-7 [&_[data-slot=select-trigger]]:text-xs"
        >
          {!projects && (
            <div className="flex gap-2">
              {["list", "board"].map((view) => (
                <Button
                  key={view}
                  variant="outline"
                  size="sm"
                  className={pill + " flex-1 capitalize"}
                  aria-pressed={view === (board ? "board" : "list")}
                  onClick={() => change("view", view)}
                >
                  {view === "list" ? "List" : "Board"}
                </Button>
              ))}
            </div>
          )}
          {!projects && !board && (
            <>
              {field("group", "Grouping", grouping, "status")}
              {field(
                "subgroup",
                "Sub-grouping",
                grouping.filter((v) => v === "none" || v !== (params.get("group") ?? "status")),
                "none",
              )}
            </>
          )}
          {field("sort", "Ordering", sorting, sorting[0])}
          {!projects && (
            <>
              <label className="flex items-center justify-between">
                Show completed issues
                <Checkbox
                  checked={params.get("completed") !== "hide"}
                  onCheckedChange={(on) => change("completed", on ? undefined : "hide")}
                />
              </label>
              {!board && (
                <label className="flex items-center justify-between">
                  Show empty groups
                  <Checkbox
                    checked={params.has("empty")}
                    onCheckedChange={(on) => change("empty", on ? "1" : undefined)}
                  />
                </label>
              )}
            </>
          )}
          <div className="space-y-2 border-t pt-3">
            <p className="text-muted-foreground">Display properties</p>
            <div className="flex flex-wrap gap-1">
              {options
                .filter(
                  (name) =>
                    !board || ["Priority", "Assignee", "Project", "Milestone", "Due date"].includes(name),
                )
                .map((name) => (
                  <Button
                    key={name}
                    className={pill}
                    variant="outline"
                    size="sm"
                    aria-pressed={columns.includes(name)}
                    onClick={() =>
                      change("columns", options.filter((v) => columns.includes(v) !== (v === name)).join(","))
                    }
                  >
                    {name}
                  </Button>
                ))}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
