import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import type { Phase, StageProgress } from "./schedule";
import { stageName } from "./ScheduleGrid";

/** Each phase fills more of the hexagon on the way to the car. Tasks and projects have circles. */
const FILLS: Partial<Record<Phase, string>> = {
  prepare: "M7 7V3.5l3.03 1.75V7Z",
  production: "M7 3.5l3.03 1.75v3.5L7 10.5Z",
  assembly: "M7 7V3.5l3.03 1.75v3.5L7 10.5 3.97 8.75V7Z",
};
export const PHASE_COLORS: Record<Phase, string> = {
  concept: "var(--muted-foreground)", design: "var(--muted-foreground)", prepare: "#E8C130", production: "#E0762F", assembly: "#3B8EE0",
};
const MARKS = { blocked: { color: "#97A2B1", path: "M4.5 7h5" }, done: { color: "#616ACB", path: "m4.5 7.2 1.8 1.8 3.3-3.7" } };

/** The phase itself, or that it is blocked or done. */
export function PhaseIcon({ phase, className }: { phase: Phase | keyof typeof MARKS; className?: string }) {
  const mark = phase === "blocked" || phase === "done" ? MARKS[phase] : null;
  const fill = phase === "blocked" || phase === "done" ? undefined : FILLS[phase];
  return <svg viewBox="-1 -1 16 16" fill="none" aria-hidden="true" data-phase={phase} className={cn("size-4 shrink-0", className)} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
    style={{ color: mark ? mark.color : PHASE_COLORS[phase as Phase] }}>
    <path d="M7 1 12.2 4v6L7 13 1.8 10V4Z" stroke="currentColor" fill={mark ? "currentColor" : undefined} {...phase === "concept" && { strokeDasharray: "1.5 1.5", strokeLinecap: "butt" }} />
    {fill && <path d={fill} fill="currentColor" />}
    {mark && <path d={mark.path} className="stroke-background" />}
  </svg>;
}
export const phaseIcon = ({ stage, status }: Pick<StageProgress, "stage" | "status">) => status === "blocked" || status === "done" ? status : stage;

/** The phase a component is in. The name stays when the work is blocked. */
export function PhaseIndicator({ progress, className }: { progress: Pick<StageProgress, "stage" | "status" | "suggested">; className?: string }) {
  const { t, language } = useMemberLanguage();
  const state = progress.suggested ? "Suggested" : progress.status === "blocked" ? "Blocked" : null;
  return <span className="flex items-center gap-2 whitespace-nowrap"><PhaseIcon phase={phaseIcon(progress)} />
    <span className={className}>{stageName(progress.stage, language)}{state && <span className="text-muted-foreground"> · {t(state)}</span>}</span></span>;
}
