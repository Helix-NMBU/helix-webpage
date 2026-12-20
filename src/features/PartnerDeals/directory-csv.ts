import { parseCsvRecords } from "../Finance/budget-import";
import { csvLine } from "../Finance/export-text";
import { formatOre } from "../Finance/money";
import { amountField, values } from "./directory-filters";
import { companyDomain, validPhone } from "./directory-fields";
import { columns, displayName, type Column, type Kind, type Row } from "./directory-model";
import type { CompanyInput, ContactInput, PipelineData, Season } from "./types";

export function exportView(rows: Row[], visible: Column[], seasons: Season[]) {
  const codes = new Map(seasons.map((s) => [s.id, s.code]));
  return [
    csvLine(["Name", ...visible.map((col) => columns[col])]),
    ...rows.map((row) =>
      csvLine([
        displayName(row),
        ...visible.map((col) =>
          values(row, col)
            .map((v) =>
              col === "seasons" ? (codes.get(v) ?? v) : amountField(col) ? formatOre(BigInt(v)) : v,
            )
            .join(", "),
        ),
      ]),
    ),
  ].join("\r\n");
}

export const templates = {
  company: ["Name", "Domain", "Description"],
  contact: ["Name", "Company", "Email", "Phone", "Job title"],
};
export function importRecords(
  source: string,
  kind: Kind,
  data: PipelineData,
): (ContactInput | CompanyInput)[] {
  const { records, errors } = parseCsvRecords(source);
  if (errors.length) throw new Error(errors[0].message);
  const [first, ...rows] = records;
  if (!rows.length) throw new Error("Add at least one data row.");
  const header = first.cells.map((v) => v.trim().toLowerCase());
  for (const name of templates[kind].slice(0, kind === "company" ? 1 : 3)) {
    if (!header.includes(name.toLowerCase())) throw new Error("Missing column · " + name);
  }
  if (new Set(header).size !== header.length) throw new Error("Use each column name only once.");
  const names = new Set(data.organizations.map((c) => c.name.trim().toLowerCase()));
  const contacts = new Set(data.contacts?.map((c) => c.organizationId + "\0" + c.email.toLowerCase()));
  return rows.map(({ cells, line }) => {
    const get = (key: string) => cells[header.indexOf(key)]?.trim() ?? "";
    if (cells.length !== header.length) throw new Error(`Check the column count on line ${line}.`);
    const name = get("name");
    if (!name || name.length > (kind === "company" ? 200 : 160))
      throw new Error(`Check the name on line ${line}.`);
    if (kind === "company") {
      const domain = companyDomain(get("domain") || get("website")),
        description = get("description");
      if (domain === null || description.length > 2000)
        throw new Error(`Check the website and description on line ${line}.`);
      if (names.has(name.toLowerCase()))
        throw new Error(`A company named ${name} already exists. Remove line ${line}.`);
      names.add(name.toLowerCase());
      return { name, domain, description };
    }
    const matches = data.organizations.filter(
      (c) => c.name.trim().toLowerCase() === get("company").toLowerCase(),
    );
    if (matches.length !== 1) throw new Error(`Use the exact name of one existing company on line ${line}.`);
    const organizationId = matches[0].id,
      email = get("email").toLowerCase(),
      phone = get("phone").replace(/^'\+/, "+"),
      jobTitle = get("job title");
    if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254 || !validPhone(phone) || jobTitle.length > 120)
      throw new Error(`Check the email, phone and job title on line ${line}.`);
    const key = organizationId + "\0" + email;
    if (contacts.has(key))
      throw new Error(`This company already has a contact with the email on line ${line}.`);
    contacts.add(key);
    return { name, organizationId, email, phone, jobTitle };
  });
}
