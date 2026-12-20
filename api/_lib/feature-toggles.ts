import { resolveFeatureToggles, type FeatureToggleKey } from "../../src/features/MemberPlatform/feature-toggles.js";
import { MemberCvError } from "./member-cv-error.js";
import { memberDatabase, type CvDatabase } from "./member-cv-service.js";

// Read on each request so a disabled feature stays off even for already-open clients.
export async function requireFeatureEnabled(key: FeatureToggleKey, db: CvDatabase = memberDatabase()): Promise<void> {
  const { rows } = await db.query<{ enabled: boolean }>(
    "select enabled from identity.feature_toggles where feature_key = $1", [key],
  );
  const enabled = rows[0]?.enabled ?? resolveFeatureToggles({})[key];
  if (!enabled) throw new MemberCvError(403, "This feature is disabled.");
}
