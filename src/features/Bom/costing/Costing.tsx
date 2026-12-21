import { useCallback, useEffect, useRef, useState } from "react";
import { IconPencil } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@libs/components/ui/collapsible";
import { Skeleton } from "@libs/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { MemberIconButton } from "../../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../../MemberPlatform/MemberLanguage";
import { useNotify } from "../../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../../ProjectManagement/repository";
import { Choice, revisionLabel } from "../BomForms";
import type { BomWorkspace } from "../types";
import { ReportEditor, type Editor } from "./Editor";
import { ready, type Change, type CostView, type Operation, type Report } from "./model";
import { costingRepository } from "./repository";

function download(report: Report) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "internal-cost-report-" + report.id + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Review({ report, editable, edit, busy }: { report: Report; editable: boolean; busy: boolean; edit: (state: Editor) => void }) {
  const { t } = useMemberLanguage();
  const missing = report.rows.filter(row => !row.mapping).length;
  return <>
    <div className="flex flex-wrap items-start justify-between gap-4 border-y py-4 [overflow-wrap:anywhere]">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{report.event} · {report.rules}</p>
        <p className="text-sm text-muted-foreground">{report.scope}</p>
        {report.frozenAt && <p className="text-xs text-muted-foreground">{t("Frozen")} · {report.frozenAt}</p>}
      </div>
      <div className="text-sm tabular-nums">
        <p className="font-medium">{report.cost} {report.currency} · {report.kgCO2e} kg CO₂e</p>
        <p className="text-muted-foreground">{missing ? t("Unreviewed placements · {count}", { count: missing }) :
          ready(report) ? t("Included placements · {count}", { count: report.rows.filter(r => r.mapping?.included).length }) :
          t("Include at least one placement.")}</p>
      </div>
    </div>
    <Table aria-label={t("Costing")}>
      <TableHeader><TableRow>{["Part or assembly", "Build quantity", "Event mapping", report.currency, "kg CO₂e", "Actions"].map((label, i) =>
        <TableHead key={i}>{t(label)}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{report.rows.map(row => {
        const name = revisionLabel(row.design);
        const mapping = row.mapping;
        return <TableRow key={row.placement.id}>
          <TableCell className="max-w-xs min-w-44 whitespace-normal [overflow-wrap:anywhere]">{name}
            <p className="text-xs text-muted-foreground">{row.subsystem} · {t(row.design.source === "buy" ? "Buy" : "Make")} · {row.placement.id.slice(0, 8)}</p>
          </TableCell>
          <TableCell>{row.quantity} {row.placement.unit}</TableCell>
          <TableCell className="max-w-xs min-w-44 whitespace-normal [overflow-wrap:anywhere]">
            {!mapping ? t("Needs review") : !mapping.included ? t("Excluded") + " · " + mapping.reason :
              <Collapsible>
                <p>{mapping.system} / {mapping.assembly} · {t(mapping.classification === "make" ? "Make" : "Buy")}</p>
                <CollapsibleTrigger asChild><Button variant="link" size="xs" className="px-0">{t("Inputs ({count})", { count: mapping.lines.length })}</Button></CollapsibleTrigger>
                <CollapsibleContent className="space-y-2">{mapping.lines.map((line,i) => <div key={i} className="text-xs">
                  <p className="font-medium">{line.description} · {line.amount} {line.unit}</p>
                  <p>{line.rate} {line.currency}/{line.unit} × {line.conversion} {report.currency}/{line.currency}</p>
                  <p>{line.factor} kg CO₂e/{line.unit}</p>
                  <p>{line.evidence}</p>
                </div>)}</CollapsibleContent>
              </Collapsible>}
          </TableCell>
          <TableCell className="tabular-nums">{mapping?.included ? row.cost : "–"}</TableCell>
          <TableCell className="tabular-nums">{mapping?.included ? row.kgCO2e : "–"}</TableCell>
          <TableCell>{editable && <MemberIconButton label="Review costing · {name} · {id}" values={{ name, id: row.placement.id.slice(0, 8) }}
            disabled={busy} icon={IconPencil} onClick={() => edit({ action: "map", row, report })} />}</TableCell>
        </TableRow>;
      })}</TableBody>
    </Table>
  </>;
}

export function Costing({ data, buildId, refresh }: { data: BomWorkspace; buildId: string; refresh: () => void }) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const [request] = useState(costingRepository);
  const [view, setView] = useState<CostView>();
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const generation = useRef(0);
  const refreshBom = useRef(refresh);
  useEffect(() => { refreshBom.current = refresh; }, [refresh]);
  const report = view?.report;
  const run = useCallback(async (id?: string, change?: Change, exporting = false) => {
    const current = ++generation.current;
    setBusy(true);
    try {
      const next = await request(buildId, id, change);
      if (generation.current !== current) return;
      setView(next);
      setConflict(false);
      setEditor(undefined);
      if (exporting && next.report?.frozenAt) download(next.report);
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
      });
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }, [buildId, request, t, notify]);
  useEffect(() => {
    void run();
    return () => { generation.current++; };
  }, [run, data]);
  function save(operation: Operation) {
    if (!editor) return;
    const draft = editor.action === "create" ? null : editor.report;
    void run(editor.action === "create" ? editor.id : editor.report.id, {
      ...operation, season: data.season, expectedVersion: draft?.version ?? 0,
      bomVersion: draft?.bomVersion ?? data.version,
    });
  }
  if (!view) return busy ? <Skeleton className="h-36" /> : <Button onClick={() => void run()}>{t("Try again")}</Button>;
  return <section className="space-y-4 py-4" aria-label={t("Costing")}>
    <fieldset className="flex min-w-0 flex-wrap items-end gap-2" disabled={busy}>
      {report && <div className="min-w-0 flex-auto sm:max-w-sm"><Choice label="Internal report" value={report.id} onChange={id => void run(id)}
        options={view.reports.map(item => ({ value: item.id, label: item.event + " · " + item.rules + " · " + item.id.slice(0, 8),
          detail: t(item.frozenAt ? "Frozen" : "Draft") }))} /></div>}
      {!data.closed && <Button variant={report ? "outline" : "default"} onClick={() => setEditor({ action: "create", id: crypto.randomUUID() })}>{t("New report")}</Button>}
      {report?.frozenAt ? <Button data-export-costing="" onClick={() => void run(report.id, undefined, true)}>{t("Export internal JSON")}</Button> :
        report && !data.closed && <Button disabled={!ready(report)} onClick={() => setEditor({ action: "freeze", report })}>{t("Freeze report")}</Button>}
    </fieldset>
    {report ? <Review report={report} editable={!data.closed && !report.frozenAt} busy={busy} edit={setEditor} /> :
      <p className="text-sm text-muted-foreground">{t("No event reports for this build.")}</p>}
    {editor && <ReportEditor editor={editor} busy={busy} save={save} conflict={conflict} close={() => setEditor(undefined)}
      reload={() => { if (editor.action === "create") refresh(); void run(report?.id); }} />}
  </section>;
}
