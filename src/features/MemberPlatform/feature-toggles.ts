// Shared by the member app and API. The database only needs one row per override.
export const FEATURE_TOGGLES = [
  { key: "calendar", label: "Calendar", description: "Google Calendar, and upcoming events on Home", defaultEnabled: true },
  { key: "inbox", label: "Inbox", description: "Gmail inside Helix", defaultEnabled: true },
  { key: "feedback", label: "Report a bug", description: "Bug reports and feature requests", defaultEnabled: true },
] as const;

export type FeatureToggleKey = typeof FEATURE_TOGGLES[number]["key"];
export type FeatureToggles = Record<FeatureToggleKey, boolean>;

export function isFeatureToggleKey(value: unknown): value is FeatureToggleKey {
  return FEATURE_TOGGLES.some(({ key }) => key === value);
}

export function resolveFeatureToggles(overrides: unknown): FeatureToggles {
  const values = overrides && typeof overrides === "object" ? overrides as Record<string, unknown> : {};
  return Object.fromEntries(FEATURE_TOGGLES.map(({ key, defaultEnabled }) => {
    const enabled = values[key];
    return [key, typeof enabled === "boolean" ? enabled : defaultEnabled];
  })) as FeatureToggles;
}
