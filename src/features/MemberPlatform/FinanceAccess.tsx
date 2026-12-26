import { hasVisibleApprovedFinances } from "../Finance/finance-calculations";
import { MEMBER_ACCESS_CHANGED } from "./member-access-api";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "@libs/components/ui/button";
import { FinancePageSkeleton, MemberRouteSkeleton } from "./LoadingSkeletons";
import { presentPurchases } from "../Finance/access";
import { createFinanceApi, FinanceRequestError } from "../Finance/repository";
import { CvRequestError } from "../MemberCV/repository";
import type { FinancePageId } from "../Finance/routes";
import type {
  BankSnapshot,
  FinanceCapabilitiesResponse,
  FinanceCapabilitySet,
  FinanceMutationResult,
  FinanceProfile,
  FinancingView,
  PublicBudgets,
  PublicOverview,
  PurchasesView,
} from "../Finance/types";
import { useNotify } from "./MemberNotifications";

type Access = "loading" | "allowed" | "denied" | "unavailable";
type FinanceState = {
  access: Access;
  capabilities: FinanceCapabilitySet | null;
  profiles: FinanceProfile[];
  viewVersion: number | null;
  seasonCode: string | null;
  approvalThresholdNok: string | null;
  today: string | null;
  overview: PublicOverview | null;
  budgets: PublicBudgets | null;
  purchases: PurchasesView | null;
  financing: FinancingView | null;
  pageLoading: boolean;
  expanded: Record<string, boolean>;
};
type FinanceSession = FinanceState & {
  bankSnapshot: () => Promise<BankSnapshot | null>;
  retry: () => void;
  refresh: () => Promise<void>;
  loadPage: (page: FinancePageId, options?: { requestRecordId?: string; unpaidOnly?: boolean }) => Promise<void>;
  mutate: (body: Record<string, unknown>) => Promise<FinanceMutationResult>;
  setExpanded: (id: string, open: boolean) => void;
  setFormDirty: (id: string, dirty: boolean) => void;
};

const emptyState: FinanceState = {
  access: "loading",
  capabilities: null,
  profiles: [],
  viewVersion: null,
  seasonCode: null,
  approvalThresholdNok: null,
  today: null,
  overview: null,
  budgets: null,
  purchases: null,
  financing: null,
  pageLoading: false,
  expanded: {},
};

const FinanceContext = createContext<FinanceSession | null>(null);

function errorStatus(error: unknown): number {
  return error instanceof FinanceRequestError || error instanceof CvRequestError ? error.status : 0;
}

function visibleBudgets(budgets: PublicBudgets | null, capabilities: FinanceCapabilitySet): PublicBudgets | null {
  if (!budgets || budgets.budgetStatus !== "draft" || capabilities.draftBudgetItems || hasVisibleApprovedFinances(budgets)) return budgets;
  return { ...budgets, departments: [], choices: { systems: [], items: [] }, earmarkChoices: [] };
}

