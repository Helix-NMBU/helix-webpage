/** Only plain HTTPS addresses are shown as photos. Anything else falls back to initials. */
export function avatarImageSource(value?: string | null): string | undefined {
  if (!value || value.length > 2048) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}
