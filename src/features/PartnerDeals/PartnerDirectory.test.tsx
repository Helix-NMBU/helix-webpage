// @vitest-environment happy-dom
import { TooltipProvider } from "@libs/components/ui/tooltip";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PartnerDirectory from "./PartnerDirectory";
import { recordModel } from "./record-model";
import { PipelineError } from "./repository";
import { entries, sponsorship, summarize } from "./directory-model";
import { matchCondition, parseConditions } from "./directory-filters";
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
  comments: vi.fn(),
  changeComment: vi.fn(),
  companyNotes: vi.fn(),
  changeCompanyNote: vi.fn(),
  load: vi.fn(),
  deleteRecord: vi.fn(),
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
  repo.companyNotes.mockResolvedValue([]);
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
it.each([["/companies", "Companies"], ["/contacts", "Contacts"]])("shows a skeleton while %s loads and a retry only after it fails", async (path, title) => {
  let fail!: (error: Error) => void;
  repo.load.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  await render(path);
  const skeleton = () => container.querySelector(`[role="status"][aria-label="Loading ${title}"]`);
  expect(skeleton()).not.toBeNull();
  expect(button("Try again")).toBeUndefined();
  await act(async () => fail(new Error("Offline")));
  expect(skeleton()).toBeNull();
  await act(async () => button("Try again").click());
  expect(button("Try again")).toBeUndefined();
  expect(container.textContent).toContain(company.name);
});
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
  await render("/contacts?q=Gear");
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

it("highlights the active season, accessible open tasks and valid agreement files", () => {
  const task = {
    id: "next", kind: "invoice" as const, title: "Invoice", status: "todo", deadline: "2027-02-12",
    canOpen: true, deliverableId: null, contributionId: null, seasonId: "s27",
  };
  const cash = { seasonId: "s27", kind: "cash" as const, description: "", amountOre: "10000", invoiceDate: null };
  const model = recordModel({
    company, people: [contact],
    deals: [
      {
        ...deal, stage: "won", agreementLink: "https://example.test/agreement", wonAt: "2026-12-10",
        createdAt: "2026-11-10", contributions: [cash, { ...cash, seasonId: "s26" }],
        tasks: [
          task,
          { ...task, id: "private", deadline: "2026-10-01", canOpen: false },
          { ...task, id: "finished", deadline: "2026-10-02", status: "done" },
        ],
      },
      { ...deal, id: "open", agreementLink: "javascript:alert(1)", contributions: [cash] },
      { ...deal, id: "lost", stage: "lost", contributions: [cash] },
      { ...deal, id: "grant", opportunityKind: "grant", contributions: [cash] },
      { ...deal, id: "other", contributions: [{ ...cash, fundingOrganizationId: "other" }] },
    ],
  }, [{ id: "s27", code: "S27", name: "2027", status: "active", startDate: "2026-08-01", endDate: "2027-07-31" }]);
  expect(model.value).toBe(20000n);
  expect(model.current?.total).toBe(10000n);
  expect(model.sponsor.total).toBe(20000n);
  expect(model.nextTask).toBe(task);
  expect(model.activity[0].date).toBe("2026-12-10");
  expect(model.files.map((f) => f.href)).toEqual(["https://example.test/agreement"]);
});

