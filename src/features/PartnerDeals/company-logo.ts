import { companyDomain } from "./directory-fields";

export function companyLogo(website?: string) {
  const host = website && companyDomain(website);
  if (!host || /\.(?:\d+|local|localhost|internal|lan|test|example|invalid|home|arpa|onion)$/.test(host))
    return undefined;
  return `https://icon.horse/icon/${host}/128?fallback=404`;
}
