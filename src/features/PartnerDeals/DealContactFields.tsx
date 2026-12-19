import { useId } from "react";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@libs/components/ui/select";
import type { DealInput, PipelineData } from "./types";

type Contact = Pick<DealInput, "contactName" | "contactEmail">;
type CompanyContact = Contact & Pick<DealInput, "organizationId">;

export function changeCompany<T extends CompanyContact>(draft: T, organizationId: string) {
  if (!draft.organizationId || draft.organizationId === organizationId) return { ...draft, organizationId };
  return { ...draft, organizationId, contactName: "", contactEmail: "" };
}

// Older deployments only have deal snapshots.
function companyContacts(data: PipelineData, organizationId: string) {
  if (data.contacts) return data.contacts.filter((c) => c.organizationId === organizationId);
  const contacts = new Map<string, { name: string; email: string }>();
  for (const deal of data.deals) {
    if (deal.organizationId !== organizationId) continue;
    const email = deal.contactEmail?.trim().toLowerCase();
    if (email && !contacts.get(email)?.name)
      contacts.set(email, { email, name: deal.contactName?.trim() ?? "" });
  }
  return [...contacts.values()];
}

export function DealContactFields({
  data,
  value,
  onChange,
}: {
  data: PipelineData;
  value: CompanyContact;
  onChange: (contact: Contact) => void;
}) {
  const id = useId();
  const contacts = companyContacts(data, value.organizationId);
  const selected = contacts.find(
    (c) => c.email === value.contactEmail?.trim().toLowerCase() && c.name === value.contactName,
  );
  function choose(key: string) {
    const contact = contacts.find((c) => "email:" + c.email === key);
    onChange({
      contactName: contact?.name ?? "",
      contactEmail: contact?.email ?? "",
    });
  }
  return (
    <>
      {contacts.length > 0 && (
        <div className="grid min-w-0 gap-1.5 sm:col-span-full">
          <Label htmlFor={id}>{"Saved contact"}</Label>
          <Select value={selected ? "email:" + selected.email : "new"} onValueChange={choose}>
            <SelectTrigger id={id} aria-label={"Saved contact"} className="w-full min-w-0 [&>span]:truncate">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="new">{"New contact"}</SelectItem>
              {contacts.map((c) => (
                <SelectItem key={c.email} value={"email:" + c.email}>
                  {[c.name, c.email].filter(Boolean).join(" · ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={id + "-name"}>{"Contact name"}</Label>
        <Input
          id={id + "-name"}
          maxLength={160}
          value={value.contactName}
          onChange={(e) =>
            onChange({
              contactName: e.target.value,
              contactEmail: value.contactEmail,
            })
          }
        />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor={id + "-email"}>{"Contact email"}</Label>
        <Input
          id={id + "-email"}
          type="email"
          maxLength={254}
          value={value.contactEmail}
          onChange={(e) =>
            onChange({
              contactName: value.contactName,
              contactEmail: e.target.value,
            })
          }
        />
      </div>
    </>
  );
}
