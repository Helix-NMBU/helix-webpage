import type { ReactNode } from "react";
import { SearchableSelect } from "@libs/components/ui/searchable-select";

export type PipelineMember = { id: string; name: string; business?: boolean };

export function DealAssignee({
  members,
  value,
  onChange,
  label,
  disabled,
  className,
  children,
}: {
  members: PipelineMember[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <SearchableSelect
      label={label}
      value={value}
      options={[
        { value: "", label: "Unassigned" },
        ...members.map((member) => ({
          value: member.id,
          label: member.name,
          searchOnly: !member.business,
        })),
      ]}
      onChange={onChange}
      disabled={disabled}
      placeholder="Assignee"
      triggerText={children ?? (value ? undefined : "Assignee")}
      searchPlaceholder="Find someone…"
      emptyLabel="No matching Helix members."
      className={className}
    />
  );
}
