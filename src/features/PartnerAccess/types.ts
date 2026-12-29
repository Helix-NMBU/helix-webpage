export const PARTNER_TIERS = ["partner", "service", "bronze", "silver", "gold", "platinum", "main"] as const;
export type PartnerTier = typeof PARTNER_TIERS[number];

/** Whether contacts can use the portal today, from the saved switch and agreement dates. */
export type PartnerAccessState = "active" | "scheduled" | "ended" | "off";
export type PartnerContact = {
  id: string; name: string; email: string; active: boolean;
  /** Set only on older contacts that were given their own end date. */
  expiresAt: string | null;
};
export type PartnerAccount = {
  id: string; name: string; active: boolean; tier: PartnerTier | null;
  startsOn: string | null; endsOn: string | null;
  state: PartnerAccessState; revision: number; contacts: PartnerContact[];
};
export type PartnerAccessList = { partners: PartnerAccount[] };

export type PartnerAccessChange =
  | { operation: "partner"; id?: string; expectedRevision?: number; name?: string; active: boolean; tier: PartnerTier | null; startsOn: string | null; endsOn: string | null }
  | { operation: "contact"; id?: string; partnerId: string; expectedRevision: number; name: string; email: string; active: boolean };
