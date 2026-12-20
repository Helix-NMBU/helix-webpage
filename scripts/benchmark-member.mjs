// VITE_NEON_AUTH_URL=/api/auth npm run build
// node scripts/benchmark-member.mjs [--mail | --populated | --telemetry] [runs] [dist directory ...]
// All requests are fulfilled in-process or aborted. No member credentials are used.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { chromium } from "@playwright/test";
import { currentSeason } from "../src/libs/lib/season.ts";

const args = process.argv.slice(2);
const mail = args[0] === "--mail";
const populated = args[0] === "--populated";
const telemetry = args[0] === "--telemetry";
if (mail || populated || telemetry) args.shift();
const runs = Number(args.shift() ?? 10);
assert(Number.isInteger(runs) && runs > 0);
const builds = args.length ? args : ["dist"];
const origin = "https://internal.helixnmbu.no";
const memberId = "fixture-member";
const account = { email: "member@example.invalid", name: "Alex Example", role: "Member" };
const apiDelay = 25;
const messages = Array.from({ length: 25 }, (_, i) => ({
  id: String(i), threadId: "thread-" + i, from: "Jordan", subject: "Subject " + i,
  date: "2026-09-10T09:00:00Z", snippet: "Hello", unread: false, starred: false,
}));
const token = "fixture." + Buffer.from(JSON.stringify({ sub: memberId, exp: 4102444800 })).toString("base64url") + ".fixture";

function fixture(url, onRecruiting) {
  const action = url.searchParams.get("action") ?? url.searchParams.get("__module");
  switch (url.pathname) {
    case "/api/auth/get-session": return { user: { id: memberId, ...account }, session: { userId: memberId } };
    case "/api/auth/token": return { token };
    case "/api/member-login":
      if (action === "workspace") return { viewerId: memberId, members: [], projects: [], departments: [], projectAccess: false, canManageProjects: false };
      if (!action) return { account };
      break;
    case "/api/member-access":
      if (action === "self") return { memberId, ...account, roles: [], features: ["recruitment.manage"], sponsorPages: {}, appConnections: { gmail: true, calendar: false } };
      break;
    case "/api/finance":
      if (action === "capabilities") return { memberId, viewVersion: 1, profiles: [], capabilities: { publicBudgets: true }, seasonCode: null, today: "2026-12-20" };
      break;
    case "/api/website":
      if (action === "session") return account;
      if (action === "applications") {
        if (!populated) return { applications: [], nextOffset: null };
        const offset = Number(url.searchParams.get("offset"));
        const applications = Array.from({ length: Math.min(100, 205 - offset) }, (_, i) => ({
          id: (onRecruiting ? "current-" : "preload-") + (offset + i), created_at: "2026-10-26",
          season: currentSeason(), full_name: "Applicant " + (offset + i), email: "applicant@example.invalid",
          position_title: "Engineer", study_program: "Robotics", interested_departments: [],
        }));
        return { applications, nextOffset: offset < 200 ? offset + 100 : null };
      }
      if (action === "manage-positions") return { positions: [] };
      break;
    case "/api/gmail-status": return { connected: true };
    case "/api/gmail":
      if (action === "calendar" && url.searchParams.has("status")) return { connected: false };
      if (action === "messages") return { messages, nextPageToken: null };
      if (action === "message") return {
        ...messages.find(m => m.id === url.searchParams.get("id")),
        body: "Inbox body", htmlBody: "", replyTo: "fixture@example.invalid",
      };
      if (action === "signature") return {
        member: { ...account, phone: "" },
        settings: { enabled: false, logoUrl: "", logoAlt: "", lines: [], links: [], linkColor: "#000000" },
        signature: { html: "", text: "" }, revision: 1,
      };
      break;
  }
  throw new Error("Unknown fixture route: " + url.pathname + " " + action);
}

