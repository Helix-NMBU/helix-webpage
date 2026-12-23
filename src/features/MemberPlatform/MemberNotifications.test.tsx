// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { MemberErrors, useNotify } from "./MemberNotifications";
import { toast } from "sonner";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), dismiss: vi.fn() } }));
it("only sends transient errors with recovery actions and dismisses on sign-out", async () => {
  const root = createRoot(document.createElement("div"));
  const retry = { label: "Retry", onClick: vi.fn() };
  let send!: ReturnType<typeof useNotify>;
  function Form() {
    send = useNotify();
    return null;
  }
  await act(async () =>
    root.render(
      <MemberErrors>
        <Form />
      </MemberErrors>,
    ),
  );
  send("Saved", "Done");
  send("Update", "Done", { variant: "info" });
  send("Failed", "Check input", { variant: "error", action: retry });
  expect(toast.error).toHaveBeenCalledExactlyOnceWith(
    "Failed",
    expect.objectContaining({ duration: 8000, action: retry }),
  );
  await act(async () => root.unmount());
  expect(toast.dismiss).toHaveBeenCalled();
});
