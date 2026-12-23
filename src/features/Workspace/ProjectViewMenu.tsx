import type { ComponentProps } from "react";
import { DirectoryDisplayMenu, DirectoryFilterMenu, type DirectoryFilter } from "./DirectoryViewControls";
import {
  IconAntennaBars5,
  IconArrowDown,
  IconArrowUp,
  IconBuilding,
  IconCalendar,
  IconCircleCheck,
  IconCircleDotted,
  IconLayoutGridFilled,
  IconMenu2,
  IconTimeline,
  IconUser,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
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
  const completion = PROJECT_COMPLETION_OPTIONS.map(({ value, label }) => ({ value, label: t(label) }));
  const filters: DirectoryFilter<FilterKey>[] = [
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
      <DirectoryFilterMenu<FilterKey>
        label="Filter projects"
        filters={available}
        options={options}
        onChange={onChange}
        onReset={() => onReset("filters")}
      />
      <DirectoryDisplayMenu label="Project display settings" customized={customized} onReset={() => onReset("display")}>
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
      </DirectoryDisplayMenu>
    </>
  );
}
