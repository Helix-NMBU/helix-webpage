import { describe, expect, it } from "vitest";
import { driveFileTitle, driveFolderLink, driveLink } from "./drive-files";

const id = "1IOQtvXwYiWLc4t3sa9pEbPeOpgUt1XTk";
// The same rule as the url check in migration 120.
const stored = /^https:\/\/(drive|docs)[.]google[.]com\/[A-Za-z0-9_/?=&.#-]+$/;

describe("Google Drive links", () => {
  it.each([
    [`https://drive.google.com/file/d/${id}/view?usp=drive_link`, `https://drive.google.com/file/d/${id}/view`, "file"],
    [`https://drive.google.com/file/d/${id}/view?usp=sharing&resourcekey=0-abc`, `https://drive.google.com/file/d/${id}/view?resourcekey=0-abc`, "file"],
    [`https://drive.google.com/drive/u/1/folders/${id}?usp=sharing`, `https://drive.google.com/drive/folders/${id}`, "folder"],
    [`https://drive.google.com/open?id=${id}&usp=drive_fs`, `https://drive.google.com/open?id=${id}`, "file"],
    // Word files open in Google Docs with extra parameters.
    [`https://docs.google.com/document/d/${id}/edit?usp=sharing&ouid=111&rtpof=true&sd=true`, `https://docs.google.com/document/d/${id}/edit`, "document"],
    [` https://docs.google.com/document/u/0/d/${id}/edit?tab=t.0a1b#heading=h.x `, `https://docs.google.com/document/d/${id}/edit?tab=t.0a1b`, "document"],
    [`https://docs.google.com/a/helixnmbu.no/spreadsheets/d/${id}/edit#gid=42`, `https://docs.google.com/spreadsheets/d/${id}/edit?gid=42#gid=42`, "spreadsheet"],
    [`https://docs.google.com/spreadsheets/d/${id}/edit?gid=7#gid=7`, `https://docs.google.com/spreadsheets/d/${id}/edit?gid=7#gid=7`, "spreadsheet"],
    [`https://docs.google.com/presentation/d/${id}/edit?slide=id.p1`, `https://docs.google.com/presentation/d/${id}/edit`, "presentation"],
    [`https://docs.google.com/forms/d/${id}/viewform`, `https://docs.google.com/forms/d/${id}/edit`, "form"],
  ])("keeps the target of %s", (link, url, kind) => {
    expect(driveLink(link)).toEqual({ url, kind });
    expect(url).toMatch(stored);
    expect(driveLink(url)).toEqual({ url, kind });
  });

  it.each([
    "", "S27 report", "javascript:alert(1)", `http://drive.google.com/file/d/${id}/view`, `https://drive.google.com.example.com/file/d/${id}/view`,
    `https://user:secret@drive.google.com/file/d/${id}/view`, "https://drive.google.com/drive/my-drive", "https://drive.google.com/open",
    `https://docs.google.com/forms/d/e/${id}/viewform`, `https://docs.google.com/unknown/d/${id}/edit`, "https://helixnmbu.no",
  ])("rejects %s", link => { expect(() => driveLink(link)).toThrow("Google Drive"); });

  it("accepts only a folder as the project's folder, and only a usable name", () => {
    expect(driveFolderLink(`https://drive.google.com/drive/folders/${id}`)).toContain(id);
    expect(() => driveFolderLink(`https://drive.google.com/file/d/${id}/view`)).toThrow("folder");
    expect(() => driveFolderLink("nonsense")).toThrow("folder");
    expect(driveFileTitle("  Brake report ")).toBe("Brake report");
    for (const title of ["  ", "x".repeat(201)]) expect(() => driveFileTitle(title)).toThrow("name");
  });
});
