import { companyDomain } from "./directory-fields";

// These existing sponsor wordmarks have white lettering on a transparent background.
const sponsorMarks = new Map([
  ["kongsberg.com", "Kongsberg"],
  ["mhtech.no", "MHTech"],
  ["necia.no", "Necia"],
  ["norbygg.no", "Norbygg"],
  ["norskkranpartner.no", "Kranpartner"],
  ["nunmbu.no", "NU"],
  ["sealengineering.no", "SEAL_Eng"],
  ["skf.com", "SKF"],
  ["vuleng.no", "Vulkan"],
]);

// Serve known icons locally so opening the directory cannot exhaust the lookup service's rate limit.
const siteIcons = new Set([
  "boschrexroth.com",
  "buschvacuum.com",
  "dnb.no",
  "equinor.com",
  "garrettmotion.com",
  "gjensidigestiftelsen.no",
  "nammo.com",
  "nordiccrane.com",
  "obos.no",
  "offshorenorge.no",
  "optituning.no",
  "studentdemokratiet.no",
  "yko.no",
]);

export function companyLogo(website?: string) {
  const host = website && companyDomain(website);
  if (!host || /\.(?:\d+|local|localhost|internal|lan|test|example|invalid|home|arpa|onion)$/.test(host))
    return undefined;
  const key = host.replace(/^www\./, "");
  const mark = sponsorMarks.get(key);
  if (mark) return { src: "/sponsor_logos/" + mark + "_logo.png", dark: true };
  if (siteIcons.has(key)) return { src: "/company-logos/" + key + ".webp", dark: false };
  return { src: "https://icon.horse/icon/" + host + "/128?fallback=404", dark: false };
}