async function fixturePage(browser, directory) {
  const root = resolve(directory);
  const context = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1500, height: 1000 }, reducedMotion: "reduce" });
  const calls = [];
  const samples = [];
  const traces = [];
  const errors = [];
  let onRecruiting = false;
  try {
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      try {
        if (url.pathname.startsWith("/api/")) {
          if (telemetry && url.pathname === "/api/member-login" && url.searchParams.get("__module") === "performance") {
            const req = route.request();
            assert.equal(req.method(), "POST");
            assert.equal(req.headers().origin, origin);
            assert.equal(req.headers().authorization, "Bearer " + token);
            assert.doesNotMatch(req.postData(), /fixture|@|Bearer|private|[?&]/);
            samples.push(req.postDataJSON());
            return await route.fulfill({ status: 204 });
          }
          if (telemetry) traces.push(route.request().headers()["x-helix-trace"]);
          calls.push(url.pathname + url.search);
          const json = fixture(url, onRecruiting);
          if (telemetry) {
            await pause(url.searchParams.get("__module") === "workspace" ? 510 : apiDelay);
            return await route.fulfill({ json, headers: { "Server-Timing": "app;dur=15, sql;dur=10, queries;dur=3, cold;dur=0" } });
          }
          await pause(apiDelay);
          return await route.fulfill({ json });
        }
        const file = resolve(root, ["/", "/mail"].includes(url.pathname) ? "index.html" : "." + url.pathname);
        assert(file.startsWith(root + sep));
        return await route.fulfill({ path: file });
      } catch (error) {
        errors.push(String(error));
        await route.abort();
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", (error) => errors.push(error.message));
    return { page, context, calls, samples, traces, errors, beginVisit: () => { onRecruiting = true; } };
  } catch (error) {
    await context.close();
    throw error;
  }
}

// Production-shaped build, synthetic credentials and responses, all DNS blocked.
async function checkTelemetry(browser, directory) {
  const { page, context, samples, traces, errors } = await fixturePage(browser, directory);
  async function check(n, kind, route) {
    for (let i = 0; i < 200 && samples.length < n && !errors.length; i++) await pause(25);
    assert.deepEqual(errors, []);
    assert.equal(samples.length, n, "Build with VERCEL_ENV=production and a fixture VERCEL_GIT_COMMIT_SHA");
    const sample = samples[n - 1];
    assert.deepEqual([sample.kind, sample.route, sample.outcome], [kind, route, "usable"]);
    assert.equal(new Set(samples.map(s => s.trace)).size, n);
    return sample;
  }
  try {
    await page.goto(origin + "/?test=private");
    const home = await check(1, "initial", "/");
    assert(home.ms >= 510);
    assert(home.stages.session > 0 && home.stages.token > 0 && home.stages.login > 0);
    assert.equal(home.requests.find(r => r.endpoint === "workspace").queries, 3);
    assert(traces.length >= 5 && traces.every(value => value === home.trace));
    await page.getByRole("button", { name: "Inbox" }).click();
    const mail = await check(2, "spa", "/mail");
    assert(mail.requests.some(r => r.endpoint === "gmail_list" && r.status === 200));
    await page.goBack();
    await check(3, "spa", "/");
    await page.reload();
    await check(4, "reload", "/");
    const recruiting = page.getByRole("link", { name: "Recruiting" });
    if (!await recruiting.isVisible()) await page.getByRole("button", { name: "Toggle Management pages" }).click();
    await recruiting.click();
    const list = await check(5, "spa", "/recruiting");
    assert.equal(list.requests.filter(r => r.endpoint === "recruitment" && r.status === 200).length, 2);
    return { samples: samples.length };
  } finally {
    await context.close();
  }
}

async function warmInbox(browser, directory) {
  const { page, calls, errors } = await fixturePage(browser, directory);
  await page.goto(origin + "/mail");
  await page.locator('button[aria-label="Jordan, Subject 0"]').waitFor();
  const select = index => page.evaluate(async i => {
    const row = document.querySelector('button[aria-label="Jordan, Subject ' + i + '"]');
    if (!row || row.disabled) throw new Error("Row unavailable");
    const start = performance.now();
    row.click();
    // Require continuous readiness for 150 ms so a list refresh cannot produce
    // a false early result. The stability window is excluded from latency.
    let ready;
    while (performance.now() - start < 5000) {
      await new Promise(requestAnimationFrame);
      const title = document.querySelector("main h1")?.textContent;
      const reply = document.querySelector('button[aria-label="Reply"]');
      if (title === "Subject " + i && reply && !reply.disabled && !row.disabled) ready ??= performance.now() - start;
      else ready = undefined;
      if (ready !== undefined && performance.now() - start - ready >= 150) return Math.round(ready);
    }
    throw new Error("Timed out waiting for enabled actions");
  }, index);
  await select(0);
  await select(1);
  await pause(4 * apiDelay);
  calls.length = 0;
  return async i => {
    const selection = await select(i % 2);
    assert.deepEqual(errors, []);
    const requests = calls.splice(0);
    return { selection, lists: requests.filter(path => path.includes("action=messages")).length,
      details: requests.filter(path => path.includes("action=message&")).length, total: requests.length };
  };
}

