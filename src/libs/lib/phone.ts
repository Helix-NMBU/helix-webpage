import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
  type PhoneNumber,
} from "libphonenumber-js/min";

const names = new Intl.DisplayNames(["en"], { type: "region" });
export const phoneCountries = getCountries()
  .map((country) => ({
    value: country,
    // ISO region letters map to the two Unicode regional indicators for a flag.
    prefix: String.fromCodePoint(...Array.from(country, (letter) => 0x1f1e6 + letter.charCodeAt(0) - 65)),
    label: names.of(country) ?? country,
    detail: `+${getCountryCallingCode(country)}`,
    keywords: [country],
  }))
  .sort((a, b) => a.label.localeCompare(b.label, "en"));

const norwegianCountryNames = new Intl.DisplayNames(["nb"], { type: "region" });
const norwegianPhoneCountries = phoneCountries
  .map((option) => ({
    ...option,
    label: norwegianCountryNames.of(option.value) ?? option.label,
    keywords: [...option.keywords, option.label],
  }))
  .sort((a, b) => a.label.localeCompare(b.label, "nb"));

export function getPhoneCountries(language: "en" | "nb") {
  return language === "nb" ? norwegianPhoneCountries : phoneCountries;
}

export type PhoneDraft = { country: CountryCode; national: string; changed: boolean };

function countryForPhone(phone: PhoneNumber): CountryCode | undefined {
  return (
    phone.country ??
    (phone.countryCallingCode === getCountryCallingCode("NO")
      ? "NO"
      : getCountries().find((country) => getCountryCallingCode(country) === phone.countryCallingCode))
  );
}

export function splitPhone(value: string): PhoneDraft {
  const normalized = value.trim().replace(/^00/, "+");
  const parsed = parsePhoneNumberFromString(normalized, { defaultCountry: "NO", extract: false });
  const country = parsed ? countryForPhone(parsed) : undefined;
  return {
    country: country ?? "NO",
    national: country && parsed ? String(parsed.nationalNumber) : value,
    changed: false,
  };
}

export function editPhone(value: string, current: PhoneDraft, fixedCountry = false): PhoneDraft {
  const compact = value.replace(/[().\s-]/g, "");
  // Fixed prefixes are also used in mixed numeric fields. Never interpret an
  // account starting with 00 as a foreign phone number.
  if (fixedCountry) {
    return { ...current, national: compact, changed: true };
  }
  if (/^(\+|00)/.test(value.trim())) {
    const parsed = parsePhoneNumberFromString(value.trim().replace(/^00/, "+"), { extract: false });
    const country = parsed ? countryForPhone(parsed) : undefined;
    if (country && parsed?.isPossible() && !parsed.ext)
      return { country, national: String(parsed.nationalNumber), changed: true };
  }
  const national = /^\d*$/.test(compact) ? compact : value;
  return { ...current, national, changed: true };
}

// Keep longer international numbers intact. Only the eight-digit pattern is fixed.
export function formatNational(value: string) {
  if (!/^\d{4,8}$/.test(value)) return value;
  return [value.slice(0, 3), value.slice(3, 5), value.slice(5)].filter(Boolean).join("-");
}

export function savePhone(phone: PhoneDraft, original = ""): string {
  // Do not rewrite an existing number when only another profile field changed.
  if (!phone.changed) return original;
  if (!phone.national.trim()) return "";
  const parsed = parsePhoneNumberFromString(phone.national, {
    defaultCountry: phone.country,
    extract: false,
  });
  if (parsed?.ext || !parsed?.isPossible())
    throw new Error("Enter a valid phone number for the selected country.");
  return parsed.nationalNumber.length === 8
    ? `+${parsed.countryCallingCode} ${formatNational(parsed.nationalNumber)}`
    : parsed.formatInternational();
}
