import { useRef, useState } from "react";
import { IconChevronDown } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@libs/components/ui/dropdown-menu";
import { MAX_IMPORT_BYTES } from "../Finance/budget-import";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { outline } from "./DirectoryControls";
import { PipelineError } from "./repository";

function download(filename: string, csv: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  link.download = filename + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function RecordTransfer<T>({
  kind,
  title,
  template,
  description,
  parse,
  preview,
  saveRecord,
  refresh,
  onDenied,
  exportCsv,
  canImport = true,
}: {
  kind: string;
  title: string;
  template: string[];
  description: string;
  parse: (source: string) => T[];
  preview: (record: T) => React.ReactNode;
  saveRecord: (record: T) => Promise<unknown>;
  refresh: () => Promise<unknown>;
  onDenied: () => void;
  exportCsv?: () => string;
  canImport?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<T[]>([]);
  const [busy, setBusy] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const notify = useNotify();
  async function prepare(file?: File) {
    setPending([]);
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > MAX_IMPORT_BYTES) throw new Error("The CSV exceeds 256 KiB.");
      setPending(parse(await file.text()));
    } catch (error) {
      notify("Could not read CSV", error instanceof Error ? error.message : "Check the file.", {
        variant: "error",
        href: null,
      });
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (busy || !pending.length || !canImport) return;
    setBusy(true);
    let saved = 0;
    try {
      for (const record of pending) {
        await saveRecord(record);
        saved++;
      }
      setOpen(false);
      setPending([]);
    } catch (error) {
      if (error instanceof PipelineError && [401, 403].includes(error.status)) onDenied();
      setPending(pending.slice(saved));
      notify(
        "Import stopped",
        `${saved} of ${pending.length} saved. ${error instanceof Error ? error.message : "Review the remaining records."}`,
        { variant: "error", href: null },
      );
    } finally {
      if (saved) await refresh();
      setBusy(false);
    }
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={trigger} size="sm" variant="outline" className={outline}>
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 15v3a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-3M7 14V3M3.5 6.5 7 3l3.5 3.5M17 3v11m-3.5-3.5L17 14l3.5-3.5" />
            </svg>
            Import / Export
            <IconChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem
            disabled={!canImport}
            onSelect={() => {
              setPending([]);
              setOpen(true);
            }}
          >
            Import from CSV
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!exportCsv} onSelect={() => exportCsv && download(title, exportCsv())}>
            Export view to CSV
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <DialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Import {title}</DialogTitle>
            <DialogDescription>
              {description} Only the columns in the template will be imported.
            </DialogDescription>
          </DialogHeader>
          <Button
            className="w-fit p-0"
            variant="link"
            onClick={() => download(title + "-template", template.join(",") + "\r\n")}
          >
            Download CSV template
          </Button>
          <Input
            aria-label="CSV file"
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={(e) => void prepare(e.target.files?.[0])}
          />
          {!!pending.length && (
            <ul className="max-h-[35vh] divide-y overflow-y-auto rounded-md border text-sm">
              {pending.map((r, i) => (
                <li className="break-words px-3 py-2" key={i}>
                  {preview(r)}
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={busy || !pending.length || !canImport} onClick={() => void save()}>
              Import {pending.length || ""} {pending.length === 1 ? kind : title}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
