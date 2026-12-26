// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemberPagePreferences } from "./MemberPagePreferences";
const gates = vi.hoisted(() => ({ local: true, signedIn: true }));
vi.mock("./local-mode", () => ({
  isLocalMemberMode: () => gates.local,
  localMemberSignedIn: () => gates.signedIn,
}));
let root: Root, container: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  gates.local = true;
  gates.signedIn = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
async function open(path = "/projects/existing?tab=budget&budgetRole=department_lead") {
  const router = createMemoryRouter(
    [{ path: "*", element: <MemberPagePreferences /> }],
    {
      initialEntries: [path],
    },
  );
  await act(async () => root.render(<RouterProvider router={router} />));
  return router;
}
describe("budget fixture role and view preferences", () => {
  it("preserves the local-only role through restoration but never stores it as a page preference", async () => {
    localStorage.setItem(
      "helix-member-view-preferences:member:/projects/existing",
      "tab=tasks&view=list",
    );
    const router = await open();
    expect(router.state.location.search).toContain(
      "budgetRole=department_lead",
    );
    expect(router.state.location.search).toContain("tab=budget");
    expect(router.state.location.search).toContain("view=list");
    expect(
      localStorage.getItem(
        "helix-member-view-preferences:member:/projects/existing",
      ),
    ).not.toContain("budgetRole");
  });
  it.each(["production", "signed-out"])(
    "does not preserve role parameters in %s",
    async (mode) => {
      gates.local = mode !== "production";
      gates.signedIn = mode !== "signed-out";
      const router = await open();
      expect(router.state.location.search).toBe("?tab=budget");
    },
  );
});

it("retains deep-link context without saving it or restoring unknown preferences", async () => {
  const key = "helix-member-view-preferences:member:/departments/finance/tasks";
  localStorage.setItem(key, "view=board&from=untrusted&budgetRole=finance");
  const router = await open("/departments/finance/tasks?ref=first&ref=second&status=open#work");
  expect(router.state.location.hash).toBe("#work");
  const query = new URLSearchParams(router.state.location.search);
  expect(query.getAll("ref")).toEqual(["first", "second"]);
  expect(query.get("view")).toBe("board");
  expect(query.has("from")).toBe(false);
  expect(query.has("budgetRole")).toBe(false);
  expect(localStorage.getItem(key)).not.toContain("ref");
});

it("isolates module task layout and deadline preferences without persisting private project or person filters", async () => {
  const key = "helix-member-view-preferences:member:";
  const router = await open("/production/tasks?view=board&deadline=week&project=secret&assignee=private&team=design&search=draft");
  expect(localStorage.getItem(key + "/production/tasks")).toBe("view=board&deadline=week");
  await act(async () => router.navigate("/business/tasks?status=todo"));
  expect(router.state.location.search).toBe("?status=todo");
  await act(async () => router.navigate("/production/tasks"));
  expect(router.state.location.search).toBe("?view=board&deadline=week");
});

it("keeps the module project layout but never restores a person's name, query or team from storage", async () => {
  const key = "helix-member-view-preferences:member:/production/projects";
  const router = await open("/production/projects?view=timeline&lead=user&department=id&search=draft&collapsed=private");
  expect(localStorage.getItem(key)).toBe("view=timeline");
  await act(async () => router.navigate("/business/projects"));
  expect(router.state.location.search).toBe("");
  await act(async () => router.navigate("/production/projects"));
  expect(router.state.location.search).toBe("?view=timeline");
});

it("does not apply a saved Budget tab over an incoming milestone or revive private filters", async () => {
  const prefix = "helix-member-view-preferences:member:";
  localStorage.setItem(prefix + "/projects/existing", "view=list&tab=budget&assignee=gone");
  const router = await open("/projects/existing?milestone=current");
  expect(router.state.location.search).toBe("?milestone=current&view=list");
  localStorage.setItem(prefix + "/tasks", "view=board&project=old&milestone=gone&collapsed=old");
  await act(async () => router.navigate("/tasks"));
  expect(router.state.location.search).toBe("?view=board");
  expect(localStorage.getItem(prefix + "/tasks")).toBe("view=board");
});
