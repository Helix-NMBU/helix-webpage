import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { formatNok } from "../Finance/money";
import { RowsSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import type { WorkspaceDirectory, WorkspaceProject } from "../Workspace/types";
import { AddComponent } from "./ComponentDialogs";
import { ComponentStatus, Owners } from "./ComponentStatus";
import { Cost } from "./Cost";
import { componentPath, componentTotals, type ComponentsRepository } from "./components";
import { useProjectComponents } from "./useProjectComponents";

/** The components of a project. Each one opens on its own page. Give this a key from its project, so one project never shows another's components. */
export function ProjectComponents({ project, directory, repository }: { project: WorkspaceProject; directory: WorkspaceDirectory; repository?: ComponentsRepository }) {
  const { t } = useMemberLanguage();
  const [params] = useSearchParams();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { data, failed, busy, load, save } = useProjectComponents(project.id, repository);
  // The page of a component leads back here.
  const state = { from: pathname + search };
  async function add(subsystemId: string) {
    const id = crypto.randomUUID();
    if (await save(() => ({ action: "createComponent", componentId: id, subsystemId }))) void navigate(componentPath(id), { state });
  }
  const totals = componentTotals(data?.components.flatMap(item => item.items) ?? []);
  // Links from before components had their own page.
  const opened = params.get("component");
  if (opened) return <Navigate to={componentPath(opened)} replace />;

  return <section aria-label={t("Design")} aria-busy={busy} className="max-w-4xl">
    {!data ? failed
      ? <Button type="button" size="sm" variant="outline" onClick={() => void load()}>{t("Try again")}</Button>
      : <RowsSkeleton label={t("Loading components")} columns={4} rows={4} />
      : <div className="space-y-4">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <h2 className="flex items-baseline gap-2 text-base font-medium">{t("Components")}
            {data.components.length > 0 && <span className="text-xs font-normal tabular-nums text-muted-foreground">{data.components.length}</span>}</h2>
          {!data.closed && (data.choices.length > 0 || data.managesCatalog && data.access === "manage") && <AddComponent choices={data.choices} managesCatalog={data.managesCatalog} onAdd={id => void add(id)} />}
        </div>
        {data.components.length ? <Table aria-label={t("Components")} className="[&_td]:h-10 [&_td]:py-0">
          <TableHeader><TableRow className="hover:bg-transparent">
            <TableHead className="w-full">{t("Name")}</TableHead><TableHead>{t("Owners")}</TableHead><TableHead>{t("Status")}</TableHead><TableHead className="text-right">{t("Cost")}</TableHead>
          </TableRow></TableHeader>
          <TableBody>{data.components.map(item => <TableRow key={item.id} className="relative">
            <TableCell className="min-w-32 whitespace-normal break-words font-medium"><Link to={componentPath(item.id)} state={state} className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{item.name}</Link></TableCell>
            <TableCell><Owners owners={item.owners} members={directory.members} /></TableCell>
            <TableCell className="pr-6"><ComponentStatus component={item} /></TableCell>
            <TableCell className="text-right tabular-nums"><Cost items={item.items} /></TableCell>
          </TableRow>)}</TableBody>
          {totals.expected > 0n && <TableFooter className="bg-transparent"><TableRow className="hover:bg-transparent">
            <TableCell colSpan={3}>{t("Total")}</TableCell><TableCell className="text-right tabular-nums">{formatNok(totals.expected).replace(/,00$/, "")}</TableCell>
          </TableRow></TableFooter>}
        </Table> : <div className="py-10 text-center text-sm text-muted-foreground">
          <p>{t("No components yet")}</p>
          {data.access === "member" && !data.choices.length && <p>{t("Management assigns them in Vehicle systems.")}</p>}
        </div>}
      </div>}
  </section>;
}
