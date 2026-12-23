import { useState } from "react";
import { Button } from "@libs/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";
import { Input } from "@libs/components/ui/input";
import { Textarea } from "@libs/components/ui/textarea";
import { Checkbox } from "@libs/components/ui/checkbox";
import { useNotify } from "./MemberNotifications";
import { localDate, offsetDay, type CalendarChange, type CalendarEvent } from "./calendar-api";

export function CalendarEventDialog({
  day,
  event,
  onSave,
  onClose,
}: {
  day: string;
  event?: CalendarEvent;
  onSave: (change: CalendarChange) => Promise<void>;
  onClose: () => void;
}) {
  const notify = useNotify();
  const [allDay, setAllDay] = useState(Boolean(event?.start.date));
  const [start, setStart] = useState(
    event?.start.dateTime ? localDate(new Date(event.start.dateTime)) : (event?.start.date ?? day) + "T09:00",
  );
  const [end, setEnd] = useState(
    event?.end.dateTime
      ? localDate(new Date(event.end.dateTime))
      : (event?.end.date ? offsetDay(event.end.date, -1) : day) + "T10:00",
  );
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const readOnly =
    !!event && (!event.organizer?.self || event.locked || (event.eventType && event.eventType !== "default"));
  async function save(change: CalendarChange) {
    if (busy || readOnly) return;
    setBusy(true);
    try {
      await onSave({ ...change, id: event?.id, etag: event?.etag });
      onClose();
    } catch (error) {
      notify("Could not change event", error instanceof Error ? error.message : "Try again.", {
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!busy && !open) onClose();
      }}
    >
      <DialogContent showCloseButton={!busy} className="max-h-[90dvh] overflow-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>
            {deleting
              ? "Delete this event?"
              : readOnly
                ? "Event details"
                : event
                  ? "Edit event"
                  : "New event"}
          </DialogTitle>
          <DialogDescription>
            {deleting ? event?.summary : Intl.DateTimeFormat().resolvedOptions().timeZone}
            {event?.recurringEventId && " · This occurrence only"}
            {event && !readOnly && " · Google will send updates to guests."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (deleting) return void save({ operation: "delete" });
            const data = new FormData(e.currentTarget);
            const from = allDay ? start.slice(0, 10) : new Date(start).toISOString();
            const to = allDay ? offsetDay(end.slice(0, 10), 1) : new Date(end).toISOString();
            if (from >= to)
              return notify("Check the dates", "The event must end after it starts.", { variant: "error" });
            void save({
              operation: event ? "update" : "create",
              summary: String(data.get("summary")),
              allDay,
              start: from,
              end: to,
              location: String(data.get("location")),
              description: String(data.get("description")),
            });
          }}
        >
          <fieldset
            hidden={deleting}
            disabled={deleting || busy || !!readOnly}
            className="space-y-3 text-sm [&_input]:mt-1"
          >
            <label className="block">
              Title
              <Input name="summary" required maxLength={1024} defaultValue={event?.summary} />
            </label>
            <label className="flex items-center gap-2">
              <Checkbox checked={allDay} onCheckedChange={(v) => setAllDay(v === true)} />
              All day
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <label>
                Starts
                <Input
                  required
                  type={allDay ? "date" : "datetime-local"}
                  value={allDay ? start.slice(0, 10) : start}
                  onChange={(e) => setStart(e.target.value + (allDay ? "T09:00" : ""))}
                />
              </label>
              <label>
                Ends
                <Input
                  required
                  type={allDay ? "date" : "datetime-local"}
                  value={allDay ? end.slice(0, 10) : end}
                  onChange={(e) => setEnd(e.target.value + (allDay ? "T10:00" : ""))}
                />
              </label>
            </div>
            <label className="block">
              Location
              <Input name="location" maxLength={1024} defaultValue={event?.location} />
            </label>
            <label className="block">
              Description
              <Textarea
                className="mt-1"
                name="description"
                maxLength={8192}
                defaultValue={event?.description}
              />
            </label>
          </fieldset>
          {!deleting && (
            <div className="flex gap-3 text-sm underline">
              {event?.htmlLink?.startsWith("https://") && (
                <a href={event.htmlLink} target="_blank" rel="noreferrer">
                  Open in Google Calendar
                </a>
              )}
              {event?.hangoutLink?.startsWith("https://meet.google.com/") && (
                <a href={event.hangoutLink} target="_blank" rel="noreferrer">
                  Join meeting
                </a>
              )}
            </div>
          )}
          <DialogFooter>
            {event && !readOnly && !deleting && (
              <Button
                type="button"
                className="mr-auto text-destructive"
                disabled={busy}
                variant="ghost"
                onClick={() => setDeleting(true)}
              >
                Delete
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => (deleting ? setDeleting(false) : onClose())}
            >
              {readOnly ? "Close" : "Cancel"}
            </Button>
            {!readOnly && (
              <Button type="submit" disabled={busy} variant={deleting ? "destructive" : "default"}>
                {deleting ? "Delete event" : event ? "Save changes" : "Create event"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
