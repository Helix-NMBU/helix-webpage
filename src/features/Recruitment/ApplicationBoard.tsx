import { useId } from "react";
import { Card, CardContent } from "@libs/components/ui/card";
import { BoardTransfer, BoardTransferCard, BoardTransferColumn } from "@libs/components/ui/board-transfer";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { StageDot } from "./ApplicationStageControl";
import { APPLICATION_STAGES, STAGE_LABELS, isApplicationStage, type ApplicationStage } from "./stages";
import type { ApplicationRow } from "./website-api";

export function ApplicationBoard({ rows, isMoving, formatDate, onOpen, onMove }: {
  rows: ApplicationRow[];
  isMoving: (id: string) => boolean;
  formatDate: (date: Date) => string;
  onOpen: (row: ApplicationRow, opener: HTMLElement) => void;
  onMove: (row: ApplicationRow, stage: ApplicationStage, opener: HTMLElement | null) => void;
}) {
  const { t } = useMemberLanguage();
  const instructions = useId();
  const byId = new Map(rows.map((row) => [row.id, row]));
  const columns = APPLICATION_STAGES.map((stage) => [stage, rows.filter((row) => row.stage === stage)] as const);
  const cardId = (id: string) => `application-card-${id}`;
  return (
    <>
      <p id={instructions} className="sr-only">
        {t("Drag applications between columns. Moving to Rejected asks for confirmation.")}{" "}
        {t("To move a focused card, press Space, then Left or Right, then Space again.")}
      </p>
      <BoardTransfer
        lists={Object.fromEntries(columns.map(([stage, entries]) => [stage, entries.map((row) => row.id)]))}
        canMove={(id) => byId.has(id) && !isMoving(id)}
        accepts={isApplicationStage}
        columnLabel={(column) => (isApplicationStage(column) ? t(STAGE_LABELS[column]) : column)}
        announcement={({ type, list, position, total }) => {
          if (type === "drop") return t("Move requested to {list}.", { list });
          if (type === "cancel") return t("Move cancelled. Back in {list}.", { list });
          return t(type === "grab" ? "Picked up card in {list}, position {position} of {total}." : "{list}, position {position} of {total}.",
            { list, position, total });
        }}
        onMove={(id, column) => {
          const row = byId.get(id);
          if (row && isApplicationStage(column)) onMove(row, column, document.getElementById(cardId(id)));
        }}
        role="region"
        aria-label={t("Application board")}
        aria-describedby={instructions}
        tabIndex={0}
        className="mx-3 mt-2 flex min-h-0 min-w-0 flex-1 gap-3 overflow-x-auto overscroll-x-contain pb-3"
      >
        {columns.map(([stage, entries]) => (
          <BoardTransferColumn
            key={stage}
            value={stage}
            aria-label={t("{status} column", { status: t(STAGE_LABELS[stage]) })}
            className="flex w-72 flex-none flex-col rounded-xl bg-muted/60 p-2 transition-colors dark:bg-black/20 data-over:bg-accent data-over:ring-2 data-over:ring-inset data-over:ring-primary dark:data-over:bg-accent"
          >
            <h2 className="flex shrink-0 items-center gap-2 px-2 py-2 text-sm font-medium">
              <StageDot stage={stage} />
              {t(STAGE_LABELS[stage])}
              <span className="text-xs text-muted-foreground tabular-nums" aria-label={t(entries.length === 1 ? "{count} application" : "{count} applications", { count: entries.length })}>
                {entries.length}
              </span>
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-label={t("{status} cards", { status: t(STAGE_LABELS[stage]) })}
              className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-y-contain px-0.5 py-1"
            >
              {entries.map((row) => (
                <BoardTransferCard
                  key={row.id}
                  id={cardId(row.id)}
                  value={row.id}
                  movable={!isMoving(row.id)}
                  render={<Card />}
                  data-slot="card"
                  role="article"
                  aria-label={row.full_name}
                  aria-busy={isMoving(row.id)}
                  className="relative shrink-0 gap-0 bg-card py-2.5 transition-colors hover:border-muted-foreground/40 dark:bg-card dark:ring-foreground/5 dark:hover:ring-foreground/35 data-movable:touch-pan-y data-movable:cursor-grab data-movable:active:cursor-grabbing data-dragging:opacity-50 aria-busy:opacity-60 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <CardContent className="grid min-w-0 gap-1 px-3">
                    <button
                      type="button"
                      data-board-drag-handle
                      className="touch-pan-y text-left text-sm font-medium wrap-anywhere after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                      onClick={(event) => onOpen(row, event.currentTarget)}
                    >
                      {row.full_name}
                    </button>
                    <p className="text-xs wrap-anywhere text-muted-foreground">{row.position_title}</p>
                    <p className="text-xs text-muted-foreground">
                      <time dateTime={row.created_at}>{formatDate(new Date(row.created_at))}</time>
                    </p>
                  </CardContent>
                </BoardTransferCard>
              ))}
              {!entries.length && <p className="px-2 py-4 text-xs text-muted-foreground">{t("No applications")}</p>}
            </div>
          </BoardTransferColumn>
        ))}
      </BoardTransfer>
    </>
  );
}