it("filters the selected season using exact NOK amounts, related contacts and empty fields", () => {
  const row = summarize({
    company, people:[contact], deals:[{...deal, stage:"won", contributions:[
      {seasonId:"s27",kind:"cash",amountOre:"123456",invoiceDate:null,description:"Support"},
      {seasonId:"s28",kind:"cash",amountOre:"99999",invoiceDate:null,description:"Support"},
    ]}],
  },"s27");
  expect(matchCondition(row,{field:"total",operator:"is",value:"1234,56"})).toBe(true);
  expect(matchCondition(row,{field:"total",operator:"is greater than",value:"1234.56"})).toBe(false);
  expect(matchCondition(row,{field:"team",operator:"contains",value:"SAM"})).toBe(true);
  expect(matchCondition(row,{field:"domain",operator:"is empty",value:""})).toBe(true);
  expect(matchCondition(row,{field:"seasons",operator:"is",value:"s28"})).toBe(false);
  expect(parseConditions("no-team","company")).toEqual([{field:"team",operator:"is empty",value:""}]);
  expect(parseConditions('[{"field":"total","operator":"contains","value":"10"}]',"company")).toEqual([]);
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
  await act(async () => button("New Contact").click());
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

const confirmDelete = () => document.querySelector<HTMLButtonElement>('[role="dialog"] button[data-variant="destructive"]')!;
it("explains linked records without submitting a deletion", async () => {
  await render("/companies?record=org");
  await act(async () => button("Delete company").click());
  expect(notify).toHaveBeenCalledWith("Could not delete company", expect.stringContaining("deal or grant"), expect.anything());
  expect(repo.deleteRecord).not.toHaveBeenCalled();
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

it("keeps the confirmation retryable and deletes only the confirmed contact", async () => {
  await render("/contacts?record=ben&q=Ben");
  await act(async () => button("Delete contact").click());
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("ben@example.test");
  repo.deleteRecord.mockRejectedValueOnce(new Error("network"));
  await act(async () => confirmDelete().click());
  expect(confirmDelete().disabled).toBe(false);
  expect(notify).toHaveBeenCalledWith("Could not delete contact", expect.stringContaining("Try again"), expect.anything());
  await act(async () => confirmDelete().click());
  expect(repo.deleteRecord).toHaveBeenLastCalledWith({kind:"contact",id:"ben",organizationId:"org",expectedRevision:1});
  expect(container.querySelector("input")?.value).toBe("Ben");
  expect(container.textContent).toContain("No matches");
  expect(notify).toHaveBeenLastCalledWith("Contact deleted", "Ben", expect.anything());
});

it("refreshes a stale company and clears the directory if deletion access is revoked", async () => {
  const standalone = { ...data, contacts: [], deals: [] };
  repo.load.mockResolvedValueOnce(standalone).mockResolvedValueOnce({
    ...standalone, organizations: [{ ...company, name: "Updated", revision: 3 }],
  });
  await render("/companies?record=org");
  await act(async () => button("Delete company").click());
  repo.deleteRecord.mockRejectedValueOnce(new PipelineError("Changed", 409));
  await act(async () => confirmDelete().click());
  expect(container.textContent).toContain("Updated");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  await act(async () => button("Delete company").click());
  repo.deleteRecord.mockRejectedValueOnce(new PipelineError("Denied", 403));
  await act(async () => confirmDelete().click());
  expect(repo.deleteRecord).toHaveBeenLastCalledWith({kind:"company",id:"org",organizationId:"org",expectedRevision:3});
  expect(container.textContent).not.toContain("Updated");
});

it("dismisses a stale confirmation when a refresh changes the record", async () => {
  const standalone = { ...data, contacts: [], deals: [] };
  repo.load.mockResolvedValueOnce(standalone).mockResolvedValueOnce({
    ...standalone, organizations: [{ ...company, name: "Renamed", revision: 3 }],
  });
  await render("/companies?record=org");
  await act(async () => button("Delete company").click());
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(container.textContent).toContain("Renamed");
  expect(repo.deleteRecord).not.toHaveBeenCalled();
});
it("shows company notes with their origin and keeps the draft when saving fails", async () => {
  repo.companyNotes.mockRejectedValueOnce(new Error("Offline"));
  repo.companyNotes.mockResolvedValue([
    { id: "old", authorId: null, importedAuthor: "Robin Example", season: "S25", source: "Contact list", body: "Call back in autumn", createdAt: "2026-01-01T10:00:00Z" },
    { id: "other", authorId: "someone-else", body: "Sent an offer", createdAt: "2026-01-02T10:00:00Z" },
  ]);
  await render("/companies");
  await act(async () => button(company.name).click());
  await act(async () => button("Add a note").click());
  expect(button("Save note").disabled).toBe(true);
  await act(async () => button("Retry loading notes").click());
  const notes = container.querySelector('section[aria-label="Company notes"]')!;
  expect(notes.textContent).toMatch(/Robin Example.*S25.*From Contact list.*Call back in autumn/);
  // Imported notes can be removed. Another member's note cannot.
  expect(notes.querySelectorAll('[aria-label^="Delete note"]')).toHaveLength(1);
  const input = notes.querySelector("textarea")!;
  expect(document.activeElement).toBe(input);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, "New note");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  repo.changeCompanyNote.mockRejectedValueOnce(new Error("Offline"));
  await act(async () => button("Save note").click());
  expect(input.value).toBe("New note");
  await act(async () => button("Save note").click());
  expect(repo.changeCompanyNote).toHaveBeenLastCalledWith("org", { action: "postCompanyNote", body: "New note" });
  expect(input.value).toBe("");
});
