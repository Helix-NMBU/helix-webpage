import { useId, useState, type ReactNode } from "react";
import { IconPencil } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { Input } from "@libs/components/ui/input";
import { Textarea } from "@libs/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
import { MemberIconButton } from "./MemberIconButton";
import { useMemberLanguage } from "./MemberLanguage";
import { useNotify } from "./MemberNotifications";

export function TextProperty({
  field,
  name,
  value,
  type = "text",
  maxLength,
  required,
  children,
  onSave,
}: {
  field: string;
  name: string;
  value: string;
  type?: "text" | "email" | "tel" | "multiline";
  maxLength: number;
  required?: boolean;
  children?: ReactNode;
  onSave: (value: string) => Promise<boolean>;
}) {
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const id = useId();
  // Pin the revision and other fields from the moment editing began, even across a background refresh.
  const [edit, setEdit] = useState<{ initial: string; draft: string; save: typeof onSave }>();
  const [busy, setBusy] = useState(false);
  const values = { field: t(field), name };
  const label = t("Edit {field} for {name}", values);
  const input = {
    id,
    required,
    maxLength,
    disabled: busy,
    value: edit?.draft ?? "",
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (edit) setEdit({ ...edit, draft: event.target.value });
    },
  };
  return (
    <Popover
      open={!!edit}
      onOpenChange={(open) => {
        if (!busy) setEdit(open ? { initial: value, draft: value, save: onSave } : undefined);
      }}
    >
      <PopoverTrigger asChild>
        {children ? (
          <button
            type="button"
            aria-label={value ? `${label}, ${value}` : label}
            className={`min-h-7 w-full min-w-0 rounded px-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring ${type === "multiline" ? "whitespace-normal wrap-anywhere in-[td]:h-7 in-[td]:truncate" : "truncate"}`}
          >
            {children}
          </button>
        ) : (
          <MemberIconButton
            icon={IconPencil}
            size="icon-xs"
            label="Edit {field} for {name}"
            values={values}
            className="shrink-0 text-muted-foreground opacity-60 hover:opacity-100 focus-visible:opacity-100"
          />
        )}
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={label} className="w-72 p-3">
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!edit || busy) return;
            setBusy(true);
            try {
              if (await edit.save(edit.draft.trim())) setEdit(undefined);
            } catch (error) {
              notify("Could not save " + field, error instanceof Error ? error.message : "Try again.", {
                variant: "error",
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="text-sm font-medium" htmlFor={id}>
            {values.field}
          </label>
          {type === "multiline" ? <Textarea {...input} rows={4} /> : <Input {...input} type={type} />}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setEdit(undefined)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              disabled={
                busy || !edit || edit.draft.trim() === edit.initial || (required && !edit.draft.trim())
              }
            >
              Save
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
