import { createReactComponent, IconLayoutKanban, IconList, type TablerIcon } from "@tabler/icons-react";
import { cn } from "@libs/lib/utils";
import { useMemberLanguage } from "./MemberLanguage";
import { MemberIconButton } from "./MemberIconButton";

type ViewOption<T extends string> = { value: T; label: string; icon: TablerIcon };

// Tabler has no Gantt icon.
const IconGantt = createReactComponent("outline", "gantt", "Gantt", [
  ["path", { d: "M4 4v16h16", key: "axis" }],
  ["path", { d: "M8 6h6", key: "first" }],
  ["path", { d: "M11 11h7", key: "second" }],
  ["path", { d: "M8 16h5", key: "third" }],
]);

export const taskLayouts = [
  { value: "list", label: "List", icon: IconList },
  { value: "board", label: "Board", icon: IconLayoutKanban },
] as const;
export const projectLayouts = [
  ...taskLayouts,
  { value: "timeline", label: "Timeline", icon: IconGantt },
] as const;

export function ViewSwitch<T extends string>({
  label,
  options,
  value,
  onChange,
  compact,
}: {
  label: string;
  options: readonly ViewOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  compact?: boolean;
}) {
  const { t } = useMemberLanguage();
  return (
    <div
      role="group"
      aria-label={t(label)}
      className={cn("flex shrink-0 overflow-hidden rounded-full bg-foreground/5", compact ? "h-7" : "h-8")}
    >
      {options.map((option) => (
        <MemberIconButton
          key={option.value}
          icon={option.icon}
          label={option.label}
          aria-pressed={option.value === value}
          className={cn(
            "h-full rounded-none border-0 text-muted-foreground first:rounded-l-full last:rounded-r-full hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset active:not-aria-[haspopup]:translate-y-0 aria-pressed:bg-foreground/12 aria-pressed:text-foreground",
            compact ? "w-8" : "w-9",
          )}
          onClick={() => {
            if (option.value !== value) onChange(option.value);
          }}
        />
      ))}
    </div>
  );
}
