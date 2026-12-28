// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

let host: HTMLDivElement;
let root: Root;
beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(["Date", "Assign"].map(name =>
    <Popover key={name}>
      <PopoverTrigger>{name}</PopoverTrigger>
      <PopoverContent><input aria-label={`${name} field`} /></PopoverContent>
    </Popover>)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const trigger = (name: string) => [...host.querySelectorAll("button")].find(button => button.textContent === name)!;
const field = (name: string) => document.querySelector<HTMLInputElement>(`[aria-label="${name} field"]`);
const settle = () => act(async () => { vi.runAllTimers(); });
const click = (name: string) => act(async () => { trigger(name).focus(); trigger(name).click(); });
const escape = () => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });

it("returns focus to its trigger when closed", async () => {
  await click("Date"); await settle();
  expect(document.activeElement).toBe(field("Date"));
  await escape(); await settle();
  expect(field("Date")).toBeNull();
  expect(document.activeElement).toBe(trigger("Date"));
});

it("does not take focus back from a menu opened while it was closing", async () => {
  await click("Date"); await settle();
  await escape();
  await click("Assign");
  expect(field("Date")).toBeNull();
  await settle();
  expect(field("Assign")).not.toBeNull();
  expect(document.activeElement).toBe(field("Assign"));
});
