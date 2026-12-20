import { useState, type ComponentProps } from "react";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import {
  IconAdjustmentsHorizontal,
  IconAntennaBars5,
  IconArrowDown,
  IconArrowLeft,
  IconArrowUp,
  IconBuilding,
  IconCalendar,
  IconCheck,
  IconChevronRight,
  IconCircleCheck,
  IconCircleDotted,
  IconFilter2,
  IconLayoutGridFilled,
  IconMenu2,
  IconTimeline,
  IconUser,
  type TablerIcon,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from "@libs/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { PriorityGlyph } from "../ProjectManagement/PriorityGlyph";
import { priorities, TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { Choice, Field } from "../ProjectManagement/TaskFields";
import { STATUS_LABELS, TASK_STATUSES } from "../ProjectManagement/types";
import {
  defaultProjectGrouping,
  PROJECT_COLUMNS,
  PROJECT_COMPLETION_OPTIONS,
  PROJECT_LAYOUTS,
  PROJECT_ORDER,
  type ProjectView,
} from "./project-view";
import type { WorkspaceDirectory } from "./types";

type Choices = ComponentProps<typeof Choice>["options"];
type FilterKey = "department" | "lead" | "priority" | "completion" | "status" | "due";
type Filter = { key: FilterKey; label: string; icon: TablerIcon; choices: Choices };
const layoutIcons = { list: IconMenu2, board: IconLayoutGridFilled, timeline: IconTimeline };

export function ProjectViewMenu({
  data,
  options,
  onChange,
  onReset,
  hideDepartmentFilter,
}: {
  data: WorkspaceDirectory;
  options: ProjectView;
  onChange: (key: string, value: string) => void;
  onReset: (section: "filters" | "display") => void;
  hideDepartmentFilter: boolean;
}) {
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<FilterKey>();
  function toggle(next: boolean) {
    setCategory(undefined);
    setOpen(next);
  }
  useShortcut("f", () => toggle(true), { description: t("Filter projects") });

  const completion = PROJECT_COMPLETION_OPTIONS.map(({ value, label }) => ({ value, label: t(label) }));
  const filters: Filter[] = [
    {
      key: "status",
      label: t("Status"),
      icon: IconCircleDotted,
      choices: [
        { value: "all", label: t("All statuses") },
        ...TASK_STATUSES.map((value) => ({
          value,
          icon: <TaskStatusIcon status={value} />,
          label: t(STATUS_LABELS[value]),
        })),
      ],
    },
    {
      key: "priority",
      label: t("Priority"),
      icon: IconAntennaBars5,
      choices: [
        { value: "all", label: t("All priorities") },
        ...priorities.map(({ value, label }) => ({
          value,
          icon: <PriorityGlyph priority={value} />,
          label: t(label),
        })),
      ],
    },
    {
      key: "department",
      label: t("Department"),
      icon: IconBuilding,
      choices: [
        { value: "all", label: t("All departments") },
        ...data.departments.map((item) => ({ value: item.id, label: item.name })),
      ],
    },
    {
      key: "lead",
      label: t("Lead"),
      icon: IconUser,
      choices: [
        { value: "all", label: t("All Leads") },
        { value: "none", label: t("No Lead") },
        ...data.members.map((item) => ({ value: item.id, label: item.name })),
      ],
    },
    {
      key: "due",
      label: t("Target date"),
      icon: IconCalendar,
      choices: [
        { value: "all", label: t("Any date") },
        { value: "overdue", label: t("Overdue") },
        { value: "week", label: t("Due within 7 days") },
        { value: "none", label: t("No target date") },
      ],
    },
    { key: "completion", label: t("Completion"), icon: IconCircleCheck, choices: completion },
  ];
  const available = filters.filter(({ key }) => !hideDepartmentFilter || key !== "department");
  const filtered = available.some(({ key }) => options[key] !== "all");
  const current = available.find(({ key }) => key === category);
  const customized =
    options.view !== "list" ||
    options.group !== defaultProjectGrouping(options.view) ||
    options.sort !== "deadline" ||
    options.descending ||
    PROJECT_COLUMNS.some(([key]) => options.columns.includes(key) !== (key !== "start"));

  function field(key: "group" | "sort" | "completion", label: string, choices: Choices) {
    const id = `project-filter-${key}`;
    return (
      <Field id={id} label={t(label)}>
        {key === "sort" && (
          <MemberIconButton
            size="icon-xs"
            icon={options.descending ? IconArrowDown : IconArrowUp}
            label={options.descending ? "Sort ascending" : "Sort descending"}
            onClick={() => onChange("direction", options.descending ? "asc" : "desc")}
          />
        )}
        <Choice id={id} value={options[key]} onChange={(value) => onChange(key, value)} options={choices} />
      </Field>
    );
  }

  return (
    <>
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger asChild>
          <MemberIconButton
            label="Filter projects"
            icon={IconFilter2}
            aria-keyshortcuts="F"
            aria-description={filtered ? t("Filters active") : undefined}
            data-active={filtered}
          />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          alignOffset={-68}
          collisionPadding={10}
          aria-label={t("Filter projects")}
          className={`max-h-[80svh] gap-0 overflow-y-auto p-0 ${current ? "w-64" : "w-46"}`}
        >
          <Command key={current?.key ?? "filters"} className="project-filter">
            <div className="flex items-center border-b px-3">
              {current && (
                <MemberIconButton
                  size="icon-xs"
                  icon={IconArrowLeft}
                  label="Back to filters"
                  className="-ml-2 mr-1"
                  onClick={() => setCategory(undefined)}
                />
              )}
              <CommandInput
                autoFocus
                placeholder={current?.label ?? t("Add filter…")}
                aria-label={current?.label ?? t("Add filter…")}
              />
              {!current && (
                <kbd aria-hidden="true" className="rounded border px-1 text-xs text-muted-foreground">
                  F
                </kbd>
              )}
            </div>
            <CommandList className="p-1.5">
              <CommandEmpty>{t("No results found.")}</CommandEmpty>
              {current
                ? current.choices.map(({ value, label, icon }) => (
                    <CommandItem
                      key={value}
                      value={value}
                      keywords={[label]}
                      onSelect={() => {
                        onChange(current.key, value);
                        toggle(false);
                      }}
                    >
                      {icon}
                      <span className="truncate">{label}</span>
                      {options[current.key] === value && (
                        <IconCheck className="ml-auto" aria-label={t("Selected")} />
                      )}
                    </CommandItem>
                  ))
                : available.map(({ key, label, icon: Icon }) => (
                    <CommandItem key={key} value={label} onSelect={() => setCategory(key)}>
                      <Icon aria-hidden="true" />
                      {label}
                      <IconChevronRight
                        aria-hidden="true"
                        className={`ml-auto size-3! ${options[key] !== "all" ? "text-primary" : "opacity-60"}`}
                      />
                    </CommandItem>
                  ))}
            </CommandList>
          </Command>
          {filtered && !current && (
            <div className="border-t p-1 text-right">
              <Button size="xs" variant="ghost" onClick={() => onReset("filters")}>
                {t("Reset filters")}
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger asChild>
          <MemberIconButton
            label="Project display settings"
            icon={IconAdjustmentsHorizontal}
            data-active={customized}
          />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          aria-label={t("Project display settings")}
          className="project-display max-h-[80svh] w-[332px] gap-0 overflow-y-auto p-0 text-xs"
        >
          <div role="group" aria-label={t("Project layout")} className="grid grid-cols-3 gap-1.5 px-2.5 pt-4 pb-5">
            {(Object.keys(layoutIcons) as ProjectView["view"][]).map((value) => {
              const Icon = layoutIcons[value];
              return (
                <Button
                  key={value}
                  size="xs"
                  variant="secondary"
                  aria-pressed={value === options.view}
                  className="h-7"
                  onClick={() => onChange("view", value)}
                >
                  <Icon aria-hidden="true" className="size-4!" />
                  {t(PROJECT_LAYOUTS[value])}
                </Button>
              );
            })}
          </div>
          <div className="project-settings grid gap-2 px-4 pb-3">
            {field("group", "Grouping", [
              ...(options.view === "board" ? [] : [{ value: "none", label: t("No grouping") }]),
              { value: "status", label: t("Status") },
              { value: "priority", label: t("Priority") },
              { value: "department", label: t("Department") },
              { value: "lead", label: t("Lead") },
            ])}
            {field(
              "sort",
              "Ordering",
              PROJECT_ORDER.map(([value, label]) => ({ value, label: t(label) })),
            )}
          </div>
          <div className="project-settings border-t px-4 py-3">
            {field("completion", "Project completion", completion)}
          </div>
          {options.view !== "timeline" && (
            <div className="space-y-2.5 border-t px-4 pt-4 pb-3">
              <p className="font-medium">{t(options.view === "list" ? "List options" : "Board options")}</p>
              <p className="text-muted-foreground">{t("Display properties")}</p>
              <div role="group" aria-label={t("Project display properties")} className="flex flex-wrap gap-1">
                {PROJECT_COLUMNS.map(([key, label]) => {
                  const selected = options.columns.includes(key);
                  return (
                    <Button
                      key={key}
                      size="xs"
                      variant="secondary"
                      aria-pressed={selected}
                      onClick={() => onChange("columns", key)}
                    >
                      {t(label)}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex justify-end border-t px-2 py-1">
            <Button
              variant="ghost"
              size="xs"
              aria-label={t("Reset view settings")}
              onClick={() => onReset("display")}
            >
              {t("Reset")}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
