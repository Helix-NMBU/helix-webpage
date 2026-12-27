// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  FinanceCapabilitySet,
  FinanceMutation,
  PublicBudgets,
} from "./types";

const notify = vi.hoisted(() => vi.fn());
const session = vi.hoisted(() => ({
  access: "allowed" as const,
  capabilities: null as FinanceCapabilitySet | null,
  profiles: [] as string[],
  viewVersion: 1,
  seasonCode: "S27",
  approvalThresholdNok: null,
  today: "2026-10-26",
  overview: null,
  budgets: null as PublicBudgets | null,
  purchases: null,
  financing: null,
  pageLoading: false,
  retry: vi.fn(),
  loadPage: vi.fn(async () => undefined),
  mutate: vi.fn(async (_action: FinanceMutation) => ({
    ok: true as const,
    viewVersion: 2,
    id: "saved",
    warnings: [],
    errors: [],
  })),
}));

vi.mock("../MemberPlatform/FinanceAccess", () => ({
  useFinanceAccess: () => session,
  FinanceGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../MemberPlatform/MemberNotifications", () => ({
  useNotify: () => notify,
}));
vi.mock("./ProjectBudgetsPanel", () => ({
  ProjectBudgetsPanel: () => <section aria-label="Project budget approvals" />,
}));

const memberCapabilities: FinanceCapabilitySet = {
  publicBudgets: true,
  publicEarmarks: true,
  registerActual: true,
  ownRequests: true,
  financing: false,
  manageFunding: false,
  purchaseRegister: false,
  filesAndRefunds: false,
  paymentsVoidReview: false,
  draftBudgetItems: false,
  permittedImports: false,
  createBudget: false,
  approveBudget: false,
  protectedBudgetEdits: false,
  decideRequests: false,
};

const openItem = {
  id: "item-open",
  publicRef: "BI-S27-001",
  systemId: "system-frame",
  systemCode: "SYS-FR",
  description: "Frame tube",
  category: "material",
  plannedNok: "20.00",
  effectivePlanNok: "20.00",
  actualNok: "9.00",
  differenceNok: "11.00",
  priority: "P1" as const,
  reuseStatus: "new" as const,
  expectedPurchaseDate: null,
  status: "planned" as const,
  revision: 3,
  earmarked: false,
  earmarkPurpose: null,
  earmarkAmountNok: null,
};

const cancelledItem = {
  ...openItem,
  id: "item-cancelled",
  publicRef: "BI-S27-002",
  description: "Old bracket",
  plannedNok: "50.00",
  effectivePlanNok: "0.00",
  actualNok: "9.00",
  differenceNok: "-9.00",
  status: "cancelled" as const,
  revision: 4,
};

function budgets(
  status: PublicBudgets["budgetStatus"] = "approved",
): PublicBudgets {
  return {
    viewVersion: 1,
    seasonCode: "S27",
    budgetStatus: status,
    approvedOn: status === "approved" ? "2026-10-26" : null,
    revision: status === "approved" ? 1 : 0,
    choices: {
      systems: [
        {
          id: "system-frame",
          code: "SYS-FR",
          name: "Frame",
          departmentKey: "mechanical-production",
          active: true,
          unbudgetedItemId: "unallocated",
          unbudgetedPublicRef: "BI-S27-FR-UNALLOC",
        },
      ],
      items: [
        {
          id: openItem.id,
          publicRef: openItem.publicRef,
          description: openItem.description,
          systemId: openItem.systemId,
          status: "planned",
        },
      ],
    },
    departments:
      status === "absent"
        ? []
        : [
            {
              departmentKey: "mechanical-production",
              name: "Mechanical",
              plannedNok: "20.00",
              actualNok: "18.00",
              differenceNok: "2.00",
              unbudgetedNok: "9.00",
              systems: [
                {
                  id: "system-frame",
                  code: "SYS-FR",
                  name: "Frame",
                  active: true,
                  plannedNok: "20.00",
                  actualNok: "18.00",
                  differenceNok: "-9.00",
                  unbudgetedNok: "9.00",
                  unbudgetedItemId: "unallocated",
                  unbudgetedPublicRef: "BI-S27-FR-UNALLOC",
                  items: [openItem, cancelledItem],
                },
              ],
            },
          ],
  };
}

