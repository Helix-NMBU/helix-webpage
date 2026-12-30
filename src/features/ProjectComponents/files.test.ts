import { expect, it } from "vitest";
import { fileRows, type ComponentFiles } from "./files";

const make = { source: "make" } as const, buy = { source: "buy" } as const;
const none: ComponentFiles = { files: [], notNeeded: [] };
const file = (kind: "cad" | "drawing", conceptId = "a") => ({ id: kind + conceptId, conceptId, kind, title: kind, url: "https://drive.google.com/open?id=1234567890" });
const kinds = (...input: Parameters<typeof fileRows>) => fileRows(...input).map(row => row.kind);

it("asks for drawings and production files only when something is made", () => {
  expect(kinds("a", [], none)).toEqual(["cad", "drawing", "production", "report"]);
  expect(kinds("a", [buy, make], none)).toEqual(["cad", "drawing", "production", "report"]);
  expect(kinds("a", [buy], none)).toEqual(["cad", "report"]);
  // A linked file is never out of sight.
  expect(kinds("a", [buy], { ...none, files: [file("drawing")] })).toEqual(["cad", "drawing", "report"]);
});

it("completes a row with a file or as not needed, for its own concept", () => {
  const done = (conceptId: string) => fileRows(conceptId, [make], { files: [file("cad"), file("drawing", "b")], notNeeded: [{ conceptId: "a", kind: "report" }] }).filter(row => row.complete).map(row => row.kind);
  expect(done("a")).toEqual(["cad", "report"]);
  expect(done("b")).toEqual(["drawing"]);
});
