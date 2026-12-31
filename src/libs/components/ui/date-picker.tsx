import { useId, useRef, useState, type ReactNode } from "react";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from "@ui-sdk/react/calendar";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { cn } from "@libs/lib/utils";

export function DatePicker({
  label,
  value,
  onChange,
  disabled = false,
  placeholder = "Set date",
  className,
  onOpen,
  onError,
  locale = "en-GB",
  format,
  icon,
  clearable = true,
  text = (value) => value,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void | Promise<boolean | void>;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  onOpen?: () => void;
  onError?: (error: unknown) => void;
  locale?: string;
  /** Replaces the default "20 Oct 2026" on the button. */
  format?: (value: string) => string;
  /** Shown before the date. */
  icon?: ReactNode;
  /** Turn off for a date that must have a value. */
  clearable?: boolean;
  /** Translates the picker's own wording. */
  text?: (value: string) => string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false),
    [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(value);
  const savingRef = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  async function choose(next: string | null) {
    if (disabled || savingRef.current) return;
    setSelected(next);
    setSaving(true);
    savingRef.current = true;
    try {
      if ((await onChange(next)) !== false) setOpen(false);
      else setSelected(value);
    } catch (error) {
      setSelected(value);
      onError?.(error);
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (saving) return;
        if (next) {
          setSelected(value);
          onOpen?.();
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled || saving}
          id={id}
          aria-label={label}
          aria-labelledby={`${id} ${id}-date`}
          className={cn(
            "h-auto min-h-6 justify-start px-1 py-0.5 text-left font-normal",
            !value && "text-muted-foreground",
            className,
          )}
        >
          {icon}
          <span id={id + "-date"} className={value || placeholder ? undefined : "sr-only"}>{value
            ? format?.(value) ?? new Intl.DateTimeFormat(locale, {
                day: "numeric",
                month: "short",
                year: "numeric",
              }).format(new Date(`${value}T12:00:00`))
            : placeholder}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={content}
        align="start"
        className="w-72 p-3"
        aria-label={`${label} ${text("calendar")}`}
        onOpenAutoFocus={(event) => {
          const day = content.current?.querySelector<HTMLElement>(
            '[role="gridcell"][tabindex="0"]',
          );
          if (day) {
            event.preventDefault();
            day.focus();
          }
        }}
      >
        <Calendar
          aria-label={`${label} ${text("calendar")}`}
          value={selected}
          onValueChange={(next) => {
            if (typeof next === "string") void choose(next);
          }}
          locale={locale}
          weekStartsOn={1}
          fixedWeeks
          disabled={disabled || saving}
        >
          <div className="mb-2 flex items-center justify-between">
            <CalendarPrevious
              render={<Button type="button" variant="ghost" size="icon-xs" />}
              aria-label={text("Previous month")}
            >
              <IconChevronLeft aria-hidden="true" />
            </CalendarPrevious>
            <CalendarHeading className="text-sm font-medium first-letter:uppercase" />
            <CalendarNext
              render={<Button type="button" variant="ghost" size="icon-xs" />}
              aria-label={text("Next month")}
            >
              <IconChevronRight aria-hidden="true" />
            </CalendarNext>
          </div>
          <CalendarGrid className="w-full table-fixed border-separate border-spacing-0.5 text-sm">
            <CalendarWeekdays>
              {(index) => (
                <CalendarWeekday
                  index={index}
                  className="h-8 text-xs font-normal text-muted-foreground"
                />
              )}
            </CalendarWeekdays>
            <CalendarWeeks>
              {(cell) => (
                <CalendarDay
                  value={cell.date}
                  className="h-8 cursor-pointer rounded-md p-0 text-center outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[today]:font-semibold data-[outside]:text-muted-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                />
              )}
            </CalendarWeeks>
          </CalendarGrid>
        </Calendar>
        {value && clearable && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2 w-full"
            disabled={disabled || saving}
            onClick={() => void choose(null)}
          >
            {text("Clear date")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
