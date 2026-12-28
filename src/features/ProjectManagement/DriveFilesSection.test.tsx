// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { MemberThemeProvider } from "../MemberPlatform/MemberTheme";
import type { DriveFiles } from "./drive-files";
import { DriveFilesSection } from "./DriveFilesSection";
import { ProjectRequestError } from "./repository";

const url = "https://drive.google.com/file/d/1SAEZv2R6IhcdWymqT5k/view";
const saved: DriveFiles = { projectId: "p", folderUrl: null, files: [{ id: "f", title: "Brake report", url }] };
const target = { projectId: "p" };
let element: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); element = document.createElement("div"); document.body.append(element); root = createRoot(element); });
afterEach(async () => { await act(async () => root.unmount()); element.remove(); vi.unstubAllGlobals(); });
async function show(load: () => Promise<DriveFiles>, change = vi.fn()) {
  await act(async () => root.render(<MemoryRouter><MemberThemeProvider><TooltipProvider><DriveFilesSection target={target} repository={{ load, change }} /></TooltipProvider></MemberThemeProvider></MemoryRouter>));
}
const refocus = () => act(async () => { window.dispatchEvent(new Event("focus")); });

it("keeps files on screen when a refresh loses its connection, but not after losing access", async () => {
  const load = vi.fn().mockResolvedValueOnce(saved).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockRejectedValueOnce(new ProjectRequestError("No access", 403));
  await show(load);
  expect(element.textContent).toContain("Brake report");
  await refocus();
  expect(element.textContent).toContain("Brake report");
  await refocus();
  expect(element.textContent).not.toContain("Brake report");
});

it("does not let a refresh during a save bring back the old list", async () => {
  let finish = (_value: DriveFiles) => {};
  const load = vi.fn().mockResolvedValue(saved);
  await show(load, vi.fn(() => new Promise<DriveFiles>(resolve => { finish = resolve; })));
  const click = (node: Element | null | undefined) => act(async () => { (node as HTMLElement).click(); });
  await click(element.querySelector('[aria-label="Remove Brake report"]'));
  await click([...document.querySelectorAll('[role="dialog"] button')].find(button => button.textContent === "Remove file"));
  await refocus();
  expect(load).toHaveBeenCalledTimes(1);
  await act(async () => finish({ ...saved, files: [] }));
  expect(element.textContent).not.toContain("Brake report");
});
