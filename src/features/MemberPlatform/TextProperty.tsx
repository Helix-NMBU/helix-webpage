import { useId, useRef, useState, type ReactNode } from "react";
import { IconPencil } from "@tabler/icons-react";
import { Button } from "@libs/components/ui/button";
import { PhoneInput } from "@libs/components/ui/phone-input";
import { savePhone, splitPhone, type PhoneDraft } from "@libs/lib/phone";
import { Input } from "@libs/components/ui/input";
import { Textarea } from "@libs/components/ui/textarea";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@libs/components/ui/popover";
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
  inline,
  linkedValue,
  onSave,
}: {
  field: string;
  name: string;
  value: string;
  type?: "text" | "email" | "tel" | "multiline";
  maxLength: number;
  required?: boolean;
  children?: ReactNode;
  inline?: boolean;
  linkedValue?: ReactNode;
  onSave: (value: string) => Promise<boolean>;
}) {
  const { t, language } = useMemberLanguage();
  const notify = useNotify();
  const id = useId();
  // Pin the revision and other fields from the moment editing began, even across a background refresh.
  const [edit, setEdit] = useState<{ initial: string; draft: string; phone?: PhoneDraft; save: typeof onSave }>();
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
  const dirty = edit?.phone ? edit.phone.changed : edit && edit.draft.trim() !== edit.initial;
  const saving = useRef(false);
  async function save() {
    if (!edit || saving.current) return;
    let next: string;
    try {
      next = edit.phone ? savePhone(edit.phone, edit.initial) : edit.draft.trim();
    } catch (error) {
      notify(t("Check your phone number"), t((error as Error).message), { variant: "error" });
      document.getElementById(id)?.focus();
      return;
    }
    if (next === edit.initial) {
      setEdit(undefined);
      return;
    }
    if (required && !next) {
      notify("Could not save " + field, "Enter a value.", { variant: "error" });
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      if (await edit.save(next)) setEdit(undefined);
    } catch (error) {
      notify("Could not save " + field, error instanceof Error ? error.message : "Try again.", {
        variant: "error",
      });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  const trigger = (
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
          className="shrink-0 text-muted-foreground opacity-60 hover:opacity-100 focus-visible:opacity-100 in-[td]:group-hover:opacity-100"
        />
      )}
    </PopoverTrigger>
  );
  const content = (
    <>
      {linkedValue && <div className="min-w-0 flex-1 truncate">{linkedValue}</div>}
      {trigger}
    </>
  );
  return (
    <Popover
      open={!!edit}
      onOpenChange={(open) => {
        if (!busy) setEdit(open ? {
          initial: value, draft: value, save: onSave,
          phone: type === "tel" ? splitPhone(value) : undefined,
        } : undefined);
      }}
    >
      {inline ? (
        <PopoverAnchor asChild>
          <div className="flex h-7 w-full min-w-0 items-center gap-1">{content}</div>
        </PopoverAnchor>
      ) : (
        content
      )}
      <PopoverContent
        align="start"
        aria-label={label}
        sideOffset={inline ? -28 : 4}
        onOpenAutoFocus={type === "tel" ? event => {
          event.preventDefault();
          document.getElementById(id)?.focus();
        } : undefined}
        className={
          inline
            ? "w-(--radix-popover-trigger-width) rounded-md p-0 ring-2 ring-primary duration-0 " + (type === "tel" ? "min-w-60" : "min-w-36")
            : "w-72 p-3"
        }
        onInteractOutside={
          inline
            ? (e) => {
                if (dirty) {
                  e.preventDefault();
                  void save();
                }
              }
            : undefined
        }
      >
        <form
          className={inline ? "" : "space-y-2"}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className={inline ? "sr-only" : "text-sm font-medium"} htmlFor={id}>
            {values.field}
          </label>
          {edit?.phone ? (
            <PhoneInput
              id={id}
              language={language}
              uiText={t}
              disabled={busy}
              maxLength={maxLength}
              value={edit.phone}
              onChange={phone => setEdit({ ...edit, phone })}
              className={inline ? "h-7 px-1.5 shadow-none md:text-[13px]" : undefined}
            />
          ) : type === "multiline" ? (
            <Textarea {...input} rows={4} />
          ) : (
            <Input
              {...input}
              type={type}
              className={
                inline ? "h-7 border-0 px-1.5 shadow-none focus-visible:ring-0 md:text-[13px]" : undefined
              }
            />
          )}
          {(!inline || type === "multiline") && (
            <div className={"flex justify-end gap-2" + (inline ? " p-1" : "")}>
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
                  busy || !dirty || (required && !edit?.draft.trim())
                }
              >
                Save
              </Button>
            </div>
          )}
        </form>
      </PopoverContent>
    </Popover>
  );
}
