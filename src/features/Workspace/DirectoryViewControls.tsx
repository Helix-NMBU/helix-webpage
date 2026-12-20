import { useState, type ReactNode, type ComponentProps } from "react";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import {
  IconAdjustmentsHorizontal,
  IconArrowLeft,
  IconCheck,
  IconChevronRight,
  IconFilter2,
  type TablerIcon,
} from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from "@libs/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { MemberIconButton } from "../MemberPlatform/MemberIconButton";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import type { Choice } from "../ProjectManagement/TaskFields";

export type DirectoryFilter<Key extends string = string> = {
  key: Key;
  label: string;
  icon: TablerIcon;
  choices: ComponentProps<typeof Choice>["options"];
};

export function DirectoryFilterMenu<Key extends string>({
  label,
  filters: available,
  options,
  onChange,
  onReset,
  alignOffset = -68,
}: {
  label: string;
  filters: DirectoryFilter<Key>[];
  options: Record<Key, string>;
  onChange: (key: Key, value: string) => void;
  onReset: () => void;
  alignOffset?: number;
}) {
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Key>();
  function toggle(next: boolean) {
    setCategory(undefined);
    setOpen(next);
  }
  useShortcut("f", () => toggle(true), { description: t(label) });

  const filtered = available.some(({ key }) => options[key] !== "all");
  const current = available.find(({ key }) => key === category);
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <MemberIconButton
          label={label}
          icon={IconFilter2}
          aria-keyshortcuts="F"
          aria-description={filtered ? t("Filters active") : undefined}
          data-active={filtered}
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        alignOffset={alignOffset}
        collisionPadding={10}
        aria-label={t(label)}
        className={`max-h-[80svh] gap-0 overflow-y-auto p-0 ${current ? "w-64" : "w-46"}`}
      >
        <Command key={current?.key ?? "filters"} className="project-filter">
          <div className="flex items-center border-b px-3">
            {current && (
              <MemberIconButton
                size="icon-xs"
                icon={IconArrowLeft}
                label="Back to filters"
                className="-ml-2 mr-1"
                onClick={() => setCategory(undefined)}
              />
            )}
            <CommandInput
              autoFocus
              placeholder={current?.label ?? t("Add filter…")}
              aria-label={current?.label ?? t("Add filter…")}
            />
            {!current && (
              <kbd aria-hidden="true" className="rounded border px-1 text-xs text-muted-foreground">
                F
              </kbd>
            )}
          </div>
          <CommandList className="p-1.5">
            <CommandEmpty>{t("No results found.")}</CommandEmpty>
            {current
              ? current.choices.map(({ value, label, icon }) => (
                  <CommandItem
                    key={value}
                    value={value}
                    keywords={[label]}
                    onSelect={() => {
                      onChange(current.key, value);
                      toggle(false);
                    }}
                  >
                    {icon}
                    <span className="truncate">{label}</span>
                    {options[current.key] === value && (
                      <IconCheck className="ml-auto" aria-label={t("Selected")} />
                    )}
                  </CommandItem>
                ))
              : available.map(({ key, label, icon: Icon }) => (
                  <CommandItem key={key} value={label} onSelect={() => setCategory(key)}>
                    <Icon aria-hidden="true" />
                    {label}
                    <IconChevronRight
                      aria-hidden="true"
                      className={`ml-auto size-3! ${options[key] !== "all" ? "text-primary" : "opacity-60"}`}
                    />
                  </CommandItem>
                ))}
          </CommandList>
        </Command>
        {filtered && !current && (
          <div className="border-t p-1 text-right">
            <Button size="xs" variant="ghost" onClick={onReset}>
              {t("Reset filters")}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export function DirectoryDisplayMenu({
  label,
  customized,
  onReset,
  children,
}: {
  label: string;
  customized: boolean;
  onReset: () => void;
  children: ReactNode;
}) {
  const { t } = useMemberLanguage();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <MemberIconButton label={label} icon={IconAdjustmentsHorizontal} data-active={customized} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={t(label)}
        className="project-display max-h-[80svh] w-[332px] gap-0 overflow-y-auto p-0 text-xs"
      >
        {children}
        <div className="flex justify-end border-t px-2 py-1">
          <Button variant="ghost" size="xs" aria-label={t("Reset view settings")} onClick={onReset}>
            {t("Reset")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
