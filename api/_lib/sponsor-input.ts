import { SponsorError } from "./sponsor-access.js";

// Checks for the fields of a request body.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function id(value: unknown): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new SponsorError(400, "Choose a valid record.");
  return value;
}
export function name(value: unknown, allowEmpty = false): string {
  if (typeof value !== "string" || value.trim().length > 160 || (!allowEmpty && !value.trim()) || /[\u0000-\u001f\u007f]/.test(value)) throw new SponsorError(400, "Enter a name of up to 160 characters.");
  return value.trim();
}
export function active(value: unknown): boolean {
  if (typeof value !== "boolean") throw new SponsorError(400, "Choose whether the record is active.");
  return value;
}
export function input(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new SponsorError(400, "Send an administration change.");
  return value as Record<string, unknown>;
}
export function fields(body: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(body).some((key) => !allowed.includes(key))) throw new SponsorError(400, "The change contains unsupported fields.");
}
