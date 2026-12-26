import { SponsorRequestError } from "../SponsorWorkspace/session";
import type { PartnerAccessChange, PartnerAccessList, PartnerAccessState, PartnerAccount } from "./types";

// Synthetic records for the dedicated loopback session. They last until the page reloads.
let partners: PartnerAccount[] = [
  {
    id: "partner-1", name: "Example Engineering", active: true, tier: "gold", startsOn: "2026-08-01", endsOn: "2099-07-31", state: "active", revision: 1,
    contacts: [
      { id: "contact-1", name: "Kim Example", email: "kim@example.invalid", active: true, expiresAt: null },
      { id: "contact-2", name: "", email: "former@example.invalid", active: false, expiresAt: null },
    ],
  },
  { id: "partner-2", name: "Northern Composites", active: true, tier: "bronze", startsOn: "2025-08-01", endsOn: "2026-07-31", state: "ended", revision: 2, contacts: [] },
];

function stateOf(partner: Pick<PartnerAccount, "active" | "startsOn" | "endsOn">): PartnerAccessState {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" }).format(new Date());
  if (!partner.active) return "off";
  if (partner.startsOn && partner.startsOn > today) return "scheduled";
  return partner.endsOn && partner.endsOn < today ? "ended" : "active";
}

export function localPartnerAccess(options: RequestInit): PartnerAccessList & { savedId?: string } {
  if (options.method !== "POST") return structuredClone({ partners });
  const change = JSON.parse(String(options.body)) as PartnerAccessChange;
  const id = change.operation === "partner" ? change.id : change.partnerId;
  const current = partners.find(item => item.id === id);
  if (id && !current) throw new SponsorRequestError("This partner or contact no longer exists. Reload the list.", 404);
  if (current && current.revision !== change.expectedRevision) {
    throw new SponsorRequestError("This partner changed since you opened it. Reload it before saving again.", 409);
  }
  let next: PartnerAccount;
  if (change.operation === "partner") {
    const { active, tier, startsOn, endsOn } = change;
    if (!current && partners.some(item => item.name.toLowerCase() === change.name?.trim().toLowerCase())) {
      throw new SponsorRequestError("This partner is already in the list. Edit the existing partner.", 409);
    }
    const base = current ?? { id: crypto.randomUUID(), name: change.name?.trim() ?? "", revision: 0, contacts: [] };
    next = { ...base, active, tier, startsOn, endsOn, state: stateOf(change), revision: base.revision + 1 };
  } else {
    const partner = current!;
    const email = change.email.trim().toLowerCase();
    if (partner.contacts.some(item => item.email === email && item.id !== change.id)) {
      throw new SponsorRequestError("This partner already has a contact with that email. Edit the existing contact.", 409);
    }
    const contact = { id: change.id ?? crypto.randomUUID(), name: change.name.trim(), email, active: change.active, expiresAt: null };
    next = {
      ...partner, revision: partner.revision + 1,
      contacts: [...partner.contacts.filter(item => item.id !== contact.id), contact].sort((a, b) => a.email.localeCompare(b.email)),
    };
  }
  partners = [...partners.filter(item => item.id !== next.id), next].sort((a, b) => a.name.localeCompare(b.name));
  return structuredClone({ partners, savedId: next.id });
}
