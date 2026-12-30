import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Skeleton } from "@libs/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { stableJson } from "../../Finance/funding";
import { MemberActionsMenu } from "../../MemberPlatform/MemberActionsMenu";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { useNotify } from "../../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import { Chevron, Count } from "../GroupHeading";
import { revisionLabel } from "../model";
import { downloadJson } from "../download";
import type { BomWorkspace } from "../types";
import { ReportEditor, type Editor } from "./Editor";
import { ready, type Change, type CostRow, type CostView, type Operation, type Report } from "./model";
import { costingRepository } from "./repository";

function Review({ report, editable, edit, busy }: { report: Report; editable: boolean; busy: boolean; edit: (state: Editor) => void }) {
  const { t } = useMemberLanguage();
  // Frozen reports must use their own tree even if the live build has changed.
  const byId = new Map(report.rows.map(row => [row.placement.id, row]));
  function parentPath(row: CostRow) {
    const path = [];
    let parent = row.placement.parentId;
    while (parent) {
      const assembly = byId.get(parent)!;
      path.push(revisionLabel(assembly.design) + " · " + parent.slice(0, 8));
      parent = assembly.placement.parentId;
    }
    return [row.subsystem, ...path.reverse()].join(" / ");
  }
  const missing = report.rows.filter(row => !row.mapping).length;
  return <>
    <div className="flex flex-wrap items-start justify-between gap-4 px-2 text-sm [overflow-wrap:anywhere]">
      <div className="min-w-0 flex-1">
        <p>{report.scope}</p>
        {report.frozenAt && <p className="text-xs text-muted-foreground">{t("Frozen")} · {report.frozenAt}</p>}
      </div>
      <div className="text-right tabular-nums">
        <p className="font-medium">{report.cost} {report.currency} · {report.kgCO2e} kg CO₂e</p>
        <p className="text-xs text-muted-foreground">{missing ? t("Unreviewed placements · {count}", { count: missing }) :
          ready(report) ? t("Included placements · {count}", { count: report.rows.filter(r => r.mapping?.included).length }) :
          t("Include at least one placement.")}</p>
      </div>
    </div>
    <Table aria-label={t("Costing")}>
      <TableHeader><TableRow className="hover:bg-transparent">{["Part or assembly", "Per car", "Event mapping", report.currency, "kg CO₂e", "Actions"].map((label, i) =>
        <TableHead key={i} className={[1, 3, 4].includes(i) ? "text-right" : undefined}>{i === 5 ? <span className="sr-only">{t(label)}</span> : t(label)}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{report.rows.map(row => {
        const name = revisionLabel(row.design);
        const path = parentPath(row);
        const mapping = row.mapping;
        return <TableRow key={row.placement.id}>
          <TableCell className="max-w-xs min-w-32 whitespace-normal [overflow-wrap:anywhere]"><span className="font-medium">{name}</span>
            <p className="text-xs text-muted-foreground">{path} · {t(row.design.source === "buy" ? "Buy" : "Make")} · {row.placement.id.slice(0, 8)}</p>
          </TableCell>
          <TableCell className="text-right tabular-nums">{row.quantity} {row.placement.unit}</TableCell>
          <TableCell className="max-w-xs min-w-32 whitespace-normal [overflow-wrap:anywhere]">
            {!mapping ? <span className="text-muted-foreground">{t("Needs review")}</span> : !mapping.included ? t("Excluded") + " · " + mapping.reason :
              <Collapsible>
                <p>{mapping.system} / {mapping.assembly} · {t(mapping.classification === "make" ? "Make" : "Buy")}</p>
                <CollapsibleTrigger asChild><Button variant="ghost" size="xs" className="group -ml-2 font-normal text-muted-foreground"><Chevron />{t("Inputs")} <Count value={mapping.lines.length} /></Button></CollapsibleTrigger>
                <CollapsibleContent className="space-y-2">{mapping.lines.map((line,i) => <div key={i} className="text-xs">
                  <p className="font-medium">{line.description} · {line.amount} {line.unit}</p>
                  <p>{line.rate} {line.currency}/{line.unit} × {line.conversion} {report.currency}/{line.currency}</p>
                  <p>{line.factor} kg CO₂e/{line.unit}</p>
                  <p>{line.evidence}</p>
                </div>)}</CollapsibleContent>
              </Collapsible>}
          </TableCell>
          <TableCell className="text-right tabular-nums">{mapping?.included ? row.cost : "–"}</TableCell>
          <TableCell className="text-right tabular-nums">{mapping?.included ? row.kgCO2e : "–"}</TableCell>
          <TableCell className="w-8 py-0">{editable && <MemberActionsMenu name={[name, path, row.placement.id.slice(0, 8)].join(" · ")} disabled={busy}
            actions={[{ label: "Review costing", onSelect: () => edit({ action: "map", row, report, path }) }]} />}</TableCell>
        </TableRow>;
      })}</TableBody>
    </Table>
  </>;
}

// A report version covers all placements. Keep a draft across unrelated edits,
// but never move it to a changed placement, ancestry or saved mapping.
function canResume(editor: Editor, report: Report | null | undefined) {
  if (editor.action === "create") return report?.id !== editor.id;
  if (editor.action !== "map") return true;
  if (!report || report.id !== editor.report.id || report.frozenAt) return false;
  const row = report.rows.find(item => item.placement.id === editor.row.placement.id);
  if (!row || stableJson(row) !== stableJson(editor.row)) return false;
  const ancestry = (source: Report) => {
    const byId = new Map(source.rows.map(item => [item.placement.id, item.placement]));
    const parents = [];
    let parent = row.placement.parentId;
    while (parent) {
      const placement = byId.get(parent)!;
      parents.push(placement);
      parent = placement.parentId;
    }
    return stableJson(parents);
  };
  return ancestry(report) === ancestry(editor.report);
}

function reloadDraft(editor: Editor | undefined, next: CostView) {
  if (!editor || editor.action === "freeze") return undefined;
  if (editor.action === "create") return { ...editor, bomVersion: next.bomVersion };
  return next.report && canResume(editor, next.report) ? { ...editor, report: next.report } : editor;
}

export function Costing({ data, buildId, refresh }: { data: BomWorkspace; buildId: string; refresh: () => void }) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [request] = useState(costingRepository);
  const [view, setView] = useState<CostView>();
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const selected = useRef<string | undefined>(undefined);
  const generation = useRef(0);
  const draftGeneration = useRef(0);
  const refreshBom = useRef(refresh);
  useEffect(() => { refreshBom.current = refresh; }, [refresh]);
  const report = view?.report;
  const run = useCallback(async (id?: string, change?: Change, action?: "export" | "discard" | "reload") => {
    const current = ++generation.current;
    const submitted = draftGeneration.current;
    setBusy(true);
    try {
      const next = await request(buildId, id, change).catch(async error => {
        if (generation.current !== current || change?.action !== "create" || !id ||
          !(error instanceof ProjectRequestError) || error.status !== 409) throw error;
        // A committed create can lose its response. Look up the submitted ID
        // even when the picker is still showing an earlier report.
        const latest = await request(buildId, id).catch(readError => {
          // A missing report means the conflict was with the BOM itself.
          if (readError instanceof ProjectRequestError && [400, 404].includes(readError.status)) throw error;
          throw readError;
        });
        const saved = latest.report;
        if (generation.current !== current || !saved || saved.id !== id ||
          saved.build.id !== buildId || saved.season !== change.season) throw error;
        const { event, rules, scope, currency } = change.settings;
        if (saved.event === event.trim() && saved.rules === rules.trim() &&
          saved.scope === scope.trim() && saved.currency === currency.trim().toUpperCase()) return latest;
        // The form changed after the first attempt. Keep those edits visible
        // and require explicit dismissal instead of replaying an occupied ID.
        selected.current = id;
        setView(latest);
        throw error;
      });
      if (generation.current !== current) return;
      selected.current = next.report?.id;
      setView(next);
      if (change || action === "discard" || action === "reload") {
        setConflict(false);
        setEditor(open => action === "reload" ? reloadDraft(open, next) : undefined);
      }
      if (action === "discard" || action === "reload") refreshBom.current();
      if (action === "export" && next.report?.frozenAt) downloadJson("internal-cost-report-" + next.report.id, next.report);
    } catch (error) {
      if (generation.current !== current) return;
      const status = error instanceof ProjectRequestError ? error.status : 0;
      if (status === 401 || status === 403) {
        setView(undefined);
        setEditor(undefined);
        refreshBom.current();
      }
      if (status === 409) setConflict(true);
      notify(t("Could not update costing"), error instanceof ProjectRequestError ? t(error.message) : t("Please try again."), {
        variant: "error", href: null,
        ...(!status || status >= 500 ? { action: {
          label: t("Try again"),
          onClick: () => {
            if (generation.current === current && draftGeneration.current === submitted) void run(id, change, action);
          },
        } } : {}),
      });
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }, [buildId, request, t, notify]);
  useEffect(() => {
    void run(selected.current);
    return () => { generation.current++; };
  }, [run, data]);
  // Opening, dismissing or changing a draft also retires any previous toast action.
  function invalidate() { draftGeneration.current++; }
  function edit(next?: Editor) {
    invalidate();
    setConflict(false);
    setEditor(next);
  }
  const stale = conflict || data.closed || !!editor && (editor.action === "create" ? editor.bomVersion !== data.version :
    report?.id !== editor.report.id || report.version !== editor.report.version || report.bomVersion !== editor.report.bomVersion ||
    data.version !== editor.report.bomVersion || report.catalogVersion !== editor.report.catalogVersion || !!report.frozenAt);
  const discard = data.closed || !!editor && stale && !canResume(editor, report);
  function save(operation: Operation) {
    if (!editor || stale || busy) return;
    const draft = editor.action === "create" ? null : editor.report;
    void run(editor.action === "create" ? editor.id : editor.report.id, {
      ...operation, season: data.season, expectedVersion: draft?.version ?? 0,
      bomVersion: editor.action === "create" ? editor.bomVersion : editor.report.bomVersion,
    });
  }
  if (!view) return busy ? <Skeleton className="h-36" /> : <Button onClick={() => void run()}>{t("Try again")}</Button>;
  return <section className="space-y-3" aria-label={t("Costing")}>
    <fieldset className="flex min-w-0 flex-wrap items-center gap-1.5" disabled={busy}>
      <div className="mr-auto min-w-0">{report && <SearchableSelect label={t("Internal report")} value={report.id} onChange={id => void run(id)}
        placeholder={t("Choose…")} searchPlaceholder={t("Search…")} emptyLabel={t("No results found.")} className="min-h-8 w-auto max-w-sm py-1 font-medium"
        options={view.reports.map(item => ({ value: item.id, label: item.event + " · " + item.rules,
          detail: t(item.frozenAt ? "Frozen" : "Draft") + " · " + item.id.slice(0, 8) }))} />}</div>
      {!data.closed && <Button size="sm" variant={report ? "outline" : "default"} onClick={() => edit({ action: "create", id: crypto.randomUUID(), bomVersion: data.version })}>{t("New report")}</Button>}
      {report?.frozenAt ? <Button size="sm" data-export-costing="" onClick={() => void run(report.id, undefined, "export")}>{t("Export internal JSON")}</Button> :
        report && !data.closed && <Button size="sm" disabled={!ready(report)} onClick={() => edit({ action: "freeze", report })}>{t("Freeze report")}</Button>}
    </fieldset>
    {report ? <Review report={report} editable={!data.closed && !report.frozenAt} busy={busy} edit={edit} /> :
      <p className="py-10 text-center text-sm text-muted-foreground">{t("No event reports for this build.")}</p>}
    {editor && <ReportEditor editor={editor} busy={busy} save={save} invalidate={invalidate} close={() => edit()}
      conflict={stale ? (discard ? "discard" : "reload") : undefined}
      reload={() => void run(selected.current, undefined, discard ? "discard" : "reload")} />}
  </section>;
}
