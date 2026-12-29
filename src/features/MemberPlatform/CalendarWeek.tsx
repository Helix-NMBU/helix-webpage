import { useLayoutEffect, useRef } from "react";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "./MemberLanguage";
import { localDate, occursOn, offsetDay, ownResponse, type CalendarEvent } from "./calendar-api";
import { DAY_MINUTES, placeEvents, spansDays } from "./calendar-week";

const HOUR_HEIGHT = 48;
const SLOT_MINUTES = 30;
const FIRST_HOUR_SHOWN = 7;
const columns = "grid grid-cols-[3.25rem_repeat(7,minmax(0,1fr))]";
const top = (minutes: number) => (minutes / 60) * HOUR_HEIGHT;
const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const eventClass =
  "cursor-pointer overflow-hidden rounded-[5px] text-left text-[11px] leading-tight font-medium text-foreground outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-ring";

/** The event being written. It is a preview of the editor, so it takes no input of its own. */
export const isDraft = (event: CalendarEvent) => event.id === "draft";
export const draftProps = (event: CalendarEvent) => isDraft(event) ? { "aria-hidden": true, tabIndex: -1, disabled: true } : {};
export const draftClass = "pointer-events-none bg-primary text-primary-foreground";

/** Unanswered and declined invitations look less settled than events the member attends. */
export function replyClass(event: CalendarEvent) {
  const response = ownResponse(event);
  if (response === "declined") return "text-muted-foreground line-through";
  return response === "needsAction" ? "border border-dashed border-primary bg-transparent" : "";
}
/** The answers worth pointing out in the calendar. */
export function replyLabel(event: CalendarEvent) {
  const labels: Record<string, string> = { needsAction: "No reply", tentative: "Maybe", declined: "Declined" };
  return labels[ownResponse(event) ?? ""];
}

export type NewEventAt = { day: string; time?: string; allDay?: boolean };

