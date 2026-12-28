import { describe, expect, it } from "vitest";
import { mayEmail } from "../../../api/_lib/email-environment.js";

const configured = { WEBSITE_EMAIL_ENABLED: "true", RESEND_API_KEY: "test-only", WEBSITE_EMAIL_TEST_RECIPIENTS: " Tester@example.test , second@example.test" };
const env = (values: Record<string, string>) => ({ ...configured, ...values }) as NodeJS.ProcessEnv;

describe("email recipients per environment", () => {
  it.each(["local", "development", "staging"])("limits %s to listed test recipients", (HELIX_ENVIRONMENT) => {
    expect(mayEmail(env({ HELIX_ENVIRONMENT }), "tester@example.test")).toBe(true);
    expect(mayEmail(env({ HELIX_ENVIRONMENT }), "applicant@example.test")).toBe(false);
    expect(mayEmail(env({ HELIX_ENVIRONMENT, WEBSITE_EMAIL_TEST_RECIPIENTS: "" }), "tester@example.test")).toBe(false);
  });

  it("emails nobody from an unknown environment, even a listed recipient", () => {
    for (const HELIX_ENVIRONMENT of ["", "preview", "Production", "staging "]) {
      expect(mayEmail(env({ HELIX_ENVIRONMENT }), "tester@example.test")).toBe(false);
    }
  });

  it("emails anyone from production only when email is switched on", () => {
    const production = env({ HELIX_ENVIRONMENT: "production" });
    expect(mayEmail(production, "applicant@example.test")).toBe(true);
    expect(mayEmail(production, undefined)).toBe(false);
    expect(mayEmail({ ...production, WEBSITE_EMAIL_ENABLED: "false" }, "applicant@example.test")).toBe(false);
    expect(mayEmail({ ...production, RESEND_API_KEY: "" }, "applicant@example.test")).toBe(false);
  });
});