let container: HTMLDivElement;
let root: Root;

async function render(page: "board" | "entry" = "board") {
  const { BudgetsBoard } = await import("./BudgetsPage");
  const { FinanceEntry } = await import("./FinancePages");
  const element =
    page === "board" ? <BudgetsBoard /> : <FinanceEntry page="budgets" />;
  const router = createMemoryRouter([{ path: "/", element }]);
  await act(async () => root.render(<RouterProvider router={router} />));
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  notify.mockReset();
  session.loadPage.mockClear();
  session.mutate.mockReset().mockResolvedValue({
    ok: true,
    viewVersion: 2,
    id: "saved",
    warnings: [],
    errors: [],
  });
  session.capabilities = memberCapabilities;
  session.budgets = budgets();
  session.viewVersion = 1;
  session.pageLoading = false;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("season budget page", () => {
  it("shows a public earmark and leaves a withheld one blank", async () => {
    const current = budgets();
    const frame = current.departments[0]?.systems[0];
    if (!frame) throw new Error("Missing system");
    frame.items = [
      {
        ...openItem,
        description: "Public tube",
        earmarked: true,
        earmarkPurpose: "Frame work",
        earmarkAmountNok: "80.00",
      },
      {
        ...openItem,
        id: "item-withheld",
        publicRef: "BI-S27-003",
        description: "Prospect tube",
        earmarked: true,
        earmarkPurpose: null,
        earmarkAmountNok: null,
      },
    ];
    session.budgets = current;
    await render();
    expect(container.textContent).toContain("Public tube");
    expect(container.textContent).toContain("Frame work");
    expect(container.textContent).toContain("NOK 80,00");
    expect(container.textContent).toContain("Prospect tube");
    expect(container.textContent).not.toContain("Prospect work");
    expect(container.textContent).not.toContain("null");
  });

  it("shows members the hierarchy and keeps cancelled rows and maintenance hidden", async () => {
    await render();
    expect(container.textContent).toContain("Frame tube");
    expect(container.textContent).toContain("BI-S27-FR-UNALLOC");
    expect(container.textContent).toContain("Unbudgeted spending NOK 9,00");
    expect(container.textContent).toContain("NOK -9,00 Over plan");
    expect(container.textContent).toContain(
      "Totals include spending on cancelled items",
    );
    expect(container.textContent).not.toContain("Old bracket");
    expect(container.textContent).not.toContain("Create season budget");
    expect(container.textContent).not.toContain("Edit");
    await act(async () => {
      document
        .getElementById("show-cancelled")
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toContain("Old bracket");
    expect(container.textContent).toContain("Stored plan NOK 50,00");
    expect(container.textContent).toContain("Effective plan NOK 0,00");
  });

  it.each(["absent", "draft", "approved"] as const)(
    "keeps legacy %s budgets read-only even for the Head of Finance",
    async (status) => {
      session.capabilities = {
        ...memberCapabilities,
        createBudget: true,
        approveBudget: true,
        draftBudgetItems: true,
        protectedBudgetEdits: true,
        permittedImports: true,
      };
      session.budgets = budgets(status);
      await render();
      expect(container.textContent).toContain(
        "Season budget history is read-only",
      );
      for (const action of [
        "Create season budget",
        "Approve budget",
        "Add item",
        "Edit",
        "Cancel item",
        "Restore item",
        "Import budget",
        "Create unallocated item",
        "Save note",
      ])
        expect(
          [...container.querySelectorAll("button")].some(
            (button) => button.textContent === action,
          ),
        ).toBe(false);
      expect(container.querySelector("form")).toBeNull();
      expect(session.mutate).not.toHaveBeenCalled();
      if (status !== "absent")
        expect(container.textContent).toContain("Frame tube");
    },
  );
});
