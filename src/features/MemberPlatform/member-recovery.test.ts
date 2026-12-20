// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { guardMemberDrafts, recoverMemberModule } from "./member-recovery";

const missing = new TypeError("Failed to fetch dynamically imported module: /assets/Projects-old.js");
const shell = (version: string) => `<script type="module" crossorigin src="/assets/index-${version}.js"></script>`;
const fetchShell = vi.fn(async () => new Response(shell("new")));
const recover = (error = missing) => recoverMemberModule(error, new AbortController().signal);

beforeEach(() => {
  vi.stubGlobal("document", new DOMParser().parseFromString(shell("old"), "text/html"));
  vi.spyOn(window.location, "reload").mockImplementation(() => {});
  vi.stubGlobal("fetch", fetchShell);
});

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("checks for a different entry and reloads once, even if the same stale document comes back", async () => {
  window.history.replaceState(null, "", "/projects/one?tab=tasks#item");
  await recover();
  expect(fetchShell).toHaveBeenCalledWith("/index.html", expect.objectContaining({ cache: "no-store" }));
  expect(window.location.reload).toHaveBeenCalledOnce();
  expect(window.location.href).toContain("/projects/one?tab=tasks#item");
  expect(JSON.stringify(sessionStorage)).not.toContain("projects/one");
  await recover();
  vi.stubGlobal("document", new DOMParser().parseFromString(shell("other"), "text/html"));
  await recover();
  expect(window.location.reload).toHaveBeenCalledOnce();
});

it.each(["Importing a module script failed.", "error loading dynamically imported module", "Unable to preload CSS for /assets/page.css"])(
  "recovers from %s", async message => {
    await recover(new Error(message));
    expect(window.location.reload).toHaveBeenCalledOnce();
  },
);

it("does not check for releases on render or data errors", async () => {
  await recover(new TypeError("Failed to fetch"));
  await recover(new Error("Render failed"));
  expect(fetchShell).not.toHaveBeenCalled();
  expect(window.location.reload).not.toHaveBeenCalled();
});

it("leaves recovery to the user for the same build, invalid responses, offline and blocked storage", async () => {
  fetchShell.mockResolvedValueOnce(new Response(shell("old")))
    .mockResolvedValueOnce(new Response("unavailable"))
    .mockRejectedValueOnce(new Error("Offline"));
  await recover();
  await recover();
  await recover();
  expect(window.location.reload).not.toHaveBeenCalled();
  vi.stubGlobal("sessionStorage", {
    getItem: () => null,
    setItem: () => { throw new Error("blocked"); },
  });
  await recover();
  expect(window.location.reload).not.toHaveBeenCalled();
});

it("does not interrupt another navigation or an open dialog", async () => {
  const controller = new AbortController();
  const pending = recoverMemberModule(missing, controller.signal);
  controller.abort();
  await pending;
  const next = recover();
  window.history.pushState(null, "", "/projects/two");
  await next;
  document.body.innerHTML = '<div role="dialog"></div>';
  await recover();
  expect(window.location.reload).not.toHaveBeenCalled();
});

it("keeps unsaved work safe even if the input disappears or changes during the check", async () => {
  guardMemberDrafts();
  const pending = recover();
  const input = document.createElement("textarea");
  document.body.append(input);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.remove();
  await pending;
  await recover();
  expect(window.location.reload).not.toHaveBeenCalled();
});