async function measureHome(browser, directory) {
  const { page, context, calls, errors, beginVisit } = await fixturePage(browser, directory);
  try {
    await page.addInitScript(recruitingMarker => {
      let start = 0;
      document.addEventListener("click", () => { start = performance.now(); }, true);
      window.samples = [];
      let previous;
      const observe = () => {
        const marker = document.getElementById("workspace-home-title") ??
          document.querySelector(recruitingMarker);
        if (marker && marker !== previous && marker.getClientRects().length) {
          previous = marker;
          const from = start;
          requestAnimationFrame(() => window.samples.push(Math.round(performance.now() - from)));
        }
        requestAnimationFrame(observe);
      };
      requestAnimationFrame(observe);
    }, populated ? '[aria-controls="application-current-0"]' : '[data-slot="empty-title"]');
    const waitForFrame = async (count) => page.waitForFunction(n => window.samples.length >= n, count);
    try {
      await page.goto(origin);
      await waitForFrame(1);
      const badges = page.getByRole("group", { name: "App connections" });
      await badges.locator('[aria-label="Gmail"]').waitFor();
      const recruiting = page.getByRole("link", { name: "Recruiting" });
      if (!await recruiting.isVisible()) await page.getByRole("button", { name: "Toggle Management pages" }).click();
      await recruiting.waitFor();
      await pause((populated ? 12 : 4) * apiDelay);
      const opens = calls.length;
      for (const path of ["/api/auth/get-session", "/api/auth/token", "/api/member-login"]) {
        assert.equal(calls.filter(url => url.split("?")[0] === path && !url.includes("__module")).length, 1, path);
      }
      const privateReads = calls.filter(path => /action=(applications|manage-positions)/.test(path)).length;
      beginVisit();
      await recruiting.click();
      await waitForFrame(2);
      assert.equal(calls.filter(path => path.includes("action=applications")).length,
        (populated ? 3 : 1) * (1 + Number(privateReads > 0)));
      if (populated) assert.equal(await page.locator('[aria-controls^="application-current-"]').count(), 205);
      const beforeReturn = calls.length;
      await page.getByRole("button", { name: "Home", exact: true }).click();
      await waitForFrame(3);
      await badges.locator('[aria-label="Gmail"]').waitFor();
      await pause(4 * apiDelay);
      assert.deepEqual(errors, []);
      const [home, recruitingPage, revisit] = await page.evaluate(() => window.samples);
      return { home, recruitingPage, revisit, opens, privateReads, revisitRequests: calls.length - beforeReturn };
    } catch (error) {
      console.error({ errors, calls, content: (await page.locator("body").innerText()).slice(0, 400) });
      throw error;
    }
  } finally {
    await context.close();
  }
}

const results = new Map(builds.map(build => [build, []]));
for (const build of builds) await readFile(resolve(build, "index.html"));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  const measure = new Map();
  for (const build of builds) measure.set(build, mail ? await warmInbox(browser, build) : () => telemetry ? checkTelemetry(browser, build) : measureHome(browser, build));
  for (let i = 0; i < runs; ++i) {
    for (const build of i % 2 ? [...builds].reverse() : builds) results.get(build).push(await measure.get(build)(i));
  }
  for (const [build, samples] of results) {
    const stats = {};
    for (const name of Object.keys(samples[0])) {
      const sorted = samples.map(s => s[name]).sort((a, b) => a - b);
      const mid = (sorted.length - 1) / 2;
      stats[name] = { median: (sorted[Math.floor(mid)] + sorted[Math.ceil(mid)]) / 2,
        ...(runs >= 40 ? { p95: sorted[Math.ceil(0.95 * runs) - 1] } : {}), min: sorted[0], max: sorted.at(-1) };
    }
    console.log(JSON.stringify({ build, chromium: browser.version(), runs, apiDelay, mail, populated, telemetry, stats }));
  }
} finally {
  await browser.close();
}
