import { useRef, useState, type ComponentProps, type Ref } from "react";
import { Textarea } from "@libs/components/ui/textarea";
import { cn } from "@libs/lib/utils";

/** Text that is edited where it is shown. Leaving the field or pressing Enter saves it, and Escape brings back the saved text. */
export function InlineField({ label, value, onSave, multiline = false, required = false, className, inputRef, ...props }: {
  label: string; value: string; multiline?: boolean; required?: boolean; inputRef?: Ref<HTMLTextAreaElement>;
  onSave: (value: string) => Promise<boolean>;
} & Pick<ComponentProps<"textarea">, "placeholder" | "maxLength" | "className" | "inputMode">) {
  const [draft, setDraft] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const sending = useRef<string | null>(null);
  async function commit() {
    const next = draft?.trim();
    if (next === undefined || next === sending.current) return;
    if (next === value || required && !next) { setDraft(null); setRefused(false); return; }
    sending.current = next;
    const saved = await onSave(next);
    sending.current = null;
    setRefused(!saved);
    // Keep refused text, and anything typed in the meantime.
    if (saved) setDraft(current => current?.trim() === next ? null : current);
  }
  return <Textarea ref={inputRef} rows={1} aria-label={label} aria-invalid={refused || undefined} value={draft ?? value} spellCheck={multiline}
    onChange={event => setDraft(multiline ? event.target.value : event.target.value.replace(/\n/g, " "))}
    onBlur={() => void commit()}
    onKeyDown={event => {
      if (event.nativeEvent.isComposing) return;
      if (event.key === "Enter" && !multiline) { event.preventDefault(); void commit(); }
      if (event.key === "Escape" && draft !== null) { event.stopPropagation(); setDraft(null); setRefused(false); }
    }}
    className={cn(inlineStyle, className)} {...props} />;
}
export const inlineStyle = "min-h-0 resize-none rounded-md border-0 bg-transparent! px-1.5 py-1 shadow-none transition-colors hover:bg-muted! focus-visible:bg-background! focus-visible:ring-1 focus-visible:ring-ring aria-invalid:text-destructive aria-invalid:ring-0 md:text-sm";
