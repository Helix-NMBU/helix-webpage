import type { ReactNode } from "react";
import {
  IconAdjustmentsHorizontal,
  IconChevronDown,
  IconColumns2,
  IconColumns3,
  IconMenu2,
  IconPlus,
  IconRectangle,
  IconX,
  type TablerIcon,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@libs/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { cardFields, type CardField } from "./DealCard";
import { outline, RecordSort } from "./DirectoryControls";
import { PipelineFilters } from "./PipelineFilters";
import { defaultPipelineFilters, type PipelineFilterState } from "./pipeline-filters";
import { sortLabels, type PipelineSort } from "./pipeline-order";
import { stages, type DealStage, type OpportunityKind, type Season } from "./types";

type View = {
  filters: PipelineFilterState;
  seasonId: string;
  sorts: PipelineSort[];
  fields: readonly CardField[];
  collapsedCards: boolean;
  collapsedColumns: readonly DealStage[];
};

export const defaultView: View = {
  filters: defaultPipelineFilters,
  seasonId: "",
  sorts: [],
  fields: cardFields,
  collapsedCards: false,
  collapsedColumns: [],
};

function LayoutButtons({
  label,
  icons,
  collapsed,
  onChange,
}: {
  label: "cards" | "columns";
  icons: [TablerIcon, TablerIcon];
  collapsed: boolean | undefined;
  onChange: (collapsed: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label === "cards" ? "Card layout" : "Column layout"}
      className="flex items-center rounded-[9px] bg-muted p-0.5"
    >
      {icons.map((icon, i) => (
        <MemberIconButton
          key={i}
          size="icon-xs"
          icon={icon}
          label={i === 0 ? `Collapse ${label}` : `Expand ${label}`}
          aria-pressed={collapsed === (i === 0)}
          className="size-6 rounded-[7px] text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs focus-visible:ring-1 focus-visible:ring-primary [&_svg]:size-4 [&_svg]:stroke-[1.6]"
          onClick={() => onChange(i === 0)}
        />
      ))}
    </div>
  );
}

export function PipelineToolbar({
  view,
  change,
  kind,
  setKind,
  seasons,
  busy,
  canManage,
  canFilterMine,
  onCreate,
  transfer,
}: {
  view: View;
  change: (patch: Partial<View>) => void;
  kind: OpportunityKind;
  setKind: (kind: OpportunityKind) => void;
  seasons: Season[];
  busy: boolean;
  canManage: boolean;
  canFilterMine: boolean;
  transfer: ReactNode;
  onCreate: (trigger: HTMLButtonElement) => void;
}) {
  const { seasonId, fields, sorts, collapsedCards, collapsedColumns } = view;
  const season = seasons.find((s) => s.id === seasonId);
  const visibleFields = cardFields.filter((field) => kind === "deal" || field !== "In-kind value");
  return (
    <div className="shrink-0 divide-y divide-border/70 border-y border-border/70 bg-background">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className={outline}>
              {season ? season.code + " Pipeline" : "All seasons"}
              <IconChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuLabel>Pipeline views</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={seasonId} onValueChange={(seasonId) => change({ seasonId })}>
              <DropdownMenuRadioItem value="">All seasons</DropdownMenuRadioItem>
              {seasons.map((s) => (
                <DropdownMenuRadioItem key={s.id} value={s.id}>
                  {s.code} Pipeline
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className={outline}>
              <IconAdjustmentsHorizontal aria-hidden /> View settings{" "}
              <IconChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel>Expanded card fields</DropdownMenuLabel>
            {visibleFields.map((field) => (
              <DropdownMenuCheckboxItem
                key={field}
                checked={fields.includes(field)}
                onSelect={(e) => e.preventDefault()}
                disabled={
                  field !== "In-kind value" &&
                  fields.includes(field) &&
                  fields.filter((f) => f !== "In-kind value").length === 1
                }
                onCheckedChange={(checked) =>
                  change({
                    collapsedCards: false,
                    fields: checked ? [...fields, field] : fields.filter((f) => f !== field),
                  })
                }
              >
                {field}
              </DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => change(defaultView)}>Reset view</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {transfer}
          <Button
            size="sm"
            disabled={!canManage || busy}
            onClick={(e) => onCreate(e.currentTarget)}
            className="h-7 gap-1.5 rounded-[8px] border-white/10 bg-[#286df3] px-2 text-sm font-[450] tracking-[-0.008em] text-white shadow-sm hover:bg-[#1f61e4]"
          >
            <IconPlus aria-hidden stroke={1.7} />
            {kind === "deal" ? "New Deal" : "New Grant"}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
        <RecordSort
          fields={Object.keys(sortLabels) as PipelineSort["field"][]}
          sorts={sorts}
          nameOf={(field) => sortLabels[field]}
          renderField={(field) => sortLabels[field]}
          onChange={(sorts) => change({ sorts })}
        />
        <span className="h-5 w-px bg-border/70" aria-hidden />
        <Select value={kind} disabled={busy} onValueChange={(value) => setKind(value as OpportunityKind)}>
          <SelectTrigger
            aria-label="Filter by type"
            size="sm"
            className={outline + " data-[size=sm]:h-7 pl-0"}
          >
            <span className="border-r px-2">Type</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="deal">Deals</SelectItem>
            <SelectItem value="grant">Grants</SelectItem>
          </SelectContent>
        </Select>
        {season && (
          <div className="flex h-7 items-center divide-x rounded-[8px] border text-sm font-[450]">
            <span className="px-2">Season</span>
            <span className="px-2">is</span>
            <span className="px-2">
              <span className="rounded-md bg-lime-100 px-1.5 py-0.5 text-xs text-lime-900 dark:bg-lime-900 dark:text-lime-100">
                {season.code}
              </span>
            </span>
            <MemberIconButton
              label="Remove season filter"
              size="icon-xs"
              icon={IconX}
              onClick={() => change({ seasonId: "" })}
            />
          </div>
        )}
        <PipelineFilters
          kind={kind}
          filters={view.filters}
          onChange={(filters) => change({ filters })}
          canFilterMine={canFilterMine}
        />
        <div className="ml-auto flex gap-2">
          <LayoutButtons
            label="columns"
            icons={[IconColumns3, IconColumns2]}
            collapsed={
              collapsedColumns.length === 0
                ? false
                : collapsedColumns.length === stages.length
                  ? true
                  : undefined
            }
            onChange={(collapse) => change({ collapsedColumns: collapse ? stages : [] })}
          />
          <LayoutButtons
            label="cards"
            icons={[IconMenu2, IconRectangle]}
            collapsed={collapsedCards}
            onChange={(collapsedCards) => change({ collapsedCards })}
          />
        </div>
      </div>
    </div>
  );
}