export function CalendarWeek({ first, day, events, locale, onSelect, onCreate, onOpen }: {
  /** The Monday to start on. */
  first: string;
  day: string;
  events: CalendarEvent[];
  locale: string;
  onSelect: (day: string) => void;
  /** The popover opens beside the anchor. Focus returns to the day, since empty hours take no focus. */
  onCreate: (at: NewEventAt, anchor: HTMLElement, returnFocus: HTMLElement | null) => void;
  onOpen: (day: string, event: CalendarEvent, anchor: HTMLElement) => void;
}) {
  const { t } = useMemberLanguage();
  const scroller = useRef<HTMLDivElement>(null);
  const headings = useRef(new Map<string, HTMLButtonElement>());
  const days = Array.from({ length: 7 }, (_, index) => offsetDay(first, index));
  const now = localDate(new Date());
  const today = now.slice(0, 10);
  const nowMinutes = Number(now.slice(11, 13)) * 60 + Number(now.slice(14, 16));

  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = FIRST_HOUR_SHOWN * HOUR_HEIGHT - 10;
  }, []);

  const create = (at: NewEventAt, anchor: HTMLElement) => onCreate(at, anchor, headings.current.get(at.day) ?? null);
  return (
    <div
      ref={scroller}
      role="region"
      aria-label={t("Week")}
      className="h-[calc(100dvh-13rem)] min-h-96 lg:h-[calc(100dvh-10.5rem)] overflow-y-auto overscroll-contain rounded-xl border text-[13px]"
    >
      <div className="sticky top-0 z-30 border-b bg-background">
        <div className={columns}>
          <span />
          {days.map((date) => {
            const value = new Date(date + "T12:00");
            return (
              <div key={date} className="border-l p-1 text-center">
                <button
                  type="button"
                  ref={(element) => {
                    if (element) headings.current.set(date, element);
                    else headings.current.delete(date);
                  }}
                  aria-pressed={date === day}
                  aria-current={date === today ? "date" : undefined}
                  className="inline-flex max-w-full flex-col items-center rounded-md lg:flex-row lg:gap-1 px-1 py-0.5 text-xs font-medium text-muted-foreground outline-none select-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={(e) => {
                    // As in the month: Enter on the selected day adds an event.
                    if (e.detail === 0 && date === day) create({ day: date }, e.currentTarget);
                    else onSelect(date);
                  }}
                  onDoubleClick={(e) => create({ day: date }, e.currentTarget)}
                >
                  <span className="truncate">{value.toLocaleDateString(locale, { weekday: "short" })}</span>{" "}
                  <span className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full text-[13px] text-foreground",
                    date === today && "font-bold ring-1 ring-current ring-inset",
                    date === day && "bg-foreground text-background",
                  )}>
                    {value.getDate()}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        <div className={cn(columns, "max-h-24 overflow-y-auto border-t")}>
          <span className="px-1 py-1.5 text-right text-[10px] leading-tight text-muted-foreground">{t("All day")}</span>
          {days.map((date) => (
            <div
              key={date}
              data-all-day={date}
              className={cn("min-h-7 min-w-0 space-y-0.5 border-l p-0.5 select-none hover:bg-muted/50")}
              onClick={() => onSelect(date)}
              onDoubleClick={(e) => create({ day: date, allDay: true }, e.currentTarget)}
            >
              {events.filter((event) => spansDays(event) && occursOn(event, date)).map((event) => (
                <button
                  type="button"
                  key={event.id}
                  {...draftProps(event)}
                  className={cn(eventClass, "block w-full truncate bg-primary/15 px-1.5 py-0.5 hover:bg-primary/25", replyClass(event), isDraft(event) && draftClass)}
                  onClick={(e) => { e.stopPropagation(); onOpen(date, event, e.currentTarget); }}
                  onDoubleClick={(e) => e.stopPropagation()}
                >
                  {event.summary || t("Untitled")}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className={cn(columns, "relative")} style={{ height: top(DAY_MINUTES) }}>
        <div aria-hidden="true" className="relative text-right text-[10px] text-muted-foreground tabular-nums">
          {Array.from({ length: 23 }, (_, index) => (
            <span key={index} className="absolute right-1.5 -translate-y-1/2" style={{ top: top((index + 1) * 60) }}>{clock((index + 1) * 60)}</span>
          ))}
        </div>
        {days.map((date) => (
          <div key={date} className={cn("relative min-w-0 border-l", date === day && "bg-foreground/[0.03]")}>
            {Array.from({ length: DAY_MINUTES / SLOT_MINUTES }, (_, index) => {
              const time = clock(index * SLOT_MINUTES);
              return (
                <div
                  key={time}
                  data-slot-time={`${date}T${time}`}
                  className={cn(
                    "select-none hover:bg-muted/60",
                    index % 2 === 0 && index > 0 && "border-t",
                  )}
                  style={{ height: top(SLOT_MINUTES) }}
                  onClick={() => onSelect(date)}
                  onDoubleClick={(e) => create({ day: date, time }, e.currentTarget)}
                />
              );
            })}
            {placeEvents(events, date).map(({ event, start, end, column, columns: count }) => (
              <button
                type="button"
                key={event.id}
                {...draftProps(event)}
                className={cn(
                  eventClass,
                  "absolute z-10 flex flex-col border-l-3 border-primary bg-[color-mix(in_oklab,var(--primary)_14%,var(--background))] px-1.5 py-1 shadow-[0_0_0_1px_var(--background)] hover:bg-[color-mix(in_oklab,var(--primary)_22%,var(--background))]",
                  replyClass(event),
                  ownResponse(event) === "needsAction" && "border-l-3 bg-background hover:bg-muted",
                  isDraft(event) && draftClass,
                )}
                style={{ top: top(start) + 1, height: top(end - start) - 2, left: `${(column / count) * 100}%`, width: `calc(${100 / count}% - 2px)` }}
                onClick={(e) => onOpen(date, event, e.currentTarget)}
              >
                <span className={cn("w-full shrink-0 truncate", end - start >= 75 && "line-clamp-2 whitespace-normal wrap-anywhere")}>{event.summary || t("Untitled")}</span>
                <span className={cn("w-full truncate font-normal tabular-nums", end - start < 45 && "sr-only")}>
                  {localDate(new Date(event.start.dateTime!)).slice(11)} – {localDate(new Date(event.end.dateTime!)).slice(11)}
                </span>
              </button>
            ))}
            {date === today && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-destructive" style={{ top: top(nowMinutes) }}>
                <span className="absolute -top-[5px] -left-1 size-2 rounded-full bg-destructive" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
