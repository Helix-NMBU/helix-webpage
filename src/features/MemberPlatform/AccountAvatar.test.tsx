// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AccountAvatar } from "./AccountAvatar";
import { readMemberAccount, type MemberAccount } from "./account";
import { MemberAccountProvider } from "./MemberAccountContext";

const account: MemberAccount = { name: "Alex Example", email: "alex@example.invalid", role: "Member" };
const photo = "https://lh3.googleusercontent.com/a/photo";
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  // Avatar shows its image once the browser reports it as loaded.
  vi.stubGlobal("Image", class extends EventTarget { src = ""; complete = true; naturalWidth = 96; });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const render = (avatarUrl?: string) => act(async () => root.render(
  <MemberAccountProvider account={{ ...account, avatarUrl }}><AccountAvatar name={account.name} /></MemberAccountProvider>,
));

it("shows the account photo", async () => {
  await render(photo);
  expect(container.querySelector("img")?.getAttribute("src")).toBe(photo);
});

it.each([undefined, "http://example.invalid/a.png", "not an address"])("shows initials for %s", async value => {
  await render(value);
  expect(container.querySelector("img")).toBeNull();
  expect(container.querySelector("[data-initials]")?.getAttribute("data-initials")).toBe("AE");
});

it("keeps a photo address from the sign-in response", () => {
  expect(readMemberAccount({ ...account, avatarUrl: photo })).toEqual({ ...account, avatarUrl: photo });
  expect(readMemberAccount({ ...account, avatarUrl: 5 })).toEqual(account);
});
