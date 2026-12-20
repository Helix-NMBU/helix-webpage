import { describe, expect, it } from "vitest";
import { capabilitiesForProfiles } from "../Finance/access";
import { guideAccess } from "./guide-access";
import { resolveFeatureToggles } from "./feature-toggles";
import { guideCatalog } from "./user-guide";

describe("User Guide without a browser", () => {
  it("returns localized content and a stable citation in either language", () => {
    const en = guideCatalog("en", {}).find("language")!;
    const nb = guideCatalog("nb", {}).find("language")!;
    expect(en.href).toBe("/user-guide#language");
    expect(nb.href).toBe(en.href);
    expect(nb.language).toBe("nb");
    expect(nb.text).toContain("Språk i CV-skjemaet");
    expect(guideCatalog("nb", {}).search("BOKMÅL   innstillinger")).toContainEqual(nb);
    expect(en.text).toContain("Select Settings.");
    expect(en.text).toContain(en.help);
  });

  // Active MemberPlatform routes. Redirects, sign-in and inactive previews have no workflow.
  const coverage: Record<string, string[]> = {
    "/": ["chats", "sidebar", "purchases", "feedback", "feature-toggles"],
    "/chats/:chatId": ["chats"],
    "/calendar": ["calendar"],
    "/mail": ["inbox"],
    "/tasks": ["tasks"],
    "/tasks/:taskId": ["tasks"],
    "/projects": ["projects", "planning"],
    "/projects/:projectId": ["projects", "planning", "project-budget"],
    "/season-overview": ["season", "schedule"],
    "/members": ["members", "membership", "position"],
    "/members/:memberId/:view?": ["members", "sidebar"],
    "/departments": ["departments"],
    "/departments/:departmentId": ["departments", "department-settings", "department-budget"],
    "/departments/:departmentId/tasks": ["tasks"],
    "/departments/:departmentId/projects": ["projects"],
    "/departments/management/vehicle-systems": ["vehicles"],
    "/finance": ["finance", "balance", "income"],
    "/finance/budgets": ["finance"],
    "/finance/budgets/:budgetDepartmentSlug": ["finance", "approvals"],
    "/finance/funding-applications": ["funding"],
    "/finance/sponsor-reviews": ["sponsor-reviews"],
    "/companies": ["directory"],
    "/contacts": ["directory"],
    "/sponsor-pipeline": ["pipeline"],
    "/partner-deals": ["agreements"],
    "/recruiting": ["recruiting"],
    "/profile": ["profile", "cv-sharing"],
    "/settings": ["settings", "language", "signature"],
    "/user-guide": ["guide"],
  };

  const fullAccess = {
    member: {
      roles: [{ key: "platform_administrator", label: "Admin" }],
      featureToggles: resolveFeatureToggles({}),
      features: ["recruitment.manage", "member_access.manage"],
      sponsorPages: { pipeline: true, directory: true, agreements: true, financeReviews: true },
    },
    workspace: {
      viewerId: "one", canAdmin: true, projectAccess: true, canManageProjects: true, members: [],
      departments: [{ id: "team", name: "Management", season: "S27", revision: 1, memberIds: ["one"], leadId: "one" }],
      projects: [{
        id: "p", season: "S27", revision: 1, name: "Car", category: "production", moduleKeys: ["production"], departments: ["Management"],
        deadline: null, description: "", leadIds: ["one"], total: 0, done: 0, milestones: [],
      }],
    },
    finance: { access: "allowed", capabilities: capabilitiesForProfiles(["head_of_finance"]), profiles: ["head_of_finance"] },
    recruiter: true,
  } satisfies Parameters<typeof guideAccess>[0];

  const grants = guideAccess(fullAccess);
  it.each(["en", "nb"] as const)("points members to the mounted controls in %s", language => {
    const guide = guideCatalog(language, grants);
    const purchase = guide.find("purchases")!;
    expect(purchase.steps[0]).toContain(language === "en" ? "bottom right" : "nederst til høyre");
    expect(purchase.text).toContain("Attach receipt or invoice");
    expect(purchase.text).toContain(language === "en" ? "optional" : "valgfritt");

    const planning = guide.find("planning")!;
    expect(planning.text).toContain("Milestones");
    expect(planning.text).toMatch(/Tasks.*List.*New task/);
    expect(planning.result).toContain(language === "en" ? "list" : "listen");
    expect(guide.find("projects")?.text).toContain(language === "en" ? "List and Board show the same tasks" : "List og Board viser de samme oppgavene");

    const members = guide.find("members")!;
    expect(members.text).toMatch(/Add filter.*Admin.*Member/);
    expect(members.text).toContain(language === "en" ? "access role" : "tilgangsrolle");
  });

  it("covers each workflow in both languages with unique, stable, searchable citations", () => {
    const en = guideCatalog("en", grants);
    const nb = guideCatalog("nb", grants);
    const expected = [...new Set(Object.values(coverage).flat())].sort();
    for (const catalog of [en, nb]) {
      expect(catalog.search("").map(topic => topic.id).sort()).toEqual(expected);
      for (const id of expected) {
        const topic = catalog.find(id)!;
        expect(topic.href).toBe(`/user-guide#${id}`);
        expect(topic.href).toMatch(/^\/user-guide#[a-z-]+$/);
        expect(topic.steps.length).toBeGreaterThanOrEqual(2);
        const lines = [topic.title, topic.introduction, ...topic.steps, topic.result, topic.help];
        expect(lines.every(line => line.trim())).toBe(true);
        expect(topic.text).toBe(lines.join("\n"));
        expect(catalog.search(topic.title)).toContainEqual(topic);
        expect(en.find(id)?.text).not.toEqual(nb.find(id)?.text);
        expect(en.find(id)?.steps.length).toBe(nb.find(id)?.steps.length);
      }
    }
  });

  it.each(["en", "nb"] as const)("filters each grant before search or direct lookup in %s", language => {
    const allowed = guideCatalog(language, grants);
    for (const grant of Object.keys(grants)) {
      const denied = guideCatalog(language, { ...grants, [grant]: false });
      const hidden = allowed.search("").filter(topic => !denied.find(topic.id));
      expect(hidden.length, grant).toBeGreaterThan(0);
      for (const topic of hidden) {
        expect(denied.search("")).not.toContainEqual(topic);
        expect(denied.search(topic.title)).not.toContainEqual(topic);
      }
    }
    const unavailable = guideCatalog(language, {});
    expect(unavailable.find("recruiting")).toBeUndefined();
    expect(unavailable.find("finance")).toBeUndefined();
    expect(unavailable.find("feedback")).toBeUndefined();
  });

  it("hides disabled features and limits toggle instructions to platform administrators", () => {
    const member = { ...fullAccess.member, featureToggles: resolveFeatureToggles({ inbox: false, feedback: false }) };
    expect(guideAccess({ ...fullAccess, member })).toMatchObject({
      calendar: true, inbox: false, feedback: false, signature: false, featureToggles: true,
    });
    expect(guideAccess({ ...fullAccess, member: { ...member, roles: [] } }).featureToggles).toBe(false);
  });

  it("keeps the dedicated local budget roles separate from workspace permissions", () => {
    expect(guideAccess({ ...fullAccess, budgetRole: "project_lead" })).toMatchObject({ budgetAuthor: true, budgetLead: false });
    expect(guideAccess({ ...fullAccess, budgetRole: "department_lead" })).toMatchObject({ budgetAuthor: false, budgetLead: true });
  });

  it("denies stale financial, recruiting, directory and management controls independently", () => {
    const restricted = guideAccess({
      member: { ...fullAccess.member, sponsorPages: { ...fullAccess.member.sponsorPages, pipeline: false } },
      workspace: {
        ...fullAccess.workspace, canAdmin: false, canManageProjects: false, projects: [],
        departments: [{ ...fullAccess.workspace.departments[0], leadId: null, viewerIds: ["one"] }],
      },
      finance: { ...fullAccess.finance, access: "denied" },
      recruiter: false,
    });
    expect(restricted).toMatchObject({
      projects: true, planning: false, schedule: false, vehicles: false, purchases: false,
      membership: true, position: false, signature: true, budgetAuthor: false, budgetLead: false,
      finance: false, balance: false, income: false, head: false, financeReviews: true,
      directory: false, pipeline: false, agreements: true, recruiting: false,
    });
  });
});
