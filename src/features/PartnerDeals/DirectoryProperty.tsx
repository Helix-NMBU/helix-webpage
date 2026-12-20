import type { ReactNode } from "react";
import { TextProperty } from "../MemberPlatform/TextProperty";
import { companyDomain, validPhone } from "./directory-fields";
import { columns, displayName, type Entry, type Column } from "./directory-model";
import { PipelineError } from "./repository";
import type { DirectoryRepository } from "./types";

export type DirectoryActions = {
  repo: DirectoryRepository;
  refresh: () => Promise<unknown>;
  onDenied: () => void;
};

export function DirectoryProperty({
  row,
  column,
  actions,
  children,
  inline,
}: {
  row: Entry;
  column: Column | "name";
  actions: DirectoryActions;
  children: ReactNode;
  inline?: boolean;
}) {
  const { company, contact } = row;
  const record = contact ?? company;
  const value =
    column === "name"
      ? record.name
      : column === "domain" || column === "description"
        ? company[column]
        : column === "jobTitle" || column === "email" || column === "phone"
          ? contact?.[column]
          : undefined;
  const lengths = {
    name: contact ? 160 : 200,
    domain: 512,
    description: 2000,
    jobTitle: 120,
    email: 254,
    phone: 48,
  };
  if (!(column in lengths)) return children;
  const separate = column === "name" || (!!value && ["email", "phone", "domain"].includes(column));
  const field = column === "name" ? (contact ? "Contact name" : "Company name") : columns[column];
  return (
    <div className="flex min-w-0 items-center gap-1">
      <TextProperty
        inline={inline}
        linkedValue={separate ? children : undefined}
        field={field}
        name={displayName(row)}
        value={value ?? ""}
        maxLength={lengths[column as keyof typeof lengths]}
        required={column === "name" || column === "email"}
        type={
          column === "description"
            ? "multiline"
            : column === "phone"
              ? "tel"
              : column === "email"
                ? "email"
                : "text"
        }
        onSave={async (next) => {
          const base = {
            id: record.id,
            expectedRevision: record.revision,
            name: column === "name" ? next : record.name,
          };
          try {
            if (contact) {
              const phone = column === "phone" ? next : (contact.phone ?? "");
              if (!validPhone(phone)) throw new Error("Enter a phone number with its country code.");
              await actions.repo.saveContact({
                ...base,
                phone,
                organizationId: contact.organizationId,
                email: column === "email" ? next : contact.email,
                jobTitle: column === "jobTitle" ? next : (contact.jobTitle ?? ""),
              });
            } else {
              const domain = companyDomain(column === "domain" ? next : (company.domain ?? ""));
              if (domain === null) throw new Error("Enter a domain or website address.");
              await actions.repo.saveCompany({
                ...base,
                domain,
                description: column === "description" ? next : (company.description ?? ""),
              });
            }
            await actions.refresh();
            return true;
          } catch (error) {
            if (error instanceof PipelineError && [401, 403].includes(error.status)) actions.onDenied();
            if (error instanceof PipelineError && error.status === 409) await actions.refresh();
            throw error;
          }
        }}
      >
        {!separate && children}
      </TextProperty>
    </div>
  );
}
