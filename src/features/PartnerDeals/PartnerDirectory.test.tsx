// @vitest-environment happy-dom
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PartnerDirectory from "./PartnerDirectory";
import { entries, sponsorship } from "./directory-model";
import type { Deal, PipelineData } from "./types";

const notify = vi.hoisted(() => vi.fn());
vi.mock("../MemberPlatform/MemberNotifications", () => ({ useNotify: () => notify }));
const company = { id: "org", name: "Nordic Motors", revision: 2 };
const contact = {
  id: "sam",
  name: "Sam",
  email: "sam@example.test",
  organizationId: company.id,
  revision: 1,
};
const deal: Deal = {
  id: "first",
  organizationId: company.id,
  organizationName: company.name,
  contactId: contact.id,
  title: "Motors",
  stage: "lead",
  ownerMemberId: null,
  contactName: "Sam",
  contactEmail: "old@example.test",
  startsOn: null,
  endsOn: null,
  agreementLink: "",
  negotiationNotes: "",
  revision: 2,
  contributions: [],
  deliverables: [],
};
const data: PipelineData = {
  canManage: true,
  organizations: [company],
  contacts: [contact, { ...contact, id: "ben", name: "Ben", email: "ben@example.test" }],
  seasons: [],
  deals: [deal, { ...deal, id: "second", title: "Gearbox", stage: "won" }],
};
const repo = {
  load: vi.fn(),
  saveContact: vi.fn(),
  saveCompany: vi.fn(),
  createOrganization: vi.fn(),
  renameOrganization: vi.fn(),
  save: vi.fn(),
  requestFinanceReview: vi.fn(),
  confirmWon: vi.fn(),
};
let container: HTMLDivElement, root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  repo.load.mockResolvedValue(data);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
async function render(path: string) {
  const router = createMemoryRouter(
    [
      { path: "/companies", element: <PartnerDirectory kind="company" repository={repo} /> },
      { path: "/contacts", element: <PartnerDirectory kind="contact" repository={repo} /> },
    ],
    { initialEntries: [path] },
  );
  await act(async () => root.render(<TooltipProvider><RouterProvider router={router} /></TooltipProvider>));
}
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (el) => (el.getAttribute("aria-label") ?? el.textContent) === name,
  )!;
