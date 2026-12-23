import { defaultFilter } from "cmdk";
import type { ChangeEvent, ComponentProps } from "react";
import { editPhone, formatNational, getPhoneCountries, type PhoneDraft } from "@libs/lib/phone";
import { cn } from "@libs/lib/utils";
import { ButtonGroup, ButtonGroupText } from "./button-group";
import { Input } from "./input";
import { SearchableSelect } from "./searchable-select";

// Calling codes match from the start, so +44 never suggests +244.
function filterCountry(code: string, search: string, keywords?: string[]) {
  const query = search.trim();
  if (!/^\+?\d+$/.test(query)) return defaultFilter(code, query, keywords);
  const prefix = "+" + query.replace(/^\+/, "");
  return keywords?.some((keyword) => keyword.startsWith(prefix)) ? 1 : 0;
}

type PhoneInputProps = Omit<ComponentProps<"input">, "type" | "value" | "onChange"> & {
  value: PhoneDraft;
  onChange: (value: PhoneDraft) => void;
  countryMode?: "select" | "fixed" | "hidden";
  language?: "en" | "nb";
  uiText?: (text: string) => string;
};

export function PhoneInput({
  value,
  onChange,
  countryMode = "select",
  language = "en",
  uiText = (text) => text,
  disabled,
  className,
  ...props
}: PhoneInputProps) {
  const countries = getPhoneCountries(language);
  const selected = countries.find((option) => option.value === value.country)!;
  const prefix = (
    <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
      <span aria-hidden="true" className="text-base leading-none">
        {selected.prefix}
      </span>
      {selected.detail}
    </span>
  );
  const displayed = countryMode === "hidden" ? value.national : formatNational(value.national);

  function change(event: ChangeEvent<HTMLInputElement>) {
    const field = event.currentTarget;
    const raw = field.value;
    const next = editPhone(raw, value, countryMode !== "select");
    const formatted = countryMode === "hidden" ? next.national : formatNational(next.national);
    if (raw !== formatted) {
      // Keep the caret beside the same digit when separators move during an edit.
      const position = field.selectionStart ?? raw.length;
      const trailing = raw.slice(position).replace(/\D/g, "").length;
      let caret = formatted.length;
      for (let remaining = trailing; remaining && caret; ) {
        if (/\d/.test(formatted[--caret])) remaining--;
      }
      if (
        formatted[caret - 1] === "-" &&
        (event.nativeEvent as InputEvent).inputType === "deleteContentBackward"
      )
        caret--;
      field.value = formatted;
      field.setSelectionRange(caret, caret);
    }
    onChange(next);
  }

  return (
    <ButtonGroup
      className="w-full min-w-0"
      aria-label={countryMode === "hidden" ? undefined : uiText("Phone number")}
    >
      {countryMode === "hidden" ? null : countryMode === "fixed" ? (
        <ButtonGroupText className="shrink-0" title={selected.label}>
          {prefix}
        </ButtonGroupText>
      ) : (
        <SearchableSelect
          label={uiText("Phone country")}
          options={countries}
          filter={filterCountry}
          value={value.country}
          disabled={disabled}
          triggerText={prefix}
          placeholder={uiText("Country")}
          searchPlaceholder={uiText("Search countries...")}
          emptyLabel={uiText("No results found.")}
          className={cn("h-9 min-h-0 w-auto gap-1 px-2", className)}
          onChange={(code) => onChange({ ...value, country: code as PhoneDraft["country"], changed: true })}
        />
      )}
      <Input
        type="tel"
        autoComplete="tel-national"
        maxLength={100}
        placeholder="xxx-xx-xxx"
        {...props}
        className={cn("tabular-nums", className)}
        disabled={disabled}
        value={displayed}
        onChange={change}
      />
    </ButtonGroup>
  );
}
