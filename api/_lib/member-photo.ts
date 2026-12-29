import { decodeJwt } from "jose";
import type { CvDatabase } from "./member-cv-service.js";

type VerifyGoogle = (idToken: string) => Promise<{ googleSub: string; picture?: string } | null>;
type PhotoSource = { userId: string; googleSub: string; idToken: string | null; storedPhoto: string | null | undefined };

function googlePhoto(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname.endsWith(".googleusercontent.com") ? value : null;
  } catch {
    return null;
  }
}

// The unverified read only decides whether there is anything to do. Google ID
// tokens last an hour, so an older sign-in stops here without a network call.
function mayHaveNewPhoto(idToken: string, storedPhoto: string | null | undefined): boolean {
  try {
    const { picture, exp } = decodeJwt(idToken);
    const photo = googlePhoto(picture);
    return photo !== null && photo !== storedPhoto && typeof exp === "number" && exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

/** Neon Auth copies the Google photo only when it creates a login, so keep our own current copy. Never blocks sign-in. Returns the photo when a new one was saved. */
export async function syncMemberPhoto(db: CvDatabase, verifyGoogle: VerifyGoogle, source: PhotoSource): Promise<string | undefined> {
  if (!source.idToken || !mayHaveNewPhoto(source.idToken, source.storedPhoto)) return undefined;
  try {
    const claims = await verifyGoogle(source.idToken);
    const photo = googlePhoto(claims?.picture);
    if (!claims || !photo || claims.googleSub !== source.googleSub) return undefined;
    await db.query(
      "update identity.members set photo_url = $3 where auth_user_id = $1 and google_sub = $2 and photo_url is distinct from $3",
      [source.userId, source.googleSub, photo],
    );
    return photo;
  } catch (error) {
    console.error("Member photo sync failed.", { code: (error as { code?: unknown } | null)?.code ?? null });
    return undefined;
  }
}
