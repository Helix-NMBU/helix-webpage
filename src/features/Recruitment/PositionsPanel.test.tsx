// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { PositionsPanel } from "./PositionsPanel";
import type { RecruitmentPosition } from "./positions";

const contact = { id: "10000000-0000-4000-8000-000000000001", name: "Recruiter", email: "recruiter@helixnmbu.no", linkedin: "https://www.linkedin.com/in/recruiter" };
const loadContacts = vi.fn(async () => [contact]);
const notify = vi.hoisted(() => vi.fn());
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => notify }));
const position: RecruitmentPosition = {
  id: "open-application", title: "Open Application", department: "Open", applyUrl: "/apply/form",
  contact: { name: "Recruiter", email: "recruiter@helixnmbu.no", linkedin: "https://www.linkedin.com/in/recruiter" },
  about: "Join the team.", tasks: ["Build", "Learn"], achieve: ["Experience"], visible: true,
};
let root: Root;
let container: HTMLDivElement;
const save = vi.fn<(position: Omit<RecruitmentPosition, "id"> & { id?: string }) => Promise<void>>();
const visibility = vi.fn<(id: string, visible: boolean) => Promise<void>>();
const remove = vi.fn<(id: string) => Promise<void>>();
beforeEach(() => {
  notify.mockReset();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  loadContacts.mockReset().mockResolvedValue([contact]);
  save.mockReset().mockResolvedValue(undefined); visibility.mockReset().mockResolvedValue(undefined); remove.mockReset().mockResolvedValue(undefined);
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
async function render(positions = [position], loading = false) {
  await act(async () => root.render(<TooltipProvider><PositionsPanel positions={positions} loading={loading} onSave={save} onDelete={remove} onVisibilityChange={visibility} loadContactMembers={loadContacts} /></TooltipProvider>));
}
async function click(text: string) {
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find(item => item.textContent === text || item.getAttribute("aria-label")?.startsWith(`${text} `));
  expect(button, `Button ${text}`).toBeDefined();
  await act(async () => button!.click());
}
async function fill(id: string, value: string) {
  const input = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement;
  expect(input).not.toBeNull();
  await act(async () => {
    const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function submit() {
  await act(async () => document.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
}

describe("recruitment position editor", () => {
  it("removes manual URLs and contact fields and requires a selected Management contact", async () => {
    await render([]); await click("Create position");
    for (const id of ["position-apply-url", "position-contact-name", "position-contact-email", "position-contact-linkedin"]) expect(document.getElementById(id)).toBeNull();
    expect(document.getElementById("position-contact")).not.toBeNull();
    expect([...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "Save position")?.disabled).toBe(true);
    await submit(); expect(save).not.toHaveBeenCalled();
  });
  it("uses shared notifications with recovery when contacts fail to load", async () => {
    loadContacts.mockRejectedValueOnce(new Error("Unavailable"));
    await render(); await click("Edit");
    expect(notify).toHaveBeenCalledWith("Could not load Management members", "Unavailable", expect.objectContaining({ variant: "error", action: { label: "Retry", onClick: expect.any(Function) } }));
    expect(document.body.textContent).not.toContain("Unavailable");
    await act(async () => notify.mock.calls[0][2].action.onClick());
    expect(loadContacts).toHaveBeenCalledTimes(2);
    await submit(); expect(save).toHaveBeenCalledTimes(1);
  });
  it("creates hidden positions with normalized details and one task/outcome per line", async () => {
    await render([]); await click("Create position");
    expect(document.getElementById("position-visible")?.getAttribute("aria-checked")).toBe("false");
    await fill("position-title", " Software Engineer ");
    const select = document.getElementById("position-contact")!.parentElement!.querySelector("select")!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, contact.id); select.dispatchEvent(new Event("change", { bubbles: true })); });
    await fill("position-about", " Build the car. ");
    await fill("position-tasks", " Develop software \n\n Test the car \n");
    await fill("position-outcomes", " Experience \n Teamwork ");
    await submit();
    expect(save).toHaveBeenCalledExactlyOnceWith({ title: "Software Engineer", department: "Software & Autonomous", applyUrl: "",
      contactMemberId: contact.id, contact: { name: contact.name, email: contact.email, linkedin: contact.linkedin }, about: "Build the car.", tasks: ["Develop software", "Test the car"], achieve: ["Experience", "Teamwork"], visible: false });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("keeps all edited details after a failed save and permits retry", async () => {
    save.mockRejectedValueOnce(new Error("Unavailable"));
    await render(); await click("Edit");
    expect((document.getElementById("position-tasks") as HTMLTextAreaElement).value).toBe("Build\nLearn");
    await fill("position-title", "Open opportunities");
    expect(document.getElementById("position-contact-linkedin")).toBeNull();
    await act(async () => (document.getElementById("position-visible") as HTMLButtonElement).click());
    await submit();
    expect((document.getElementById("position-title") as HTMLInputElement).value).toBe("Open opportunities");
    expect(document.body.textContent).not.toContain("Unavailable");
    await submit();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0]).toMatchObject({ id: "open-application", title: "Open opportunities", department: "Open", visible: false,
      contactMemberId: contact.id, contact: { linkedin: contact.linkedin } });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("prevents duplicate saves and closing the editor while a save is pending", async () => {
    let finish!: () => void;
    save.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    await render(); await click("Edit");
    await submit(); await submit();
    expect(save).toHaveBeenCalledTimes(1);
    const cancel = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "Cancel")!;
    expect(cancel.disabled).toBe(true);
    expect(document.querySelector('[data-slot="dialog-close"]')).toBeNull();
    await act(async () => finish());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it("saves visibility directly from the position entry and blocks duplicate changes", async () => {
    let finish!: () => void;
    visibility.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    await render();
    const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]')!;
    expect(toggle.getAttribute("aria-label")).toBe("Show Open Application on the website");
    await act(async () => { toggle.click(); toggle.click(); });
    expect(visibility).toHaveBeenCalledExactlyOnceWith(position.id, false);
    expect(save).not.toHaveBeenCalled();
    expect(toggle.disabled).toBe(true);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => finish());
    await render([{ ...position, visible: false }]);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(toggle.disabled).toBe(false);
  });
  it("keeps the saved visibility and permits retry after a failed row change", async () => {
    visibility.mockRejectedValueOnce(new Error("Unavailable"));
    await render();
    const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]')!;
    await act(async () => toggle.click());
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(toggle.disabled).toBe(false);
    expect(container.textContent).not.toContain("Unavailable");
    await act(async () => toggle.click());
    expect(visibility).toHaveBeenCalledTimes(2);
  });
  it("requires deletion confirmation, retains failed selections, and prevents duplicate deletion", async () => {
    remove.mockRejectedValueOnce(new Error("Unavailable"));
    await render(); await click("Delete");
    expect(remove).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Existing applications keep their saved position details.");
    await click("Delete position");
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    let finish!: () => void;
    remove.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
    await click("Delete position");
    const deleting = [...document.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent === "Deleting…")!;
    expect(deleting.disabled).toBe(true);
    await act(async () => deleting.click());
    expect(remove).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenLastCalledWith("open-application");
    await act(async () => finish());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
