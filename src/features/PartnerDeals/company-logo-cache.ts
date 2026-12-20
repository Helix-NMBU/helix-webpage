const cacheName = "helix-company-logos-v1";
const week = 7 * 24 * 60 * 60 * 1000;
const missingRetry = 15 * 60 * 1000;
const pending = new Map<string, Promise<Blob | undefined>>();

async function fetchIcon(url: string) {
  const options: RequestInit = {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(8000),
  };
  if (import.meta.env.PROD) {
    const optimized = await fetch(`/_vercel/image?url=${encodeURIComponent(url)}&w=128&q=75`, options);
    // The optimizer can reject some formats, and local production builds have no optimizer.
    if (optimized.status !== 400 && !optimized.headers.get("content-type")?.startsWith("text/html"))
      return optimized;
  }
  return fetch(url, options);
}

async function readIcon(url: string) {
  let cache: Cache | undefined;
  let stored: Response | undefined;
  try {
    cache = await globalThis.caches?.open(cacheName);
    stored = await cache?.match(url);
    if (stored && Number(stored.headers.get("expires-at")) > Date.now())
      return stored.ok ? await stored.blob() : undefined;
  } catch {
    // Private browsing and storage policies can disable Cache Storage.
  }

  const response = await fetchIcon(url).catch(() => undefined);
  const missing = response?.status === 404;
  const image =
    response?.ok && response.headers.get("content-type")?.startsWith("image/")
      ? await response.blob()
      : undefined;
  if (!missing && !image?.size) return stored?.ok ? stored.blob() : undefined;

  if (cache) {
    const entry = new Response(image, {
      status: missing ? 404 : 200,
      headers: { "expires-at": String(Date.now() + (missing ? missingRetry : week)) },
    });
    // A full cache shouldn't prevent displaying a freshly fetched icon.
    await cache.put(url, entry).catch(() => undefined);
  }
  return image;
}

export function loadCompanyLogo(url: string) {
  const existing = pending.get(url);
  if (existing) return existing;
  const request = readIcon(url).finally(() => pending.delete(url));
  pending.set(url, request);
  return request;
}
