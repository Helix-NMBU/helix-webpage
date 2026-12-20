import { useId } from "react";
import { Link } from "react-router-dom";
import { Label } from "@libs/components/ui/label";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import type { DealInput, PipelineData } from "./types";

type Contact = Pick<DealInput, "contactId" | "contactName" | "contactEmail">;
export const emptyContact: Contact = { contactId: null, contactName: "", contactEmail: "" };

export function DealContactFields({
  data,
  value,
  onChange,
}: {
  data: PipelineData;
  value: Contact & Pick<DealInput, "organizationId">;
  onChange: (contact: Contact) => void;
}) {
  const id = useId();
  const contacts = data.contacts?.filter((c) => c.organizationId === value.organizationId) ?? [];
  return (
    <div className="grid min-w-0 gap-1.5 sm:col-span-full">
      <Label htmlFor={id}>Contact</Label>
      <SearchableSelect
        id={id}
        label="Saved contact"
        placeholder="Choose a contact"
        searchPlaceholder="Search contacts…"
        value={value.contactId ?? ""}
        options={[
          { value: "", label: "No contact" },
          ...contacts.map((c) => ({ value: c.id, label: [c.name, c.email].filter(Boolean).join(" · ") })),
        ]}
        onChange={(key) => {
          const contact = contacts.find((c) => c.id === key);
          onChange(
            contact
              ? { contactId: contact.id, contactName: contact.name, contactEmail: contact.email }
              : emptyContact,
          );
        }}
      />
      {data.contacts && (
        <Link
          className="w-fit text-xs underline underline-offset-4"
          to={"/contacts?record=new&company=" + encodeURIComponent(value.organizationId)}
          target="_blank"
          rel="noopener"
        >
          New contact
        </Link>
      )}
    </div>
  );
}
