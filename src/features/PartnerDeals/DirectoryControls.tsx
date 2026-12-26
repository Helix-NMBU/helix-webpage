import { useState, type ReactNode } from "react";
import {
  IconArrowsSort,
  IconSortAscending,
  IconSortDescending,
  IconX,
  IconArrowUp,
  IconBuilding,
  IconCalendar,
  IconCoin,
  IconMail,
  IconPhone,
  IconBriefcase,
  IconListDetails,
  IconUsers,
  IconWorld,
  IconTextCaption,
  IconTag,
  IconLayoutKanban,
  IconAlignLeft,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  Command,
  CommandInput,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandEmpty,
} from "@libs/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "@libs/components/ui/dropdown-menu";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { fieldsFor, labels, type Field, type Sort } from "./directory-filters";
import type { Kind } from "./directory-model";

export const outline =
  "h-7 gap-1.5 rounded-[8px] border-border bg-transparent px-2 text-sm font-[450] tracking-[-0.008em] shadow-none dark:border-border dark:bg-transparent dark:hover:bg-muted [&_svg]:stroke-[1.65]";
export const dashed =
  outline +
  " border-dashed bg-muted/60 text-muted-foreground hover:text-foreground dark:bg-muted/55 dark:text-muted-foreground/85 dark:hover:text-foreground";
export const segment =
  "h-[26px] min-w-0 gap-1.5 rounded-none border-0 px-2 text-sm font-[450] tracking-[-0.008em] focus-visible:ring-inset";
export const attributeIcons = {
  name: IconTextCaption,
  company: IconBuilding,
  domain: IconWorld,
  jobTitle: IconBriefcase,
  email: IconMail,
  phone: IconPhone,
  upcoming: IconCalendar,
  levels: IconTag,
  status: IconListDetails,
  seasons: IconListDetails,
  cash: IconCoin,
  total: IconCoin,
  inKind: IconCoin,
  team: IconUsers,
  description: IconAlignLeft,
  openDeals: IconLayoutKanban,
  deals: IconLayoutKanban,
};
export function attributeName(field: Field, lifetime = false) {
  if (lifetime && field === "total") return "Lifetime Value";
  return labels[field].replace(/ [a-z]/g, (s) => s.toUpperCase());
}
export function Attribute({ field, lifetime }: { field: Field; lifetime?: boolean }) {
  const Icon = attributeIcons[field];
  return (
    <>
      <Icon aria-hidden stroke={1.65} className="size-4 shrink-0 opacity-90" />
      <span className="truncate">{attributeName(field, lifetime)}</span>
    </>
  );
}
export function AttributeList({
  fields,
  lifetime,
  onChoose,
  children,
}: {
  fields: Field[];
  lifetime?: boolean;
  onChoose: (field: Field) => void;
  children?: ReactNode;
}) {
  return (
    <FieldList
      fields={fields}
      onChoose={onChoose}
      nameOf={(field) => attributeName(field, lifetime)}
      renderField={(field) => <Attribute field={field} lifetime={lifetime} />}
    >
      {children}
    </FieldList>
  );
}

type FieldOptions<F extends string> = {
  fields: F[];
  nameOf: (field: F) => string;
  renderField: (field: F) => ReactNode;
};
function FieldList<F extends string>({
  fields,
  onChoose,
  nameOf,
  renderField,
  children,
}: FieldOptions<F> & {
  onChoose: (field: F) => void;
  children?: ReactNode;
}) {
  return (
    <Command label="Attributes">
      <CommandInput
        autoFocus
        placeholder="Search attributes…"
        aria-label="Search attributes"
        className="h-9"
      />
      <CommandList className="max-h-[min(20rem,55dvh)]">
        <CommandEmpty>No attributes found</CommandEmpty>
        <CommandGroup>
          {fields.map((field) => (
            <CommandItem
              key={field}
              value={field}
              keywords={[nameOf(field)]}
              onSelect={() => onChoose(field)}
            >
              {renderField(field)}
            </CommandItem>
          ))}
        </CommandGroup>
        {children}
      </CommandList>
    </Command>
  );
}

