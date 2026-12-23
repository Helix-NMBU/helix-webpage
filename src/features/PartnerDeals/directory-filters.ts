import {
  columns,
  companyColumns,
  contactColumns,
  displayName,
  openDeal,
  type Column,
  type Kind,
  type Row,
} from "./directory-model";
import type { Season } from "./types";

export type Field = Column | "name" | "openDeals";
export type Condition = { field: Field; operator: string; value: string };
export type Rule = Condition | { group: Rule[]; any: boolean };
export const labels = { ...columns, name: "Name", openDeals: "Open deals" };
export const fieldsFor = (kind: Kind): Field[] => [
  "name",
  ...(kind === "company" ? companyColumns : contactColumns),
  "openDeals",
];
const empty = ["is empty", "is not empty"];
export const needsValue = (op: string) => !empty.includes(op);
export const amountField = (field: Field) => field === "cash" || field === "inKind" || field === "total";
export function operators(field: Field) {
  if (amountField(field)) return ["is", "is greater than", "is less than", ...empty];
  if (field === "upcoming") return ["is", "is before", "is after", ...empty];
  if (field === "status" || field === "seasons" || field === "levels") return ["is", "is not", ...empty];
  if (field === "openDeals") return empty;
  return ["contains", "does not contain", "is", "is not", ...empty];
}

const legacy: Record<string, Field> = {
  linked: "deals",
  unlinked: "deals",
  open: "openDeals",
  follow: "upcoming",
  "no-phone": "phone",
  "no-title": "jobTitle",
  "no-team": "team",
};
export function parseConditions(raw: string | null, kind: Kind): Rule[] {
  if (!raw) return [];
  const fields = fieldsFor(kind);
  if (Object.prototype.hasOwnProperty.call(legacy, raw) && fields.includes(legacy[raw]))
    return [
      {
        field: legacy[raw],
        operator: ["linked", "open", "follow"].includes(raw) ? "is not empty" : "is empty",
        value: "",
      },
    ];
  try {
    const rules: unknown = JSON.parse(raw);
    function read(input: unknown, depth: number): Rule[] {
      if (!Array.isArray(input) || depth > 4) return [];
      const result: Rule[] = [];
      for (const rule of input) {
        if (!rule) continue;
        if (Array.isArray(rule.group)) {
          const group = read(rule.group, depth + 1);
          if (group.length) result.push({ group, any: rule.any === true });
        } else if (
          fields.includes(rule.field) &&
          operators(rule.field).includes(rule.operator) &&
          typeof rule.value === "string"
        ) {
          result.push({ field: rule.field, operator: rule.operator, value: rule.value });
        }
      }
      return result;
    }
    return read(rules, 0);
  } catch {
    /* Ignore malformed links. */
  }
  return [];
}

export function values(row: Row, field: Field): string[] {
  switch (field) {
    case "name":
      return [displayName(row)];
    case "company":
      return [row.company.name];
    case "domain":
    case "description":
      return [row.company[field] ?? ""];
    case "phone":
    case "email":
    case "jobTitle":
      return [row.contact?.[field] ?? ""];
    case "status":
      return [row.status];
    case "seasons":
      return [...row.sponsor.seasons];
    case "levels":
      return [...row.sponsor.levels];
    case "team":
      return row.people.map((person) => person.name || person.email);
    case "deals":
      return row.deals.map((deal) => deal.title);
    case "openDeals":
      return row.deals.filter(openDeal).map((deal) => deal.title);
    case "upcoming":
      return [row.upcoming ?? ""];
    case "cash":
    case "inKind":
    case "total":
      return row.sponsor.count ? [String(row.sponsor[field])] : [];
  }
}
export function matchCondition(row: Row, { field, operator, value }: Condition) {
  if (field === "company" && value.startsWith("id:") && (operator === "is" || operator === "is not")) {
    const same = row.company.id === value.slice(3);
    return operator === "is" ? same : !same;
  }
  const data = values(row, field)
    .filter(Boolean)
    .map((v) => v.toLowerCase());
  const term = value.trim().toLowerCase();
  if (operator === "is empty") return !data.length;
  if (operator === "is not empty") return !!data.length;
  if (amountField(field)) {
    if (!data.length || !/^\d+(?:[.,]\d{1,2})?$/.test(term)) return false;
    const [whole, fraction = ""] = term.split(/[.,]/);
    const ore = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
    const total = BigInt(data[0]);
    return operator === "is" ? total === ore : operator === "is greater than" ? total > ore : total < ore;
  }
  switch (operator) {
    case "is":
      return data.includes(term);
    case "is not":
      return !data.includes(term);
    case "contains":
      return data.some((s) => s.includes(term));
    case "does not contain":
      return !data.some((s) => s.includes(term));
    case "is before":
      return data.some((s) => s < term);
    case "is after":
      return data.some((s) => s > term);
    default:
      return false;
  }
}
export function filterOptions(field: Field, seasons: Season[], levels: string[]) {
  if (field === "status")
    return ["Sponsor", "In pipeline", "No open deals", "No deals"].map((value) => ({ value, label: value }));
  if (field === "seasons") return seasons.map((s) => ({ value: s.id, label: s.code }));
  if (field === "levels") return levels.map((value) => ({ value, label: value }));
}

// Ignore unfinished conditions, including inside an OR group.
export function activeRules(rules: Rule[]): Rule[] {
  const active: Rule[] = [];
  for (const rule of rules) {
    if ("group" in rule) {
      const group = activeRules(rule.group);
      if (group.length) active.push({ ...rule, group });
    } else if (!needsValue(rule.operator) || rule.value.trim()) active.push(rule);
  }
  return active;
}
export function matchesRules(row: Row, rules: Rule[], any: boolean): boolean {
  const test = (r: Rule): boolean =>
    "group" in r ? matchesRules(row, r.group, r.any) : matchCondition(row, r);
  return !rules.length || (any ? rules.some(test) : rules.every(test));
}

export type Sort = { field: Field; descending: boolean };
export function readSort(raw: string | null, kind: Kind): Sort[] {
  const allowed = fieldsFor(kind);
  const result: Sort[] = [];
  // Preserve existing bookmarked views.
  const legacy: Record<string, string> = {
    reverse: "-name",
    value: "-total",
    next: "upcoming",
    deals: "-deals",
  };
  const input = raw && Object.prototype.hasOwnProperty.call(legacy, raw) ? legacy[raw] : raw;
  for (const key of input?.split(",") ?? []) {
    const field = key.replace(/^[+-]/, "") as Field;
    if (allowed.includes(field) && !result.some((s) => s.field === field))
      result.push({ field, descending: key.startsWith("-") });
  }
  return result;
}
export function writeSort(sorts: Sort[]) {
  return sorts.map((s) => (s.descending ? "-" : "+") + s.field).join(",") || "none";
}
function sortValue(row: Row, field: Field) {
  const parts = values(row, field);
  if (field === "deals" || field === "openDeals" || field === "team") return parts.length;
  if (amountField(field)) return parts.length ? BigInt(parts[0]) : null;
  return parts.join(", ") || null;
}
const byText = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
export function compareRows(a: Row, b: Row, sorts: Sort[]) {
  for (const { field, descending } of sorts) {
    const left = sortValue(a, field),
      right = sortValue(b, field);
    if (left === right) continue;
    if (left === null || right === null) return left === null ? 1 : -1;
    const order =
      typeof left === "string" || typeof right === "string"
        ? byText.compare(String(left), String(right))
        : left < right
          ? -1
          : 1;
    if (order) return descending ? -order : order;
  }
  return byText.compare(displayName(a), displayName(b));
}
