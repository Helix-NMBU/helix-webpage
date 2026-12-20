import { expect, it } from "vitest";
import { companyLogo } from "./company-logo";

it.each(["mhtech.no", "www.kongsberg.com", "skf.com", "obos.no", "dnb.no", "nmbu.no"])(
  "uses the website icon for %s even when the project has a logo",
  (host) => {
    expect(companyLogo(host)).toBe(`https://icon.horse/icon/${host}/128?fallback=404`);
  },
);

it("only sends the normalized hostname to the icon service", () => {
  expect(companyLogo("https://MHtech.no.example.org/path?q=x#section")).toBe(
    "https://icon.horse/icon/mhtech.no.example.org/128?fallback=404",
  );
});

it("skips missing, invalid and local websites", () => {
  for (const host of [undefined, "", "localhost", "127.0.0.1", "a.internal", "bad host", "user@mhtech.no"])
    expect(companyLogo(host)).toBeUndefined();
});