async function fill(selector: string, value: string) {
  const input = document.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
it("shows every deal, contact and the correct deal destinations on a company", async () => {
  await render("/companies");
  await act(async () => button(company.name).click());
  const panel = container.querySelector('section[aria-label="Nordic Motors"]')!;
  expect(panel.textContent).toContain("Linked deals (2)");
  expect(panel.querySelector('a[href="/sponsor-pipeline?deal=first"]')).toBeTruthy();
  expect(panel.querySelector('a[href="/partner-deals?deal=second"]')).toBeTruthy();
  expect(panel.querySelector('a[href="/contacts?record=sam"]')).toBeTruthy();
  await act(async () => panel.querySelector<HTMLButtonElement>('[aria-label="Edit record"]')!.click());
  await fill("#record-name", "Nordic Components");
  await act(async () => button("Save changes").click());
  expect(repo.saveCompany).toHaveBeenCalledWith(
    expect.objectContaining({ id: "org", expectedRevision: 2, name: "Nordic Components" }),
  );
});
it("finds contacts by linked deal and edits the saved record by revision", async () => {
  await render("/contacts");
  await fill('input[type="search"]', "Gearbox");
  expect(container.textContent).not.toContain("Ben");
  await act(async () => button("Sam").click());
  expect(container.textContent).toContain("Linked deals (2)");
  await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Edit record"]')!.click());
  await fill("#record-email", "new@example.test");
  await act(async () => button("Save changes").click());
  expect(repo.saveContact).toHaveBeenCalledWith({
    id: "sam",
    organizationId: "org",
    name: "Sam",
    email: "new@example.test",
    expectedRevision: 1,
    phone: "",
    jobTitle: "",
  });
});
it("can create a contact before linking a deal", async () => {
  await render("/contacts?company=org&record=new");
  await fill("#record-name", "Lee");
  await fill("#record-email", "lee@example.test");
  await act(async () => button("Create record").click());
  expect(repo.saveContact).toHaveBeenCalledWith(
    expect.objectContaining({ organizationId: "org", name: "Lee", email: "lee@example.test" }),
  );
});
it("withholds records on direct navigation without pipeline access", async () => {
  repo.load.mockResolvedValueOnce({ ...data, canManage: false });
  await render("/contacts?record=sam");
  expect(document.body.textContent).not.toContain("Sam");
  expect(notify).toHaveBeenCalledWith(
    "Could not load contacts",
    expect.stringContaining("pipeline access"),
    expect.objectContaining({ variant: "error" }),
  );
});
it("keeps the selected columns and sort order through record navigation and restores focus", async () => {
  await render("/contacts?sort=reverse&columns=email,company");
  expect([...container.querySelectorAll("th")].map((th) => th.textContent)).toEqual([
    "Contact",
    "Email",
    "Company",
  ]);
  await act(async () => button("Sam").click());
  expect(container.textContent).toContain("1 of 2 in All contacts");
  await act(async () => button("Next record").click());
  expect(container.querySelector("h1")?.textContent).toBe("Ben");
  expect(button("Next record").disabled).toBe(true);
  await act(async () => button("Close record").click());
  expect(document.activeElement).toBe(button("Ben"));
  expect([...container.querySelectorAll("th")].map((th) => th.textContent)).toEqual([
    "Contact",
    "Email",
    "Company",
  ]);
});

it("counts only active signed sponsorship contributions and splits them by season", () => {
  const cash = {
    seasonId: "s26",
    kind: "cash" as const,
    amountOre: "123456",
    invoiceDate: null,
    description: "Funding",
  };
  const won: Deal = {
    ...deal,
    stage: "won",
    sponsorLevel: "gold",
    contributions: [
      cash,
      { ...cash, retiredAt: "2026-03-01" },
      { ...cash, seasonId: "s27", kind: "product", amountOre: "55000" },
      { ...cash, seasonId: "s27", kind: "service", amountOre: null },
    ],
  };
  const row = {
    company,
    people: [],
    deals: [
      won,
      { ...won, stage: "lead" as const },
      { ...won, opportunityKind: "grant" as const },
      { ...won, cancelledAt: "2026-01-02" },
    ],
  };
  expect(sponsorship(row)).toMatchObject({
    count: 1,
    total: 178456n,
    cash: 123456n,
    inKind: 55000n,
    unvalued: true,
  });
  expect(sponsorship(row, "s26")).toMatchObject({ count: 1, total: 123456n, unvalued: false });
  expect(sponsorship(row, "s27")).toMatchObject({ count: 1, total: 55000n, unvalued: true });
  expect(sponsorship(row, "s25").count).toBe(0);
});

it("combines the follow-up view with a missing phone filter and ignores closed deals", async () => {
  repo.load.mockResolvedValueOnce({
    ...data,
    contacts: [
      contact,
      { ...contact, id: "lee", name: "Lee", phone: "+47 12345678" },
      { ...contact, id: "other", name: "Pat" },
    ],
    deals: [
      { ...deal, followUpOn: "2026-12-22" },
      { ...deal, contactId: "lee", followUpOn: "2026-12-21" },
      { ...deal, contactId: "other", stage: "won", followUpOn: "2026-12-20" },
    ],
  });
  await render("/contacts?view=follow&filter=no-phone");
  expect(button("Sam")).toBeTruthy();
  expect(button("Lee")).toBeUndefined();
  expect(button("Pat")).toBeUndefined();
});

it("keeps earlier contributions with their original sponsor after a company correction", () => {
  const previous = { ...company, name: "Previous sponsor", id: "previous" };
  const cash = {
    seasonId: "s26",
    kind: "cash" as const,
    amountOre: "50000",
    invoiceDate: null,
    description: "Funding",
  };
  const rows = entries(
    {
      ...data,
      organizations: [previous, company],
      deals: [
        {
          ...deal,
          stage: "won",
          contributions: [
            { ...cash, fundingOrganizationId: previous.id },
            { ...cash, seasonId: "s27", amountOre: "10000" },
          ],
        },
      ],
    },
    "company",
  );
  expect(rows.map((r) => r.deals.length)).toEqual([1, 1]);
  expect(rows.map((r) => sponsorship(r).total)).toEqual([50000n, 10000n]);
  expect(sponsorship(rows[1], "s26").count).toBe(0);
});

it("creates the first company from a draft contact without losing its fields", async () => {
  repo.load.mockResolvedValueOnce({ ...data, organizations: [], contacts: [], deals: [] });
  repo.saveCompany.mockResolvedValueOnce(company.id);
  await render("/contacts");
  await act(async () => button("New contact").click());
  await fill("#record-name", "Kim");
  await fill("#record-email", "kim@example.test");
  expect(button("Create record").disabled).toBe(true);
  await act(async () => button("New company").click());
  await fill("#new-company-name", company.name);
  await fill("#record-domain", "https://nordic.example.test/about");
  await act(async () =>
    document.querySelector<HTMLInputElement>("#new-company-name")!.closest("form")!.requestSubmit(),
  );
  expect(repo.saveCompany).toHaveBeenCalledWith(
    expect.objectContaining({ name: company.name, domain: "nordic.example.test" }),
  );
  expect(repo.saveContact).not.toHaveBeenCalled();
  expect(document.querySelector("#record-company")?.textContent).toContain(company.name);
  await act(async () => button("Create record").click());
  expect(repo.saveContact).toHaveBeenCalledWith(
    expect.objectContaining({ name: "Kim", email: "kim@example.test", organizationId: company.id }),
  );
});

it("clears the saved contact for repeat entry and keeps the originating company", async () => {
  await render("/contacts?company=org&record=new");
  await fill("#record-name", "Lee");
  await fill("#record-email", "lee@example.test");
  await act(async () => document.querySelector<HTMLButtonElement>('[role="switch"]')!.click());
  await act(async () => button("Create record").click());
  expect(repo.saveContact).toHaveBeenCalledTimes(1);
  expect(document.querySelector<HTMLInputElement>("#record-name")?.value).toBe("");
  expect(document.querySelector<HTMLInputElement>("#record-email")?.value).toBe("");
  expect(document.querySelector("#record-company")?.textContent).toContain(company.name);
  expect(button("Create record").disabled).toBe(true);
});
