import type { CompanyLogo } from "./company-logo";

const cacheName = "helix-company-logos-v2";
const week = 7 * 24 * 60 * 60 * 1000;
const missingRetry = 15 * 60 * 1000;
const pending = new Map<string, Promise<Blob | undefined>>();

async function fetchImage(url: string) {
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 404) return "missing";
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) return;
  const image = await response.blob();
  if (!image.size) return;

  // A successful HTTP response can still contain a broken image.
  if (typeof Image !== "undefined" && Image.prototype.decode) {
    const probe = new Image();
    probe.src = URL.createObjectURL(image);
    try {
      await probe.decode();
      if (probe.naturalWidth < 2 || probe.naturalHeight < 2) return;
    } finally {
      URL.revokeObjectURL(probe.src);
    }
  }
  return image;
}

async function fetchIcon(url: string) {
  if (import.meta.env.PROD) {
    const optimized = await fetchImage(
      `/_vercel/image?url=${encodeURIComponent(url)}&w=128&q=75`,
    ).catch(() => undefined);
    if (optimized) return optimized;
  }
  return fetchImage(url).catch(() => undefined);
}

async function readIcon({ primary, fallback }: CompanyLogo) {
  let cache: Cache | undefined;
  let stored: Response | undefined;
  try {
    cache = await globalThis.caches?.open(cacheName);
    stored = await cache?.match(primary);
    if (stored && Number(stored.headers.get("expires-at")) > Date.now())
      return stored.ok ? await stored.blob() : undefined;
  } catch {
    // Private browsing and storage policies can disable Cache Storage.
  }

  const first = await fetchIcon(primary);
  const result = first instanceof Blob ? first : await fetchIcon(fallback);
  const image = result instanceof Blob ? result : undefined;
  if (!image && stored?.ok) return stored.blob();
  if (!image && !(first === "missing" && result === "missing")) return;

  if (cache) {
    const entry = new Response(image, {
      status: image ? 200 : 404,
      headers: { "expires-at": String(Date.now() + (image ? week : missingRetry)) },
    });
    // A full cache shouldn't prevent displaying a freshly fetched icon.
    await cache.put(primary, entry).catch(() => undefined);
  }
  return image;
}

export function loadCompanyLogo(logo: CompanyLogo) {
  const existing = pending.get(logo.primary);
  if (existing) return existing;
  const request = readIcon(logo).finally(() => pending.delete(logo.primary));
  pending.set(logo.primary, request);
  return request;
}
