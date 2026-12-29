import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { IconLayoutKanban, IconList } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";

const layouts = [
  ["list", "List", IconList],
  ["board", "Board", IconLayoutKanban],
] as const;

export function TaskLayoutSwitch({
  value,
  onChange,
  label: groupLabel = "Task layout",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const { t } = useMemberLanguage();
  return (
    <div
      role="group"
      aria-label={t(groupLabel)}
      className="grid grid-cols-2 gap-2"
    >
      {layouts.map(([key, label, Icon]) => (
        <Button
          key={key}
          variant={value === key ? "secondary" : "outline"}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          <Icon aria-hidden="true" className="size-4" />
          {t(label)}
        </Button>
      ))}
    </div>
  );
}
