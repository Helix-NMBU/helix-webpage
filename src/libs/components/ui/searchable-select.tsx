import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { IconCheck, IconSelector } from "@tabler/icons-react";
import { Button } from "./button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { cn } from "@libs/lib/utils";

export type SearchableOption = { value: string; label: string; keywords?: string[]; prefix?: string; detail?: string; searchOnly?: boolean };

// shadcn's Popover + Command combobox composition, shared by profile selectors.
export function SearchableSelect({ id, label, value, options, filter, onChange, placeholder, searchPlaceholder, emptyLabel = "No results found.", disabled, triggerText, className }: {
  id?: string;
  label: string;
  value: string;
  options: SearchableOption[];
  filter?: ComponentProps<typeof Command>["filter"];
  onChange: (value: string) => void;
  placeholder: string;
  searchPlaceholder: string;
  emptyLabel?: string;
  disabled?: boolean;
  triggerText?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const popupId = useId();
  const searchAll = options.some(option => option.searchOnly);
  const query = search.trim().toLowerCase();
  const visibleOptions = !open ? [] : !searchAll ? options : options.filter(option =>
    query ? [option.label, ...(option.keywords ?? []), option.detail].some(text => text?.toLowerCase().includes(query))
      : !option.searchOnly,
  );
  const selected = options.find((option) => option.value === value);
  return <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) setSearch(""); }}>
    <PopoverTrigger asChild>
      <Button id={id} type="button" variant="outline" role="combobox" aria-label={label} aria-description={selected && triggerText ? [selected.label, selected.detail].filter(Boolean).join(" ") : undefined}
        aria-expanded={open} aria-controls={open ? popupId : undefined} aria-haspopup="dialog"
        disabled={disabled} className={cn("h-auto min-h-9 w-full min-w-0 justify-between font-normal", className)}>
        <span className={cn("min-w-0 text-left whitespace-normal", !selected && "text-muted-foreground")}>{triggerText ?? selected?.label ?? placeholder}</span>
        <IconSelector className="size-4 shrink-0 opacity-50" aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverContent id={popupId} aria-label={`${label} options`} className="w-[var(--radix-popover-trigger-width)] min-w-64 max-w-[calc(100vw-2rem)] p-0" align="start">
      <Command label={label} filter={filter} shouldFilter={!searchAll}>
        <CommandInput value={search} onValueChange={setSearch} placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
        <CommandList className="max-h-64 overscroll-contain">
          <CommandEmpty>{emptyLabel}</CommandEmpty>
          <CommandGroup>
            {visibleOptions.map((option) => <CommandItem key={option.value} value={option.value || "__not_set__"}
              keywords={[option.label, ...(option.keywords ?? []), option.detail ?? ""]}
              onSelect={() => { onChange(option.value); setOpen(false); }}>
              <IconCheck className={cn("size-4 shrink-0", value === option.value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
              {option.prefix && <span aria-hidden="true" className="text-base leading-none">{option.prefix}</span>}
              <span className="min-w-0 flex-1 whitespace-normal">{option.label}</span>
              {option.detail && <span className="shrink-0 text-muted-foreground">{option.detail}</span>}
            </CommandItem>)}
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>;
}
