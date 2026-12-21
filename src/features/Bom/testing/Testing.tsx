import { IconChevronRight, IconRefresh } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Skeleton } from "@libs/components/ui/skeleton";
import { MemberIconButton } from "../../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { ProjectLink, useRestoreProjectFocus } from "../../Workspace/ProjectLink";
import { useWorkspace } from "../../Workspace/WorkspaceContext";
import { canManageVehicleCatalog } from "../../VehicleCatalog/access";
import { canBrowseProjectBom } from "../access";
import { revisionLabel } from "../model";
import { testingRepository } from "../repository";
import { useBuildHistory, type HistoryProps } from "../useBuildHistory";
import type { TestView } from "./model";
import { TestDialog } from "./TestDialog";

const source = {
  repository: testingRepository,
  recorded: (view: TestView, id: string) => view.eventIds.includes(id),
  saveError: "Could not save test history",
  loadError: "Could not load test history",
};

export function Testing(props: HistoryProps) {
  const { bom, buildId, reloadBom } = props;
  const { language, t } = useMemberLanguage();
  const directory = useWorkspace()?.data;
  const { view, stale, busy, obsolete, run } = useBuildHistory(props, source, directory);
  const heading = useRestoreProjectFocus(busy || !view);
  const refresh = () => void run();
  if (!view) return busy ? <Skeleton className="h-32" /> :
    <Button variant="outline" onClick={obsolete ? reloadBom : refresh}>{t("Try again")}</Button>;
  if (!directory || view.viewerId !== bom.viewerId || view.viewerId !== directory.viewerId ||
      view.season !== bom.season || view.season !== directory.season) {
    return <Button variant="outline" onClick={reloadBom}>{t("Reload saved version")}</Button>;
  }
  const reload = view.version !== bom.version ? reloadBom : stale ? refresh : undefined;
  const edit = view.canEdit && bom.canManage && !bom.closed && canManageVehicleCatalog(directory);
  const tasks = reload || busy || (view.canEdit && !edit) ? [] :
    view.tasks.filter(task => canBrowseProjectBom(directory, task.projectId));
  const controls = { view: { ...view, tasks }, busy, save: run, reload };
  const locale = language === "nb" ? "nb-NO" : "en-GB";
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const distance = (metres: number) => number.format(metres / 1000) + " km";
  const build = bom.builds.find(b => b.id === buildId)!;
  const revisions = new Map(bom.revisions.map(r => [r.id, revisionLabel(r)]));
  const serials = new Map(view.components.map(c => [c.id, c.serial]));
  const runs = new Map(view.runs.map(r => [r.id, r]));
  const open = view.issues.filter(issue => !issue.resolved);

  return <section aria-label={t("Testing")} className="space-y-5 pt-3 text-sm [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center gap-2">
      <h3 ref={heading} tabIndex={-1} className="mr-auto text-base font-medium">{t("Test runs ({count})", { count: view.runs.length })}</h3>
      {reload && <Button variant="outline" size="sm" disabled={busy} onClick={reload}>{t("Reload saved version")}</Button>}
      <MemberIconButton icon={IconRefresh} label="Refresh test history" disabled={busy} onClick={refresh} />
      {edit && <TestDialog {...controls} action="record" description={t("Record usage for components fitted to {build} at the run time.", { build: build.name })} />}
    </header>
    {!view.components.length && <p className="text-muted-foreground">{t("Install a serialized component in Inventory before recording a run.")}</p>}
    {!!view.components.length && <div className="rounded-lg border px-4 py-3">
      <h4 className="font-medium">{t("Component usage")}</h4>
      <ul className="mt-2 divide-y">
        {view.components.map(component => <li key={component.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
          <span>{component.serial} · {revisions.get(component.revisionId)}</span>
          <span className="tabular-nums">{distance(component.metres)}</span>
        </li>)}
      </ul>
    </div>}
    {[open, view.issues.filter(issue => issue.resolved)].map((issues, index) => !index || issues.length ? <Collapsible defaultOpen key={index}>
      <h4>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className="group w-full justify-start px-1">
            <IconChevronRight aria-hidden="true" className="size-4 transition-transform group-aria-expanded:rotate-90" />
            {t(index ? "Resolved issues ({count})" : "Open issues ({count})", { count: issues.length })}
          </Button>
        </CollapsibleTrigger>
      </h4>
      <CollapsibleContent><ul className="divide-y">
        {issues.map(issue => {
          const target = runs.get(issue.runId)!;
          const task = controls.view.tasks.find(task => task.id === issue.taskId);
          const label = [serials.get(issue.componentId), date.format(new Date(target.at)), target.setup].join(" · ");
          return <li key={issue.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1 basis-60">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p>{issue.description}</p>
              {task && <ProjectLink className="underline underline-offset-2" to={"/tasks/" + task.id}>{task.title}</ProjectLink>}
            </div>
            {issue.resolved ? <span className="text-muted-foreground">{t("Resolved")}</span> :
              edit && <TestDialog {...controls} action="resolve" issueId={issue.id} description={label + " · " + issue.description} />}
          </li>;
        })}
      </ul></CollapsibleContent>
    </Collapsible> : null)}
    {view.runs.map(item => {
      const when = date.format(new Date(item.at));
      const description = [when, item.setup, distance(item.metres)].join(" · ");
      return <article key={item.id} aria-label={description} className="space-y-2 rounded-lg border p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="mr-auto font-medium"><time dateTime={item.at}>{when}</time> · {item.setup}</h4>
          <span className="tabular-nums">{distance(item.metres)}</span>
          {edit && <TestDialog {...controls} action="correct" run={item} description={description} />}
        </div>
        <p>{item.result}</p>
        {item.feedback && <p className="text-muted-foreground">{item.feedback}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>{t("Fitted components")} · {item.fitted.map(id => serials.get(id)).join(", ")}</p>
          {edit && <TestDialog {...controls} action="report" run={item} description={description} />}
        </div>
      </article>;
    })}
  </section>;
}
