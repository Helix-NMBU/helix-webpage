// In production the public website and member platform deploy in separate Vercel
// projects, so its public domains use the member backend. Every other host,
// including staging, serves all applications and keeps to its own backend.
export function publicWebsiteApiUrl(location = globalThis.location): string {
  return location?.protocol === "https:" && ["helixnmbu.no", "www.helixnmbu.no"].includes(location.hostname)
    ? "https://internal.helixnmbu.no/api/website"
    : "/api/website";
}
