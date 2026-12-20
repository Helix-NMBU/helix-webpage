import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loadCompanyLogo } from "./company-logo-cache";
import { companyLogo } from "./company-logo";

const url = companyLogo("https://nmbu.no/private")!;
const icon = (body: string) => new Response(body, { headers: { "content-type": "image/png" } });
const request = vi.fn<typeof fetch>();

beforeEach(() => {
  const entries = new Map<string, Response>();
  vi.stubGlobal("caches", {
    open: async () => ({
      match: async (key: string) => entries.get(key)?.clone(),
      put: async (key: string, response: Response) => entries.set(key, response),
    }),
  });
  vi.stubGlobal("fetch", request);
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  request.mockReset();
});

it("shares simultaneous requests and refreshes after a week", async () => {
  request.mockResolvedValueOnce(icon("first")).mockResolvedValueOnce(icon("updated"));
  const [card, directory] = await Promise.all([loadCompanyLogo(url), loadCompanyLogo(url)]);
  expect(card).toBe(directory);
  vi.advanceTimersByTime(6 * 86400000);
  expect(await (await loadCompanyLogo(url))?.text()).toBe("first");
  expect(request).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(86400000);
  expect(await (await loadCompanyLogo(url))?.text()).toBe("updated");
  expect(request).toHaveBeenCalledTimes(2);
});

it("retries missing logos after fifteen minutes", async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(icon("found"));
  expect(await loadCompanyLogo(url)).toBeUndefined();
  expect(await loadCompanyLogo(url)).toBeUndefined();
  expect(request).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(15 * 60000);
  expect(await (await loadCompanyLogo(url))?.text()).toBe("found");
});

it("retains a previous icon through a transient failure and retries the refresh", async () => {
  request
    .mockResolvedValueOnce(icon("first"))
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(icon("next"));
  await loadCompanyLogo(url);
  vi.advanceTimersByTime(7 * 86400000);
  expect(await (await loadCompanyLogo(url))?.text()).toBe("first");
  expect(await (await loadCompanyLogo(url))?.text()).toBe("next");
});

it("shows the icon when persistent browser storage is blocked", async () => {
  vi.stubGlobal("caches", {
    open: async () => {
      throw new Error("blocked");
    },
  });
  request.mockResolvedValueOnce(icon("direct"));
  expect(await (await loadCompanyLogo(url))?.text()).toBe("direct");
});

it("uses the shared optimizer in production and falls back for unsupported images", async () => {
  vi.stubEnv("PROD", true);
  request.mockResolvedValueOnce(new Response(null, { status: 400 })).mockResolvedValueOnce(icon("original"));
  expect(await (await loadCompanyLogo(url))?.text()).toBe("original");
  expect(request.mock.calls.map(([source]) => source)).toEqual([
    `/_vercel/image?url=${encodeURIComponent(url)}&w=128&q=75`,
    url,
  ]);
  for (const [, options] of request.mock.calls)
    expect(options).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
});
