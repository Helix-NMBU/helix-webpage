import { describe, expect, it } from "vitest";
import { guideCatalog } from "./user-guide";

describe("User Guide without a browser", () => {
  it("returns localized content and a stable citation in either language", () => {
    const en = guideCatalog("en", []).find("language")!;
    const nb = guideCatalog("nb", []).find("language")!;
    expect(en.href).toBe("/user-guide#language");
    expect(nb.href).toBe(en.href);
    expect(nb.language).toBe("nb");
    expect(nb.text).toContain("Språk i CV-skjemaet");
    expect(guideCatalog("nb", []).search("BOKMÅL   innstillinger")).toContainEqual(nb);
    expect(en.text).toContain("Select Settings.");
    expect(en.text).toContain(en.help);
  });

  it("filters restricted topics before search and direct lookup", () => {
    const article = { title: "Restricted", introduction: "Only members with access", steps: ["Open it"], result: "Done", help: "Ask" };
    const source = [{ id: "restricted", feature: "recruitment.manage", en: article, nb: article }];
    const denied = guideCatalog("en", [], source);
    expect(denied.find("restricted")).toBeUndefined();
    expect(denied.search("")).toEqual([]);
    expect(denied.search("Restricted")).toEqual([]);
    const allowed = guideCatalog("en", ["recruitment.manage"], source);
    expect(allowed.find("restricted")?.href).toBe("/user-guide#restricted");
  });
});
