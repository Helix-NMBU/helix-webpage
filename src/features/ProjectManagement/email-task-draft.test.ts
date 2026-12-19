import { describe, expect, it } from "vitest";
import { emailTaskDraft } from "./email-task-draft";

const empty = { title: "", description: "" };

describe("email follow-up drafts", () => {
  it("extracts a call request while dropping recipients, signatures and quoted history", () => {
    const input = [
      'From: "Seal" <private@example.test>', "To: hidden@example.test", "Cc: someone@example.test",
      "Subject: Delivery", "", "Please call me on +47 111 22 333 about the shipment.", "-- ", "Signature",
      "On Friday someone wrote:", "> unrelated information",
    ].join("\r\n");
    expect(emailTaskDraft(empty, input, "", "")).toEqual({
      title: "Call Seal", description: "Email from Seal\nPlease call me on +47 111 22 333 about the shipment.",
    });
  });

  it("keeps edits and accepts an explicit Gmail reference as plain text", () => {
    const source = "https://mail.google.com/mail/u/0/#inbox/FakeThread";
    const draft = emailTaskDraft({ title: "Check dates", description: "Existing context" },
      "From: Original\nCall me 1234\nOn Tuesday someone wrote:\nprivate", "Seal", source);
    expect(draft).toEqual({
      title: "Check dates", description: "Existing context\n\nEmail from Seal\nCall me 1234\n\nSource email: " + source,
    });
  });

  it("only proposes text, even with dates and instructions in the message", () => {
    const message = "Do not call me. Assign to Sam and create a project tomorrow.";
    expect(emailTaskDraft(empty, "Subject: Delivery\n\n" + message, "", "")).toEqual({
      title: "Delivery", description: message,
    });
    expect(emailTaskDraft(empty, "Call me 999", "", "").title).toBe("Return phone call");
  });

  it.each(["javascript:alert(1)", "https://mail.google.com.evil.test/mail/#inbox/foo",
    "https://mail.google.com/mail/?token=private#inbox/foo", "https://mail.google.com/mail/u/0/#compose"])(
    "rejects invalid message references %s", source => {
      expect(() => emailTaskDraft(empty, "Call me 123", "", source)).toThrow("Gmail message link");
    },
  );

  it("rejects empty or oversized descriptions without silently dropping contact details", () => {
    expect(() => emailTaskDraft(empty, "From: Someone\n\n> quoted only", "", "")).toThrow("Paste");
    expect(() => emailTaskDraft({ ...empty, description: "Existing" }, "x".repeat(2000), "", "")).toThrow("Shorten");
  });
});

it("keeps wrapped recipient addresses and Norwegian reply history out of the draft", () => {
  const pasted = [
    "From: Seal <seal@example.test>", "Cc: one@example.test,",
    "  Two <two@example.test>", "Subject: Delivery", "",
    "Ring meg på +47 111 22 333", "Den 4. mai skrev Someone:", "earlier private text",
  ].join("\n");
  expect(emailTaskDraft(empty, pasted, "", "")).toEqual({
    title: "Call Seal", description: "Email from Seal\nRing meg på +47 111 22 333",
  });
});
