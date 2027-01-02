import { useId } from "react";
import { IconPlus } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { dashed } from "./DirectoryControls";
import { Label } from "@libs/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import { confidenceLabels, dealConfidences, unsetConfidenceLabel } from "./confidence";
import { sponsorLevelLabels, sponsorLevels, type OpportunityKind } from "./types";
import { activePipelineFilterCount, defaultPipelineFilters, type PipelineFilterState } from "./pipeline-filters";

export function PipelineFilters({kind,filters,onChange,canFilterMine}: {
  kind: OpportunityKind;
  filters: PipelineFilterState;
  onChange: (filters: PipelineFilterState) => void;
  canFilterMine: boolean;
}) {
  const id = useId();
  const count = activePipelineFilterCount(filters,kind);
  return <Popover>
    <span className="relative inline-flex">
      <PopoverTrigger asChild><MemberIconButton label="Pipeline filters" icon={IconPlus} size="icon-xs" variant="outline" className={dashed+" size-7 p-0 [&_svg]:size-4"} /></PopoverTrigger>
      {count > 0 && <span className="pointer-events-none absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-primary text-[10px] text-primary-foreground" aria-label={`${count} active filters`}>{count}</span>}
    </span>
    <PopoverContent align="start" className="max-h-[min(80svh,var(--radix-popover-content-available-height))] w-72 overflow-y-auto overscroll-contain">
      <h2 className="font-medium">Filter pipeline</h2>
      <div className="space-y-2"><Label htmlFor={`${id}-confidence`}>Confidence</Label>
        <Select value={filters.confidence} onValueChange={value=>onChange({...filters,confidence:value as PipelineFilterState["confidence"]})}>
          <SelectTrigger id={`${id}-confidence`} aria-label="Filter by confidence" className="w-full"><SelectValue/></SelectTrigger>
          <SelectContent><SelectItem value="all">All confidence levels</SelectItem>{dealConfidences.map(value=><SelectItem key={value} value={value}>{confidenceLabels[value]}</SelectItem>)}<SelectItem value="unset">{unsetConfidenceLabel}</SelectItem></SelectContent>
        </Select>
      </div>
      {kind === "deal" && <div className="space-y-2"><Label htmlFor={`${id}-sponsor`}>Sponsor level</Label>
        <Select value={filters.sponsorLevel} onValueChange={value=>onChange({...filters,sponsorLevel:value})}>
          <SelectTrigger id={`${id}-sponsor`} aria-label="Filter by sponsor level" className="w-full"><SelectValue/></SelectTrigger>
          <SelectContent><SelectItem value="all">All sponsor levels</SelectItem>{sponsorLevels.map(value=><SelectItem key={value} value={value}>{sponsorLevelLabels[value]}</SelectItem>)}<SelectItem value="unset">Not set</SelectItem></SelectContent>
        </Select>
      </div>}
      <div className="space-y-2"><Label htmlFor={`${id}-assignment`}>Assignment</Label>
        <Select value={filters.assignment} onValueChange={value=>onChange({...filters,assignment:value as PipelineFilterState["assignment"]})}>
          <SelectTrigger id={`${id}-assignment`} aria-label="Filter by assignment" className="w-full"><SelectValue/></SelectTrigger>
          <SelectContent><SelectItem value="all">All assignments</SelectItem><SelectItem value="mine" disabled={!canFilterMine}>Assigned to me</SelectItem><SelectItem value="unassigned">Unassigned</SelectItem></SelectContent>
        </Select>
      </div>
      <Button type="button" variant="ghost" size="sm" disabled={!count} onClick={()=>onChange({...defaultPipelineFilters})}>Clear filters</Button>
    </PopoverContent>
  </Popover>;
}
