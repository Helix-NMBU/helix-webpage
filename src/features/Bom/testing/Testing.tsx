import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent } from "@libs/components/ui/collapsible";
import { Skeleton } from "@libs/components/ui/skeleton";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { ProjectLink, useRestoreProjectFocus } from "../../Workspace/ProjectLink";
import { useWorkspace } from "../../Workspace/WorkspaceContext";
import { canManageVehicleCatalog } from "../../VehicleCatalog/access";
import { canBrowseProjectBom } from "../access";
import { Count, GroupHeading } from "../GroupHeading";
import { RecordActions } from "../RecordActions";
import { revisionLabel } from "../model";
import { testingRepository } from "../repository";
import { useBuildHistory, type HistoryProps } from "../useBuildHistory";
import type { TestView } from "./model";
import { TestDialog, testLabels } from "./TestDialog";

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
  const issueGroup = (title: string, issues: TestView["issues"]) => issues.length > 0 && <Collapsible defaultOpen>
    <h4><GroupHeading bar title={t(title)} count={issues.length} /></h4>
    <CollapsibleContent><ul className="divide-y">
      {issues.map(issue => {
        const target = runs.get(issue.runId)!;
        const task = controls.view.tasks.find(task => task.id === issue.taskId);
        const label = [serials.get(issue.componentId), date.format(new Date(target.at)), target.setup].join(" · ");
        return <li key={issue.id} className="flex flex-wrap items-center gap-3 px-2 py-2">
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
  </Collapsible>;

  return <section aria-label={t("Testing")} aria-busy={busy} className="space-y-3 text-sm [overflow-wrap:anywhere]">
    {issueGroup("Open issues", view.issues.filter(issue => !issue.resolved))}
    <header className="flex min-h-8 flex-wrap items-center gap-2 pl-2">
      <h3 ref={heading} tabIndex={-1} className="mr-auto flex items-baseline gap-2 font-medium outline-none">{t("Test runs")} <Count value={view.runs.length} /></h3>
      {reload && <Button variant="outline" size="sm" disabled={busy} onClick={reload}>{t("Reload saved version")}</Button>}
      {edit && <TestDialog {...controls} action="record" description={t("Record usage for components fitted to {build} at the run time.", { build: build.name })} />}
    </header>
    {!view.components.length && <p className="px-2 text-muted-foreground">{t("Install a serialized component in Deliveries and serial numbers before recording a run.")}</p>}
    {view.runs.map(item => {
      const when = date.format(new Date(item.at));
      const description = [when, item.setup, distance(item.metres)].join(" · ");
      return <article key={item.id} aria-label={description} className="space-y-1 border-b px-2 pb-3 last:border-b-0">
        <div className="flex items-center gap-2">
          <h4 className="mr-auto font-medium"><time dateTime={item.at}>{when}</time> · {item.setup}</h4>
          <span className="tabular-nums">{distance(item.metres)}</span>
          {edit && <RecordActions name={description} disabled={busy || !!reload} actions={(["report", "correct"] as const).map(action => ({
            id: action, label: testLabels[action],
            dialog: opened => <TestDialog {...controls} action={action} run={item} description={description} opened={opened} />,
          }))} />}
        </div>
        <p>{item.result}</p>
        {item.feedback && <p className="text-muted-foreground">{item.feedback}</p>}
        <p className="text-xs text-muted-foreground">{t("Fitted components")} · {item.fitted.map(id => serials.get(id)).join(", ")}</p>
      </article>;
    })}
    {issueGroup("Resolved issues", view.issues.filter(issue => issue.resolved))}
    {!!view.components.length && <Collapsible defaultOpen>
      <h4><GroupHeading bar title={t("Component usage")} count={view.components.length} /></h4>
      <CollapsibleContent><ul className="divide-y">
        {view.components.map(component => <li key={component.id} className="flex flex-wrap items-baseline justify-between gap-2 px-2 py-2">
          <span>{component.serial} · {revisions.get(component.revisionId)}</span>
          <span className="tabular-nums">{distance(component.metres)}</span>
        </li>)}
      </ul></CollapsibleContent>
    </Collapsible>}
  </section>;
}