export function FinanceAccessProvider({ children, userId }: { children: ReactNode; userId: string }) {
  const owner = useRef<string | null>(userId);
  owner.current = userId;
  const api = useMemo(() => createFinanceApi(owner), []);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<FinanceState>(emptyState);
  const active = useRef(false);
  const generation = useRef(0);
  const pageTokens = useRef<Record<FinancePageId, number>>({ overview: 0, purchases: 0, budgets: 0, financing: 0 });
  const capabilityRef = useRef<FinanceCapabilitySet | null>(null);
  const revalidationToken = useRef(0);
  const dirtyIds = useRef(new Set<string>());
  const viewVersionRef = useRef<number | null>(null);
  const notify = useNotify();
  viewVersionRef.current = state.viewVersion;
  const applyCapabilities = useCallback((body: FinanceCapabilitiesResponse) => {
    const previous = capabilityRef.current;
    const lostCapability = previous !== null && (Object.keys(previous) as (keyof FinanceCapabilitySet)[])
      .some((key) => previous[key] && !body.capabilities[key]);
    capabilityRef.current = body.capabilities;
    // All cached pages may contain fields for an old grant. Discard them and
    // invalidate in-flight reads before allowing a fresh, role-filtered read.
    if (lostCapability) generation.current += 1;
    setState((current) => ({
      ...current,
      access: "allowed",
      capabilities: body.capabilities,
      profiles: body.profiles,
      viewVersion: body.viewVersion,
      seasonCode: body.seasonCode,
      approvalThresholdNok: body.approvalThresholdNok,
      today: body.today,
      overview: lostCapability ? null : current.overview,
      financing: !lostCapability && body.capabilities.financing ? current.financing : null,
      budgets: lostCapability ? null : visibleBudgets(current.budgets, body.capabilities),
      purchases: lostCapability ? null : current.purchases ? presentPurchases(current.purchases, body.capabilities) : null,
      pageLoading: lostCapability ? false : current.pageLoading,
    }));
  }, []);
  const fail = useCallback((error: unknown) => {
    const status = errorStatus(error);
    if (status === 401 || status === 403) {
      generation.current += 1;
      capabilityRef.current = null;
      revalidationToken.current += 1;
      dirtyIds.current.clear();
      setState({ ...emptyState, access: "denied", pageLoading: false });
      return;
    }
    setState((current) => ({ ...current, access: current.access === "allowed" ? "allowed" : "unavailable", pageLoading: false }));
    notify("Could not load finance", error instanceof Error ? error.message : "Please try again.", {
      id: "finance-access",
      variant: "error",
      href: null,
      action: { label: "Try again", onClick: () => { generation.current += 1; setAttempt((value) => value + 1); } },
    });
  }, [notify]);
  const retry = useCallback(() => { generation.current += 1; setAttempt((value) => value + 1); }, []);
  useEffect(() => {
    active.current = true;
    const current = ++generation.current;
    capabilityRef.current = null;
    revalidationToken.current += 1;
    dirtyIds.current.clear();
    setState(emptyState);
    const stopInvoices = api.watchInvoices?.({
      updated(result) {
        if (!active.current || generation.current !== current) return;
        setState(value => ({...value, viewVersion: Math.max(value.viewVersion ?? 0, result.viewVersion)}));
        const evidence = result.invoiceEvidence;
        if (evidence && evidence.pending + evidence.transferring === 0) notify("Invoice evidence updated", evidence.needsAttention ? "Some invoice transfers need Finance attention. Open Recovery to continue." : "Invoice evidence is confirmed in Drive.", {variant:evidence.needsAttention ? "warning" : "success", href:null});
      },
      accessEnded(error) { if (active.current && generation.current === current) fail(error); },
      interrupted() { if (active.current && generation.current === current) notify("Invoice transfer interrupted", "The purchase is saved. Transfers will resume while this session is open; Finance Recovery remains available.", {variant:"warning",href:null}); },
    });
    void api.capabilities().then((body) => {
      if (!active.current || generation.current !== current) return;
      applyCapabilities(body);
    }).catch((error: unknown) => {
      if (!active.current || generation.current !== current) return;
      fail(error);
    });
    return () => { active.current = false; generation.current += 1; stopInvoices?.(); };
  }, [api, applyCapabilities, attempt, fail, notify, userId]);
  const revalidate = useCallback(() => {
    const current = generation.current;
    const previousVersion = viewVersionRef.current;
    const token = ++revalidationToken.current;
    // The server reads capabilities and version in one database snapshot.
    // A separate version request can pair a revocation with stale privileges.
    return api.capabilities().then((body) => {
      if (!active.current || generation.current !== current || revalidationToken.current !== token) return;
      const viewVersion = body.viewVersion;
      applyCapabilities(body);
      if (previousVersion !== null && viewVersion !== previousVersion && dirtyIds.current.size > 0) {
        notify("Finance was updated", "Your unsaved changes are still in the form.", {
          id: "finance-unsaved-update",
          variant: "info",
          href: null,
        });
      }
    }).catch((error: unknown) => {
      if (!active.current || generation.current !== current || revalidationToken.current !== token) return;
      fail(error);
    });
  }, [api, applyCapabilities, fail, notify]);
  useEffect(() => {
    const onFocus = () => revalidate();
    window.addEventListener("focus", onFocus);
    window.addEventListener(MEMBER_ACCESS_CHANGED, onFocus);
    window.addEventListener("helix-workspace-updated",onFocus);
    return () => { window.removeEventListener("focus", onFocus); window.removeEventListener(MEMBER_ACCESS_CHANGED, onFocus);window.removeEventListener("helix-workspace-updated",onFocus); };
  }, [revalidate]);
  const bankSnapshot = useCallback(() => api.bankSnapshot(), [api]);
  const mutate = useCallback(async (body: Record<string, unknown>) => {
    const current = generation.current;
    try {
      const result = await api.mutate(body);
      if (active.current && generation.current === current && typeof result.viewVersion === "number") {
        const nextVersion = result.viewVersion;
        setState((value) => value.viewVersion !== null && value.viewVersion >= nextVersion ? value : { ...value, viewVersion: nextVersion });
      }
      return result;
    } catch (error) {
      if (active.current && generation.current === current && errorStatus(error) === 401) fail(error);
      else if (active.current && generation.current === current && errorStatus(error) === 403) await revalidate();
      throw error;
    }
  }, [api, fail, revalidate]);
  const loadPage = useCallback(async (page: FinancePageId, options?: { requestRecordId?: string; unpaidOnly?: boolean }) => {
    const current = generation.current;
    const token = ++pageTokens.current[page];
    setState((value) => ({ ...value, pageLoading: true }));
    try {
      if (page === "financing") {
        const financing = await api.financing();
        if (!active.current || generation.current !== current || pageTokens.current[page] !== token) return;
        setState((value) => {
          if (value.access !== "allowed" || !value.capabilities?.financing) return { ...value, financing: null, pageLoading: false };
          return { ...value, financing, viewVersion: Math.max(value.viewVersion ?? 0, financing.viewVersion), pageLoading: false };
        });
        return;
      }
      if (page === "purchases") {
        const purchases = await api.purchases(options?.requestRecordId, options?.unpaidOnly);
        if (!active.current || generation.current !== current || pageTokens.current[page] !== token) return;
        setState((value) => {
          if (value.access !== "allowed" || !value.capabilities) return { ...value, pageLoading: false };
          return { ...value, purchases: presentPurchases(purchases, value.capabilities), viewVersion: Math.max(value.viewVersion ?? 0, purchases.viewVersion), pageLoading: false };
        });
        return;
      }
      if (page === "budgets") {
        const budgets = await api.budgets();
        if (!active.current || generation.current !== current || pageTokens.current[page] !== token) return;
        setState((value) => {
          if (value.access !== "allowed" || !value.capabilities) return { ...value, pageLoading: false };
          return { ...value, budgets: visibleBudgets(budgets, value.capabilities), viewVersion: Math.max(value.viewVersion ?? 0, budgets.viewVersion), pageLoading: false };
        });
        return;
      }
      const overview = await api.overview();
      if (!active.current || generation.current !== current || pageTokens.current[page] !== token) return;
      setState((value) => (
        value.access === "allowed"
          ? { ...value, overview, viewVersion: Math.max(value.viewVersion ?? 0, overview.viewVersion), pageLoading: false }
          : { ...value, pageLoading: false }
      ));
    } catch (error) {
      if (!active.current || generation.current !== current || pageTokens.current[page] !== token) return;
      if (errorStatus(error) === 403 || errorStatus(error) === 401) {
        if (page === "financing" && errorStatus(error) === 403) {
          // A financing denial may indicate that the entire profile changed.
          // Hide all previously granted controls and invalidate in-flight page
          // reads until the server returns a fresh capability snapshot.
          generation.current += 1;
          setState((value) => ({ ...emptyState, expanded: value.expanded }));
          await revalidate();
        } else fail(error);
        return;
      }
      setState((value) => ({ ...value, pageLoading: false }));
      notify("Could not load finance", error instanceof Error ? error.message : "Please try again.", {
        id: `finance-${page}`,
        variant: "error",
        href: null,
        action: { label: "Try again", onClick: () => { void loadPage(page); } },
      });
    }
  }, [api, fail, notify, revalidate]);
  const setExpanded = useCallback((id: string, open: boolean) => {
    setState((current) => ({ ...current, expanded: { ...current.expanded, [id]: open } }));
  }, []);
  const setFormDirty = useCallback((id: string, dirty: boolean) => {
    if (dirty) dirtyIds.current.add(id);
    else dirtyIds.current.delete(id);
  }, []);
  const value = useMemo(
    () => ({ ...state, bankSnapshot, retry, refresh: revalidate, loadPage, mutate, setExpanded, setFormDirty }),
    [state, bankSnapshot, retry, revalidate, loadPage, mutate, setExpanded, setFormDirty],
  );
  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

/** Scoped department hosts may inspect an already verified Finance capability without requiring the provider. */
export function useOptionalFinanceAccess(){return useContext(FinanceContext);}

export function useFinanceAccess() {
  const session = useContext(FinanceContext);
  if (!session) throw new Error("FinanceAccessProvider is required.");
  return session;
}

export function FinanceGate({ page, children }: { page: FinancePageId | "tasks"; children: ReactNode }) {
  const session = useFinanceAccess();
  const notify = useNotify();
  const announced = useRef<string | null>(null);
  const financingDenied = session.access === "allowed" && page === "financing" && session.capabilities !== null && !session.capabilities.financing;
  useEffect(() => {
    const key = `${session.access}:${page}:${financingDenied}`;
    if (announced.current === key) return;
    announced.current = key;
    if (session.access === "denied") {
      notify("Finance access required", "Sign in with your Helix account and ask an administrator for the Finance role.", { id: "finance-denied", variant: "error", href: null });
    }
    if (session.access === "unavailable") {
      notify("Could not check finance access", "Please try again.", { id: "finance-unavailable", variant: "error", href: null, action: { label: "Try again", onClick: session.retry } });
    }
    if (financingDenied) {
      notify("Financing access required", "Financing is available to business and finance profiles.", { id: "finance-financing-denied", variant: "error", href: "/finance" });
    }
  }, [financingDenied, notify, page, session.access, session.retry]);
  if (session.access === "loading") return page === "tasks" ? <MemberRouteSkeleton /> : <FinancePageSkeleton page={page} />;
  if (session.access === "denied") return <Navigate to="/" replace />;
  if (session.access === "unavailable") return <Button className="self-start" variant="outline" onClick={session.retry}>Try again</Button>;
  if (financingDenied) return <Navigate to="/finance" replace />;
  return children;
}
