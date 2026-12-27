// Production may email anyone. Every other known environment may only email the
// addresses in WEBSITE_EMAIL_TEST_RECIPIENTS, and an unknown one emails nobody.
const TEST_ENVIRONMENTS = ["local", "development", "staging"];

export function isTestEmailEnvironment(env: NodeJS.ProcessEnv): boolean {
  return TEST_ENVIRONMENTS.includes(env.HELIX_ENVIRONMENT ?? "");
}

export function isTestRecipient(env: NodeJS.ProcessEnv, address: string): boolean {
  const recipient = address.trim().toLowerCase();
  return Boolean(recipient) && (env.WEBSITE_EMAIL_TEST_RECIPIENTS ?? "").split(",")
    .some(value => value.trim().toLowerCase() === recipient);
}

export function mayEmail(env: NodeJS.ProcessEnv, address: string | undefined): boolean {
  if (env.WEBSITE_EMAIL_ENABLED !== "true" || !env.RESEND_API_KEY || !address) return false;
  return env.HELIX_ENVIRONMENT === "production" || (isTestEmailEnvironment(env) && isTestRecipient(env, address));
}
