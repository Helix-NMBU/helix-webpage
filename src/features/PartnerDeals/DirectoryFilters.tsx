import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { IconDotsVertical, IconFilter2, IconPlus } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import {
  Command,
  CommandInput,
  CommandList,
  CommandItem,
  CommandGroup,
  CommandEmpty,
} from "@libs/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@libs/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { AddressInput } from "./AddressInput";
import type { Kind } from "./directory-model";
import { Attribute, AttributeList, dashed, segment } from "./DirectoryControls";
import {
  amountField,
  fieldsFor,
  filterOptions,
  needsValue,
  operators,
  type Condition,
  type Field,
  type Rule,
} from "./directory-filters";
import { sponsorLevelLabels, type Organization, type Season } from "./types";

type Props = {
  kind: Kind;
  rules: Rule[];
  any: boolean;
  seasons: Season[];
  companies: Organization[];
  lifetime: boolean;
  onChange: (rules: Rule[], any: boolean) => void;
  depth?: number;
};
const chip =
  "inline-flex max-w-full items-center [&>*+*]:border-l! [&>*+*]:border-border! overflow-hidden rounded-[8px] border text-sm [&_button]:shrink [&_button]:focus-visible:ring-inset";
const wording = (op: string) => (op === "is not empty" ? "not empty" : op === "is empty" ? "empty" : op);

