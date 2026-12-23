import { describe, expect, it } from "vitest";
import { editPhone, formatNational, phoneCountries, savePhone, splitPhone } from "@libs/lib/phone";
import { nmbuStudyFieldLabel, nmbuStudyFields } from "./nmbu-study-fields";

describe("profile phone country handling", () => {
  it("offers country names and calling codes, including countries sharing a code", () => {
    expect(phoneCountries.length).toBeGreaterThan(230);
    for (const [code, label, calling] of [["NO", "Norway", "+47"], ["GB", "United Kingdom", "+44"], ["US", "United States", "+1"], ["CA", "Canada", "+1"]]) {
      expect(phoneCountries.find(country => country.value === code)).toMatchObject({ label, detail: calling });
    }
  });
  it.each(["46318917", "+47 463 18 917", "0047 46318917", "office 123 ext 4", ""])("keeps an untouched stored number unchanged: %s", (original) => {
    expect(savePhone(splitPhone(original), original)).toBe(original);
  });
  it("formats progressively and preserves numbers longer than eight digits", () => {
    expect(phoneCountries.find(option => option.value === "NO")?.prefix).toBe("🇳🇴");
    expect(["", "1", "123", "1234", "12345", "123456", "12345678", "1234567890"].map(formatNational))
      .toEqual(["", "1", "123", "123-4", "123-45", "123-45-6", "123-45-678", "1234567890"]);
    const phone = editPhone("123-45-678", splitPhone(""));
    expect(phone.national).toBe("12345678");
    expect(savePhone(phone)).toBe("+47 123-45-678");
    expect(savePhone({ ...phone, country: "DK" })).toBe("+45 123-45-678");
  });
  it("detects the country of existing and pasted international numbers", () => {
    expect(splitPhone("+47 12345678")).toMatchObject({ country: "NO", national: "12345678" });
    expect(splitPhone("+44 20 7946 0018")).toMatchObject({ country: "GB", national: "2079460018" });
    const pasted = editPhone("0044 20 7946 0018", splitPhone(""));
    expect(pasted).toMatchObject({ country: "GB", national: "2079460018", changed: true });
    expect(savePhone(pasted, "")).toBe("+44 20 7946 0018");
    expect(splitPhone("+1 416 555 0123").country).toBe("CA");
  });
  it("uses the selected country and handles national trunk prefixes", () => {
    expect(savePhone({ country: "GB", national: "020 7946 0018", changed: true }, "")).toBe("+44 20 7946 0018");
    expect(savePhone({ country: "NO", national: "46318917", changed: true }, "")).toBe("+47 463-18-917");
  });
  it("rejects incomplete numbers and allows clearing the optional phone field", () => {
    expect(() => savePhone({ country: "NO", national: "123", changed: true }, "old")).toThrow("valid phone number");
    expect(savePhone({ country: "NO", national: "", changed: true }, "old")).toBe("");
  });
});

describe("NMBU study field names", () => {
  it("finds English names from Norwegian names and retains an unmatched existing value", () => {
    expect(nmbuStudyFieldLabel("Industriell økonomi")).toBe("Industrial Economics");
    expect(nmbuStudyFieldLabel("Teknologi og produktutvikling")).toBe("Technology and Product Development");
    expect(nmbuStudyFieldLabel("Anvendt robotikk")).toBe("Applied Robotics");
    expect(nmbuStudyFieldLabel("Existing specialist programme")).toBe("Existing specialist programme");
  });
  it("includes fields across NMBU faculties, not only engineering or English-taught programmes", () => {
    const fields = nmbuStudyFields.map(field => field.label);
    for (const label of ["Veterinary Nursing", "Veterinary Medicine", "Animal Science", "Plant Sciences", "Urban and Regional Planning", "Public Health", "Economics", "Teacher Education in Natural Sciences"]) expect(fields).toContain(label);
    expect(new Set(fields).size).toBe(fields.length);
  });
});
