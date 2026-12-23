import { companyDomain } from "./directory-fields";

export type CompanyLogo = { primary: string; fallback: string };

export function companyLogo(website?: string): CompanyLogo | undefined {
  const host = website && companyDomain(website);
  if (!host || /\.(?:\d+|local|localhost|internal|lan|test|example|invalid|home|arpa|onion)$/.test(host))
    return undefined;
  return {
    primary: `https://icon.horse/icon/${host}/128?fallback=404`,
    fallback: `https://www.google.com/s2/favicons?domain=${host}&sz=128`,
  };
}
