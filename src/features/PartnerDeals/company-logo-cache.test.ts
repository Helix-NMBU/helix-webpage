import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loadCompanyLogo } from "./company-logo-cache";
import { companyLogo } from "./company-logo";

const logo = companyLogo("https://nmbu.no/private")!;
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
  const [card, directory] = await Promise.all([loadCompanyLogo(logo), loadCompanyLogo(logo)]);
  expect(card).toBe(directory);
  vi.advanceTimersByTime(6 * 86400000);
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("first");
  expect(request).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(86400000);
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("updated");
  expect(request).toHaveBeenCalledTimes(2);
});

it("retries missing logos after fifteen minutes", async () => {
  request
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(icon("found"));
  expect(await loadCompanyLogo(logo)).toBeUndefined();
  expect(await loadCompanyLogo(logo)).toBeUndefined();
  expect(request).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(15 * 60000);
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("found");
});

it("retains a previous icon through a transient failure and retries the refresh", async () => {
  request
    .mockResolvedValueOnce(icon("first"))
    .mockRejectedValueOnce(new Error("offline"))
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(icon("next"));
  await loadCompanyLogo(logo);
  vi.advanceTimersByTime(7 * 86400000);
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("first");
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("next");
});

it("shows the icon when persistent browser storage is blocked", async () => {
  vi.stubGlobal("caches", {
    open: async () => {
      throw new Error("blocked");
    },
  });
  request.mockResolvedValueOnce(icon("direct"));
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("direct");
});

it("uses the shared optimizer in production and falls back for unsupported images", async () => {
  vi.stubEnv("PROD", true);
  request.mockResolvedValueOnce(new Response(null, { status: 400 })).mockResolvedValueOnce(icon("original"));
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("original");
  expect(request.mock.calls.map(([source]) => source)).toEqual([
    `/_vercel/image?url=${encodeURIComponent(logo.primary)}&w=128&q=75`,
    logo.primary,
  ]);
  for (const [, options] of request.mock.calls)
    expect(options).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
});

it("shares and caches the second website icon when the optimizer returns a 404", async () => {
  vi.stubEnv("PROD", true);
  request.mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(icon("backup"));
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("backup");
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("backup");
  expect(request.mock.calls.map(([source]) => source)).toEqual(
    [logo.primary, logo.fallback].map(source => `/_vercel/image?url=${encodeURIComponent(source)}&w=128&q=75`),
  );
});

it("recovers from an optimizer outage and invalid image responses", async () => {
  vi.stubEnv("PROD", true);
  request.mockRejectedValueOnce(new Error("timeout"))
    .mockResolvedValueOnce(new Response("not an icon"))
    .mockResolvedValueOnce(icon(""))
    .mockResolvedValueOnce(icon("recovered"));
  expect(await (await loadCompanyLogo(logo))?.text()).toBe("recovered");
  expect(request.mock.calls[3][0]).toBe(logo.fallback);
});