function FilterParts({
  rule,
  number,
  update,
  kind,
  seasons,
  companies,
  lifetime,
}: Pick<Props, "kind" | "seasons" | "companies" | "lifetime"> & {
  rule: Condition;
  number: number;
  update: (next: Condition) => void;
}) {
  const { field, operator, value } = rule;
  const options =
    field === "company" && (operator === "is" || operator === "is not")
      ? companies.map((c) => ({ label: c.name, value: "id:" + c.id, keywords: [c.domain ?? ""] }))
      : filterOptions(field, seasons, Object.values(sponsorLevelLabels));
  const label = "Value " + number;
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" aria-label={"Field " + number} className={segment + " max-w-52"}>
            <Attribute field={field} lifetime={lifetime} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          {fieldsFor(kind).map((f) => (
            <DropdownMenuItem
              key={f}
              onSelect={() => {
                if (f !== field) update({ field: f, operator: operators(f)[0], value: "" });
              }}
            >
              <Attribute field={f} lifetime={lifetime} />
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" aria-label={"Operator " + number} className={segment + " shrink-0!"}>
            {wording(operator)}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-44">
          {operators(field).map((op) => (
            <DropdownMenuItem
              key={op}
              onSelect={() =>
                update({
                  ...rule,
                  operator: op,
                  value: needsValue(op) && !(field === "company" && op !== operator) ? value : "",
                })
              }
            >
              {wording(op)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {needsValue(operator) &&
        (options ? (
          <SearchableSelect
            label={label}
            options={options}
            value={
              field === "company" && value && !value.startsWith("id:")
                ? (options.find((o) => o.label === value)?.value ?? value)
                : value
            }
            placeholder="Select…"
            searchPlaceholder="Search values…"
            onChange={(v) => update({ ...rule, value: v })}
            className={
              segment +
              " min-h-0 w-auto max-w-44 bg-transparent shadow-none dark:bg-transparent [&>svg]:hidden [&>span]:truncate [&>span]:whitespace-nowrap"
            }
          />
        ) : (
          <AddressInput
            aria-label={label}
            type={field === "upcoming" ? "date" : "text"}
            inputMode={amountField(field) ? "decimal" : "text"}
            value={value}
            maxLength={200}
            placeholder={amountField(field) ? "NOK" : "Enter value…"}
            className="h-[26px] w-32 min-w-14 rounded-none border-0 bg-transparent px-2 shadow-none hover:bg-muted focus-visible:ring-inset md:text-sm dark:bg-transparent"
            onValueChange={(v) => update({ ...rule, value: v })}
          />
        ))}
    </>
  );
}

export function DirectoryFilters(props: Props) {
  const { kind, rules, any, lifetime, onChange, depth = 0 } = props;
  const [adding, setAdding] = useState(false);
  const [chosen, setChosen] = useState<Field>();
  const trigger = useRef<HTMLButtonElement>(null);
  const nextFocus = useRef<number | null>(null);
  const container = useRef<HTMLDivElement>(null);
  // A removed filter can stay on screen until the page address changes. Do not return focus to it.
  const removing = useRef(false);
  function focusTrigger() {
    const active = document.activeElement;
    if (!active || active === document.body || active.closest('[role="menu"]')) trigger.current?.focus();
  }
  useLayoutEffect(() => {
    if (!removing.current) return;
    removing.current = false;
    focusTrigger();
  }, [rules.length]);
  function toggle(open: boolean) {
    setAdding(open);
    if (open) setChosen(undefined);
  }
  function remove(index: number) {
    onChange(
      rules.filter((_, i) => i !== index),
      any,
    );
  }
  function finish(operator: string) {
    if (!chosen) return;
    nextFocus.current = needsValue(operator) ? rules.length + 1 : 0;
    onChange([...rules, { field: chosen, operator, value: "" }], any);
    toggle(false);
  }
  return (
    <div ref={container} className="flex min-w-0 flex-wrap items-center gap-1.5">
      {rules.map((rule, i) => {
        const number = i + 1;
        function update(next: Rule) {
          onChange(
            rules.map((r, j) => (i === j ? next : r)),
            any,
          );
        }
        return (
          <Fragment key={i}>
            {i > 0 && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={i === 1 ? "Combine conditions" : "Combine conditions " + number}
                    className="h-7 px-1 font-normal text-muted-foreground"
                  >
                    {any ? "Or" : "And"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onSelect={() => onChange(rules, false)}>And</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onChange(rules, true)}>Or</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <div className={chip} role="group" aria-label={"Filter " + number}>
              {"group" in rule ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" className={segment}>
                      Group · {rule.group.length} {rule.group.length === 1 ? "filter" : "filters"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    aria-label="Filter group"
                    className="max-h-[60dvh] w-[min(31rem,calc(100vw-2rem))] overflow-auto p-3"
                  >
                    <DirectoryFilters
                      {...props}
                      depth={depth + 1}
                      rules={rule.group}
                      any={rule.any}
                      onChange={(group, matchAny) =>
                        group.length ? update({ group, any: matchAny }) : remove(i)
                      }
                    />
                  </PopoverContent>
                </Popover>
              ) : (
                <FilterParts {...props} rule={rule} number={number} update={update} />
              )}
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <MemberIconButton
                    label="Filter {number} options"
                    values={{ number }}
                    size="icon-xs"
                    icon={IconDotsVertical}
                    className="h-[26px] w-6 shrink-0! rounded-none [&_svg]:size-3.5"
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-52"
                  onCloseAutoFocus={(event) => {
                    if (
                      removing.current ||
                      !container.current?.querySelector('[aria-label="Filter ' + number + '"]')
                    ) {
                      event.preventDefault();
                      focusTrigger();
                    }
                  }}
                >
                  <DropdownMenuItem
                    onSelect={() => onChange([...rules.slice(0, i + 1), rule, ...rules.slice(i + 1)], any)}
                  >
                    Duplicate filter
                  </DropdownMenuItem>
                  {depth < 4 && (
                    <DropdownMenuItem onSelect={() => update({ group: [rule], any: false })}>
                      Convert to group
                    </DropdownMenuItem>
                  )}
                  {"group" in rule && (rule.group.length === 1 || rule.any === any) && (
                    <DropdownMenuItem
                      onSelect={() =>
                        onChange([...rules.slice(0, i), ...rule.group, ...rules.slice(i + 1)], any)
                      }
                    >
                      Ungroup filters
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      removing.current = true;
                      remove(i);
                    }}
                  >
                    Delete filter
                  </DropdownMenuItem>
                  {rules.length > 1 && (
                    <DropdownMenuItem
                      onSelect={() => {
                        removing.current = true;
                        onChange([], false);
                      }}
                    >
                      Clear filters
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </Fragment>
        );
      })}
      <Popover open={adding} onOpenChange={toggle}>
        <PopoverTrigger asChild>
          {rules.length ? (
            <MemberIconButton
              ref={trigger}
              size="icon-sm"
              label="Add filter"
              icon={IconPlus}
              variant="outline"
              className={dashed + " w-8 px-0"}
            />
          ) : (
            <Button ref={trigger} size="sm" variant="outline" className={dashed}>
              <IconFilter2 aria-hidden />
              Filter
            </Button>
          )}
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Add filter"
          className="w-64 p-0"
          onCloseAutoFocus={(e) => {
            const value = nextFocus.current;
            nextFocus.current = null;
            if (value === null) return;
            const target = value
              ? container.current?.querySelector<HTMLElement>('[aria-label="Value ' + value + '"]')
              : trigger.current;
            if (target) {
              e.preventDefault();
              target.focus();
            }
          }}
        >
          {chosen ? (
            <Command label="Conditions">
              <CommandInput
                autoFocus
                placeholder="Search conditions…"
                aria-label="Search conditions"
                className="h-9"
              />
              <CommandList>
                <CommandEmpty>No conditions found</CommandEmpty>
                <CommandGroup
                  heading={
                    <span className="flex items-center gap-1">
                      <Attribute field={chosen} lifetime={lifetime} />
                    </span>
                  }
                >
                  {operators(chosen).map((op) => (
                    <CommandItem key={op} value={op} onSelect={() => finish(op)}>
                      {wording(op)}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          ) : (
            <AttributeList fields={fieldsFor(kind)} lifetime={lifetime} onChoose={setChosen} />
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