export function DirectorySort({
  kind,
  sorts,
  lifetime,
  onChange,
}: {
  kind: Kind;
  sorts: Sort[];
  lifetime: boolean;
  onChange: (v: Sort[]) => void;
}) {
  return (
    <RecordSort
      fields={fieldsFor(kind)}
      sorts={sorts}
      onChange={onChange}
      nameOf={(field) => attributeName(field, lifetime)}
      renderField={(field) => <Attribute field={field} lifetime={lifetime} />}
    />
  );
}

export type RecordOrder<F extends string> = { field: F; descending: boolean };
export function RecordSort<F extends string>({
  fields,
  sorts,
  onChange,
  nameOf,
  renderField,
}: FieldOptions<F> & {
  sorts: RecordOrder<F>[];
  onChange: (v: RecordOrder<F>[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState<F>();
  const available = fields.filter((f) => !sorts.some((s) => s.field === f));
  const first = sorts[0];
  const Direction = first?.descending ? IconSortDescending : IconSortAscending;
  function toggle(next: boolean) {
    setOpen(next);
    setAdding(false);
    setChosen(undefined);
  }
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className={first ? outline : dashed}>
          {first ? (
            <>
              <Direction className="text-muted-foreground" aria-hidden />
              <span className="text-muted-foreground">Sorted by</span>
              {nameOf(first.field)}
              {sorts.length > 1 && " +" + (sorts.length - 1)}
            </>
          ) : (
            <>
              <IconArrowsSort aria-hidden />
              Sort
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Sort records"
        className="w-fit min-w-60 max-w-[calc(100vw-1.5rem)] gap-1 p-0"
      >
        {chosen ? (
          <Command label="Sort direction">
            <CommandInput
              autoFocus
              aria-label="Search directions"
              placeholder="Search directions…"
              className="h-9"
            />
            <CommandList className="p-1">
              <CommandGroup heading={nameOf(chosen)}>
                {[false, true].map((descending) => (
                  <CommandItem
                    key={String(descending)}
                    onSelect={() => {
                      onChange([...sorts, { field: chosen, descending }]);
                      toggle(false);
                    }}
                  >
                    {descending ? <IconSortDescending aria-hidden /> : <IconSortAscending aria-hidden />}
                    {descending ? "Descending" : "Ascending"}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        ) : !first || adding ? (
          <FieldList fields={available} onChoose={setChosen} nameOf={nameOf} renderField={renderField} />
        ) : (
          <div className="max-h-[60dvh] overflow-auto p-1.5">
            {sorts.map((sort, i) => {
              const name = nameOf(sort.field);
              function replace(next: RecordOrder<F>) {
                onChange(sorts.map((s, j) => (j === i ? next : s)));
              }
              return (
                <div key={sort.field} className="flex items-center gap-1 py-0.5">
                  {i > 0 && (
                    <MemberIconButton
                      size="icon-xs"
                      icon={IconArrowUp}
                      label="Move {name} sort up"
                      values={{ name }}
                      onClick={() => {
                        const next = [...sorts];
                        next.splice(i, 1);
                        next.splice(i - 1, 0, sort);
                        onChange(next);
                      }}
                    />
                  )}
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="min-w-0 flex-1 justify-start px-1.5 font-normal"
                      >
                        {renderField(sort.field)}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-56">
                      {[sort.field, ...available].map((field) => (
                        <DropdownMenuItem key={field} onSelect={() => replace({ ...sort, field })}>
                          {renderField(field)}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className={outline}>
                        {sort.descending ? "Descending" : "Ascending"}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      {[false, true].map((descending) => (
                        <DropdownMenuItem
                          key={String(descending)}
                          onSelect={() => replace({ ...sort, descending })}
                        >
                          {descending ? "Descending" : "Ascending"}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <MemberIconButton
                    size="icon-xs"
                    label="Remove {name} sort"
                    values={{ name }}
                    icon={IconX}
                    onClick={() => {
                      onChange(sorts.filter((_, j) => i !== j));
                      if (sorts.length === 1) toggle(false);
                    }}
                  />
                </div>
              );
            })}
            {!!available.length && (
              <Button
                size="sm"
                variant="ghost"
                className="w-full justify-start text-muted-foreground"
                onClick={() => setAdding(true)}
              >
                Add sort
              </Button>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
