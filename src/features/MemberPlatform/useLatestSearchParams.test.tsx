// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useLatestSearchParams } from "./useLatestSearchParams";

const router = vi.hoisted(() => ({ params: new URLSearchParams(), setParams: vi.fn() }));
vi.mock("react-router-dom", () => ({ useSearchParams: () => [router.params, router.setParams] }));

let root: Root, view: ReturnType<typeof useLatestSearchParams>;
function View() { view = useLatestSearchParams(); return null; }
const render = (query: string) => act(async () => { router.params = new URLSearchParams(query); root.render(<View />); });
function change(key: string, value: string) {
  const next = new URLSearchParams(view.latestParams.current);
  next.set(key, value);
  view.updateParams(next);
}
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); root = createRoot(document.createElement("div")); });
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); });

it("keeps a newer change when an earlier one renders late", async () => {
  await render("");
  change("sort", "joined");
  change("direction", "desc");
  await render("sort=joined");
  change("columns", "role");
  expect(router.setParams).toHaveBeenLastCalledWith(new URLSearchParams("sort=joined&direction=desc&columns=role"), { replace: true });
});

it("follows navigation from elsewhere, also when it replaces an unrendered change", async () => {
  await render("sort=joined");
  change("direction", "desc");
  await render("group=role");
  expect(view.latestParams.current.toString()).toBe("group=role");
  await render("");
  expect(view.latestParams.current.toString()).toBe("");
});
