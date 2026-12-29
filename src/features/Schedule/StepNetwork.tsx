import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { TaskStatusIcon } from "../ProjectManagement/ProjectIndicators";
import { STATUS_LABELS } from "../ProjectManagement/types";
import type { NetworkLayout, Place } from "./network-layout";
import { isFinished, type StepDates } from "./plan";
import type { Step } from "./schedule";
import { Day, Slack } from "./Slack";

const WIDTH = 196, HEIGHT = 52, ACROSS = 40, DOWN = 14;
const left = ({ column }: Place) => column * (WIDTH + ACROSS);
const middle = ({ row }: Place) => row * (HEIGHT + DOWN) + HEIGHT / 2;

function path(from: Place, via: Place[], to: Place) {
  let line = `M${left(from) + WIDTH} ${middle(from)}`;
  let y = middle(from);
  for (const place of [...via, to]) {
    const x = left(place);
    const next = middle(place);
    line += `C${x - ACROSS / 2} ${y} ${x - ACROSS / 2} ${next} ${x} ${next}`;
    if (place !== to) line += `H${x + WIDTH}`;
    y = next;
  }
  return line;
}

/** The steps as boxes with links between them. The ones without slack to spare stand out. */
export function StepNetwork({ layout, steps, dates, componentId, componentName, onOpen }: {
  layout: NetworkLayout; steps: Map<string, Step>; dates: Map<string, StepDates>; componentId: string; componentName: (id: string) => string; onOpen: (step: Step) => void;
}) {
  const { t } = useMemberLanguage();
  const places = new Map(layout.nodes.map(node => [node.id, node]));
  const critical = (id: string) => steps.get(id)!.componentId === componentId && !!dates.get(id)?.critical;
  const links = layout.links.map(link => ({ ...link, critical: critical(link.from) && critical(link.to) })).sort((a, b) => Number(a.critical) - Number(b.critical));
  const width = layout.columns * (WIDTH + ACROSS) - ACROSS, height = layout.rows * (HEIGHT + DOWN) - DOWN;
  return <div role="group" aria-label={t("Activity network")} className="-mx-1 overflow-x-auto p-1">
    <div className="relative" style={{ width, height }}>
      <svg aria-hidden="true" width={width} height={height} className="absolute inset-0" fill="none">
        {links.map(link => {
          const to = places.get(link.to)!;
          return <g key={`${link.from}-${link.to}`} className={link.critical ? "stroke-foreground/70" : "stroke-foreground/20"} strokeWidth={1.5}>
            <path d={path(places.get(link.from)!, link.via, to)} />
            <path d={`m${left(to) - 6} ${middle(to) - 4} 5 4 -5 4`} strokeLinecap="round" strokeLinejoin="round" />
          </g>;
        })}
      </svg>
      {layout.nodes.map(node => {
        const step = steps.get(node.id)!;
        const own = step.componentId === componentId;
        const planned = dates.get(node.id);
        return <button key={node.id} type="button" title={step.title} onClick={() => onOpen(step)} style={{ left: left(node), top: middle(node) - HEIGHT / 2, width: WIDTH, height: HEIGHT }}
          className={cn("absolute flex flex-col justify-center gap-0.5 rounded-md border bg-background px-2.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
            critical(node.id) && "border-foreground/50", !own && "border-dashed text-muted-foreground")}>
          <span className="flex w-full items-center gap-1.5 text-sm font-medium"><TaskStatusIcon status={step.suggested ? "backlog" : step.status} /><span className="truncate">{step.title}</span></span>
          <span className="flex w-full justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            {!own ? <span className="truncate">{componentName(step.componentId)}</span> : isFinished(step.status) || !planned ? <span>{t(STATUS_LABELS[step.status])}</span>
              : <><span className="whitespace-nowrap"><Day date={planned.start} />{planned.finish !== planned.start && <> – <Day date={planned.finish} /></>}</span><Slack days={planned.slack} /></>}
          </span>
        </button>;
      })}
    </div>
  </div>;
}
