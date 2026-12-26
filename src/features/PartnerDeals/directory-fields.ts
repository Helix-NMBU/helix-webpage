// Accept a pasted website, but store and display only the hostname.
export function companyDomain(value: string): string | null {
  const input = value.trim();
  if (!input) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : "https://" + input);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.username || url.password || url.port || host.length > 253 || !host.includes(".")) return null;
    if (host.split(".").some((part) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))) return null;
    return host;
  } catch {
    return null;
  }
}
export function validPhone(phone: string) {
  return !phone || (phone.length <= 48 && /^[+\d][\d(). \-]*\d$/.test(phone));
}
