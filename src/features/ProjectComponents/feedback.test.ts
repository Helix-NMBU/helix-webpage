import { describe, expect, it } from "vitest";
import { eventOn, openAbout, parseFeedbackChange, type FeedbackComment } from "./feedback";

const id = "00000000-0000-4000-8000-000000000001";
const comment = (conceptId: string | null, resolved = false): FeedbackComment => ({ id, conceptId, authorId: id, authorName: "A", body: "Text", event: null, createdAt: "2026-10-22T10:00:00Z", resolved: resolved ? { at: "2026-10-23T10:00:00Z", name: "B", answer: "" } : null });

describe("feedback", () => {
  it("cleans what a member typed and refuses anything unknown", () => {
    expect(parseFeedbackChange({ action: "post", conceptId: null, body: " Lighter " })).toEqual({ action: "post", conceptId: null, body: "Lighter" });
    expect(parseFeedbackChange({ action: "resolve", commentId: id, answer: " " })).toEqual({ action: "resolve", commentId: id, answer: "" });
    expect(() => parseFeedbackChange({ action: "post", conceptId: null, body: "x".repeat(4001) })).toThrow("up to 4,000");
    expect(() => parseFeedbackChange({ action: "resolve", commentId: id, answer: "x".repeat(1001) })).toThrow("1,000");
    for (const bad of [null, {}, { action: "post", body: "No concept" }, { action: "setEvent", commentId: id }, { action: "delete", commentId: "x" }]) expect(() => parseFeedbackChange(bad)).toThrow("Check the comment.");
  });
  it("finds the event of a day", () => {
    const phases = [{ id: "recruitment", endDate: "2026-09-07" }, { id: "concept", endDate: "2026-10-22" }, { id: "design", endDate: "2026-11-26" }];
    expect(["2026-09-07", "2026-10-22", "2026-10-23", "2026-11-26"].map(day => eventOn(day, phases))).toEqual([null, "concept", null, "design"]);
    expect(eventOn("2026-10-22")).toBeNull();
  });
  it("reminds about comments on the concept or the whole component", () => {
    expect(openAbout([comment("a"), comment("b"), comment(null), comment("a", true)], "a")).toBe(2);
  });
});
