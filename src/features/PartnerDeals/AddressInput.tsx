import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { Input } from "@libs/components/ui/input";

/**
 * A text field saved in the page address. The router can apply a change after the next
 * key press, so show what was typed until the address catches up.
 */
export function AddressInput({
  value,
  onValueChange,
  ...props
}: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const sent = useRef<string[]>([]);
  const latest = useRef(draft);
  latest.current = draft;
  useLayoutEffect(() => {
    const index = sent.current.indexOf(value);
    // An earlier key press arrived. Anything else is the final text or a change from outside.
    if (index >= 0 && value !== latest.current) {
      sent.current.splice(0, index + 1);
      return;
    }
    sent.current = [];
    setDraft(undefined);
  }, [value]);
  return (
    <Input
      {...props}
      value={draft ?? value}
      onChange={(event) => {
        const next = event.target.value;
        sent.current.push(next);
        setDraft(next);
        onValueChange(next);
      }}
    />
  );
}
