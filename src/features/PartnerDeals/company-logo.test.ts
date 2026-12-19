import { existsSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { companyLogo } from "./company-logo";

it("resolves the packaged site icons with and without www", () => {
  const files = readdirSync(new URL("../../../public/company-logos/", import.meta.url));
  for (const file of files.filter((name) => name.endsWith(".webp"))) {
    const host = file.slice(0, -5);
    expect(companyLogo(host)).toEqual({ src: "/company-logos/" + file, dark: false });
    expect(companyLogo("https://www." + host + "/about")).toEqual(companyLogo(host));
  }
});

it("only matches verified sponsor hosts and keeps unrelated websites on the normal lookup", () => {
  const sponsors = [
    "kongsberg.com", "mhtech.no", "necia.no", "norbygg.no", "norskkranpartner.no",
    "nunmbu.no", "sealengineering.no", "skf.com", "vuleng.no",
  ];
  for (const host of sponsors) {
    const logo = companyLogo(host);
    expect(logo?.dark).toBe(true);
    expect(existsSync(new URL("../../../public" + logo?.src, import.meta.url))).toBe(true);
  }
  expect(companyLogo("https://mhtech.no.example.org/path?q=x")?.src).toBe(
    "https://icon.horse/icon/mhtech.no.example.org/128?fallback=404",
  );
  for (const host of ["", "localhost", "127.0.0.1", "a.internal", "bad host", "user@mhtech.no"])
    expect(companyLogo(host)).toBeUndefined();
});
