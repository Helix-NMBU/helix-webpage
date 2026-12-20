import type { ComponentProps } from "react";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { PriorityGlyph } from "../ProjectManagement/PriorityGlyph";
import { Choice, Field } from "../ProjectManagement/TaskFields";
import { defaultProjectGrouping, PROJECT_COLUMNS, type ProjectView } from "./project-view";
import type { WorkspaceDirectory } from "./types";

export function ProjectViewMenu({ data, options, onChange, onReset, hideDepartmentFilter = false }: {
  data: WorkspaceDirectory; options: ProjectView;
  onChange: (key: string, value: string) => void; onReset: () => void;
  hideDepartmentFilter?: boolean;
}) {
  const { t: uiText } = useMemberLanguage();
  const active = (!hideDepartmentFilter && options.department !== "all")
    || options.lead !== "all"
    || options.priority !== "all"
    || options.completion !== "all"
    || options.group !== defaultProjectGrouping(options.view)
    || (options.view === "timeline" && options.scale !== "year");
  function field(key: "department" | "lead" | "priority" | "group" | "sort", label: string, choices: ComponentProps<typeof Choice>["options"]) {
    const id = `project-filter-${key}`;
    return (
      <Field id={id} label={uiText(label)}>
        <Choice id={id} value={options[key]} onChange={value => onChange(key, value)} options={choices} />
      </Field>
    );
  }
  return <Popover><PopoverTrigger asChild><Button type="button" variant="outline" size="icon-sm" className="relative shrink-0 rounded-full" aria-label={uiText("Project filters and view")} title={uiText("Project filters and view")}>
    <IconAdjustmentsHorizontal aria-hidden="true" className="size-4" />
    {active && <span aria-label={uiText("Filters active")} className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" />}
  </Button></PopoverTrigger><PopoverContent align="end" className="max-h-[min(80svh,45rem)] w-80 max-w-[calc(100vw-2rem)] space-y-5 overflow-y-auto">
    <div className="space-y-3 [&>div]:grid [&>div]:grid-cols-[5.5rem_minmax(0,1fr)] [&>div]:items-center [&>div]:gap-3 [&>div]:space-y-0 [&_label]:text-xs [&_label]:text-muted-foreground">
      {!hideDepartmentFilter && field("department", "Department", [
        { value: "all", label: uiText("All departments") },
        ...data.departments.map(item => ({ value: item.id, label: item.name })),
      ])}
      {field("lead", "Lead", [
        { value: "all", label: uiText("All Leads") },
        { value: "none", label: uiText("No Lead") },
        ...data.members.map(item => ({ value: item.id, label: item.name })),
      ])}
      {field("priority", "Priority", [
        { value: "all", label: uiText("All priorities") },
        ...(["urgent", "high", "normal", "low", "none"] as const).map(value => ({
          value,
          icon: <PriorityGlyph priority={value} />,
          label: uiText(value === "normal" ? "Medium" : value === "none" ? "No priority" : value[0].toUpperCase() + value.slice(1)),
        })),
      ])}
      {field("group", "Grouping", [
        { value: "status", label: uiText("Status") },
        { value: "priority", label: uiText("Priority") },
        ...(options.view === "board" ? [] : [
        { value: "none", label: uiText("No grouping") },
        { value: "department", label: uiText("Department") },
        { value: "lead", label: uiText("Lead") },
        ]),
      ])}
      {field("sort", "Ordering", [
        { value: "deadline", label: uiText("Target date") },
        { value: "start", label: uiText("Start date") },
        { value: "name", label: uiText("Name") },
        { value: "priority", label: uiText("Priority") },
        { value: "progress", label: uiText("Progress") },
      ])}
    </div>
    {options.view === "list" && <div className="space-y-3 border-t pt-4"><p className="text-sm font-medium">{uiText("Display properties")}</p><div role="group" aria-label={uiText("Project display properties")} className="flex flex-wrap gap-2">{PROJECT_COLUMNS.map(([key, label]) => <Button key={key} className="rounded-full" size="sm" variant={options.columns.includes(key) ? "secondary" : "outline"} aria-pressed={options.columns.includes(key)} onClick={() => onChange("columns", PROJECT_COLUMNS.map(([item]) => item).filter(item => item === key ? !options.columns.includes(item) : options.columns.includes(item)).join(","))}>{uiText(label)}</Button>)}</div></div>}
    <Button variant="ghost" className="w-full border-t" onClick={onReset}>{uiText("Reset view settings")}</Button>
  </PopoverContent></Popover>;
}
