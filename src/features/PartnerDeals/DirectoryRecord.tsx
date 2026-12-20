import { DirectoryProperty, type DirectoryActions } from "./DirectoryProperty";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { IconChevronUp, IconChevronDown, IconX, IconPencil } from "@tabler/icons-react";
import { RecordIcon } from "./RecordIcon";
import { Button } from "@libs/components/ui/button";
import { Badge } from "@libs/components/ui/badge";
import { Input } from "@libs/components/ui/input";
import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts";
import { Switch } from "@libs/components/ui/switch";
import { Textarea } from "@libs/components/ui/textarea";
import { Label } from "@libs/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@libs/components/ui/dialog";
import { SearchableSelect } from "@libs/components/ui/searchable-select";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { PipelineError } from "./repository";
import { stageLabels, type DirectoryRepository, type Organization, type Season } from "./types";
import { companyDomain, validPhone } from "./directory-fields";
import {
  dealSeasons,
  dealUrl,
  displayName,
  money,
  recordId,
  recordUrl,
  summarize,
  type Entry,
  type Kind,
  type Row,
} from "./directory-model";

export function Domain({ value }: { value?: string }) {
  const domain = value && companyDomain(value);
  return domain ? (
    <a
      className="truncate text-primary hover:underline"
      href={"https://" + domain}
      target="_blank"
      rel="noreferrer"
    >
      {domain}
    </a>
  ) : null;
}
export function CompanyPicker({
  companies,
  value,
  onChange,
  filter = false,
}: {
  companies: Organization[];
  value: string;
  onChange: (value: string) => void;
  filter?: boolean;
}) {
  const options = companies.map((c) => ({ value: c.id, label: c.name, keywords: [c.domain ?? ""] }));
  if (filter) options.unshift({ value: "all", label: "All companies", keywords: [] });
  return (
    <SearchableSelect
      label={filter ? "Filter by company" : "Company"}
      id={filter ? "filter-company" : "record-company"}
      options={options}
      value={value}
      onChange={onChange}
      placeholder="Set company"
      searchPlaceholder="Search companies"
      className={
        filter
          ? "h-7 min-h-7 w-auto max-w-52 gap-2 px-2 text-xs [&>span]:truncate"
          : fieldStyle + " min-h-8 [&>span]:truncate"
      }
    />
  );
}
export function Relation({ kind, id, name, domain }: { kind: Kind; id: string; name: string; domain?: string }) {
  return (
    <Link
      to={recordUrl(kind, id)}
      className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md border bg-card px-1.5 py-0.5 text-xs hover:bg-muted"
    >
      <RecordIcon name={name} id={id} domain={domain} person={kind === "contact"} />
      <span className="truncate">{name}</span>
    </Link>
  );
}
export function Seasons({ ids, seasons }: { ids: Set<string>; seasons: Season[] }) {
  const colors = [
    "bg-teal-500/10 text-teal-800 dark:text-teal-300",
    "bg-violet-500/10 text-violet-800 dark:text-violet-300",
    "bg-sky-500/10 text-sky-800 dark:text-sky-300",
    "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  ];
  return (
    <span className="inline-flex flex-wrap gap-1">
      {seasons.map(
        (s, i) =>
          ids.has(s.id) && (
            <span key={s.id} className={"rounded px-1.5 text-xs leading-5 " + colors[i % colors.length]}>
              {s.code}
            </span>
          ),
      )}
    </span>
  );
}
export function Status({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden
        className={
          "size-2 rounded-full " +
          (value === "Sponsor"
            ? "bg-emerald-500"
            : value === "In pipeline"
              ? "bg-blue-500"
              : "bg-muted-foreground/40")
        }
      />
      {value}
    </span>
  );
}
export function dateLabel(value: string) {
  return new Date(value + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-2 py-2 text-[13px]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
type ProfileProps = {
  actions: DirectoryActions;
  entry: Entry;
  rows: Row[];
  view: string;
  seasons: Season[];
  onShow: (id?: string) => void;
  onEdit: () => void;
  deleteAction: ReactNode;
};
export function DirectoryRecord({ actions, entry, rows, view, seasons, onShow, onEdit, deleteAction }: ProfileProps) {
  const { contact, company, people, deals } = entry;
  const { status, sponsor, upcoming } = summarize(entry);
  const index = rows.findIndex((row) => recordId(row) === recordId(entry));
  const companyQuery = "company=" + encodeURIComponent(company.id);
  const newDeal =
    "/sponsor-pipeline?" + companyQuery + (contact ? "&contact=" + encodeURIComponent(contact.id) : "");
  const newContact = "/contacts?record=new&" + companyQuery;
  return (
    <section className="flex min-h-0 flex-1 flex-col bg-card" aria-label={displayName(entry)}>
      <div className="flex h-11 shrink-0 items-center gap-1 border-b px-3">
        <Button
          variant="ghost"
          size="icon-sm"
          autoFocus
          aria-label="Close record"
          title="Back to list"
          onClick={() => onShow()}
        >
          <IconX />
        </Button>
        {index >= 0 && rows.length > 1 && (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous record"
              disabled={index === 0}
              onClick={() => onShow(recordId(rows[index - 1]))}
            >
              <IconChevronUp />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next record"
              disabled={index === rows.length - 1}
              onClick={() => onShow(recordId(rows[index + 1]))}
            >
              <IconChevronDown />
            </Button>
            <span className="ml-1 truncate text-xs text-muted-foreground">
              {index + 1} of {rows.length} in {view}
            </span>
          </>
        )}
        <Button asChild size="sm" className="ml-auto">
          <Link to={newDeal}>New deal</Link>
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(320px,34%)_minmax(0,1fr)] lg:overflow-hidden">
        <aside className="min-w-0 border-b p-5 lg:overflow-y-auto lg:border-r lg:border-b-0">
          <div className="flex items-center gap-3">
            <RecordIcon
              size="record"
              name={displayName(entry)}
              id={recordId(entry)}
              domain={company.domain}
              person={!!contact}
            />
            <h1 className="min-w-0 flex-1 text-lg font-semibold break-words">{displayName(entry)}</h1>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Edit record"
              title="Edit record"
              onClick={onEdit}
            >
              <IconPencil />
            </Button>
            {deleteAction}
          </div>
          {contact && (
            <div className="mt-4 flex gap-2">
              <Button asChild size="sm" variant="outline">
                <a href={"mailto:" + encodeURIComponent(contact.email).replace("%40", "@")}>Compose email</a>
              </Button>
              {contact.phone && (
                <Button asChild size="sm" variant="outline">
                  <a href={"tel:" + contact.phone.replace(/[^+0-9]/g, "")}>Call</a>
                </Button>
              )}
            </div>
          )}
          <h2 className="mt-5 border-t pt-4 pb-2 text-xs font-medium text-muted-foreground">
            Record details
          </h2>
          <dl>
            {contact ? (
              <>
                <Property label="Company">
                  <Relation kind="company" id={company.id} name={company.name} domain={company.domain} />
                </Property>
                <Property label="Job title"><DirectoryProperty row={entry} column="jobTitle" actions={actions}>{contact.jobTitle || "—"}</DirectoryProperty></Property>
                <Property label="Email"><DirectoryProperty row={entry} column="email" actions={actions}>{contact.email}</DirectoryProperty></Property>
                <Property label="Phone"><DirectoryProperty row={entry} column="phone" actions={actions}>{contact.phone || "—"}</DirectoryProperty></Property>
              </>
            ) : (
              <>
                <Property label="Status">
                  <Status value={status} />
                </Property>
                <Property label="Domain"><DirectoryProperty row={entry} column="domain" actions={actions}>{company.domain ? <Domain value={company.domain} /> : "—"}</DirectoryProperty></Property>
                <Property label="Description">
                  <DirectoryProperty row={entry} column="description" actions={actions}>
                    <span className="whitespace-pre-wrap">{company.description || "—"}</span>
                  </DirectoryProperty>
                </Property>
                {!!sponsor.seasons.size && (
                  <Property label="Seasons">
                    <Seasons ids={sponsor.seasons} seasons={seasons} />
                  </Property>
                )}
                {!!sponsor.levels.size && (
                  <Property label="Sponsor tiers">{[...sponsor.levels].join(", ")}</Property>
                )}
              </>
            )}
            {upcoming && <Property label="Next follow-up">{dateLabel(upcoming)}</Property>}
          </dl>
        </aside>
        <div className="min-w-0 lg:overflow-y-auto">
          <div className="mx-auto max-w-5xl space-y-6 p-5">
            {!contact && sponsor.count > 0 && (
              <section>
                <h2 className="mb-3 text-sm font-medium">Lifetime sponsorship</h2>
                <dl className="grid grid-cols-3 divide-x rounded-xl border">
                  {[
                    ["Cash", money(sponsor.cash)],
                    ["In-kind value", money(sponsor.inKind)],
                    ["Total value", money(sponsor.total)],
                  ].map(([title, value]) => (
                    <div key={title} className="p-3">
                      <dt className="text-xs text-muted-foreground">{title}</dt>
                      <dd className="mt-1 text-sm font-medium tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
                {sponsor.unvalued && (
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Totals exclude contributions without a recorded value.
                  </p>
                )}
              </section>
            )}
            {!contact && (
              <section>
                <header className="mb-2 flex items-center justify-between">
                  <h2 className="text-sm font-medium">Contacts ({people.length})</h2>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={newContact}>New contact</Link>
                  </Button>
                </header>
                {people.length ? (
                  <ul className="divide-y rounded-xl border">
                    {people.map((p) => (
                      <li key={p.id}>
                        <Link
                          className="flex items-center gap-2 px-3 py-3 text-[13px] hover:bg-muted/50"
                          to={recordUrl("contact", p.id)}
                        >
                          <RecordIcon name={p.name || p.email} person id={p.id} />
                          <span className="min-w-0 flex-1 truncate font-medium">{p.name || p.email}</span>
                          <span className="max-w-[30%] truncate text-muted-foreground">{p.jobTitle}</span>
                          {p.name && (
                            <span className="max-w-[43%] truncate text-muted-foreground">{p.email}</span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No contacts yet.</p>
                )}
              </section>
            )}
            <section>
              <h2 className="mb-3 text-sm font-medium">Linked deals ({deals.length})</h2>
              {deals.length ? (
                <ul className="divide-y rounded-xl border">
                  {deals.map((d) => (
                    <li key={d.id}>
                      <Link className="flex items-center gap-2 px-3 py-3 hover:bg-muted/50" to={dealUrl(d)}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium">{d.title}</span>
                          {!contact && (d.organizationId !== company.id || d.contactName) && (
                            <span className="block truncate text-xs text-muted-foreground">
                              {d.organizationId !== company.id
                                ? "Funding for " + d.organizationName
                                : d.contactName}
                            </span>
                          )}
                        </span>
                        <Seasons ids={dealSeasons(d)} seasons={seasons} />
                        <Badge variant="secondary">
                          {d.cancelledAt ? "Cancelled" : stageLabels[d.stage]}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No deals linked yet.</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}

const fieldStyle =
  "h-8 rounded-[9px] border-border/75 bg-transparent px-2 text-sm shadow-none placeholder:text-muted-foreground hover:border-input focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/10";

function RecordField({
  id,
  label,
  optional,
  action,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex h-4 items-center justify-between px-1">
        <Label className="gap-1 text-xs font-normal text-muted-foreground" htmlFor={id}>
          {label}
          {optional && <span> (optional)</span>}
        </Label>
        {action}
      </div>
      {children}
    </div>
  );
}

type EditorProps = {
  kind: Kind;
  entry?: Entry;
  companies: Organization[];
  companyId: string;
  repo: DirectoryRepository;
  onClose: () => void;
  onSaved: (id: string, keepOpen: boolean) => Promise<void>;
  nested?: boolean;
  onDenied: () => void;
};
export function DirectoryEditor({
  kind,
  entry,
  companies,
  companyId,
  repo,
  onClose,
  onSaved,
  onDenied,
  nested = false,
}: EditorProps) {
  const notify = useNotify();
  const [opener] = useState(() => document.activeElement);
  const [original] = useState(entry?.contact ?? entry?.company);
  const [company, setCompany] = useState(entry?.company.id ?? companyId);
  const [name, setName] = useState(original?.name ?? "");
  const [domain, setDomain] = useState(entry?.company.domain ?? "");
  const [description, setDescription] = useState(entry?.company.description ?? "");
  const [email, setEmail] = useState(entry?.contact?.email ?? "");
  const [phone, setPhone] = useState(entry?.contact?.phone ?? "");
  const [jobTitle, setJobTitle] = useState(entry?.contact?.jobTitle ?? "");
  const [busy, setBusy] = useState(false);
  const [createMore, setCreateMore] = useState(false);
  const [addingCompany, setAddingCompany] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const contact = kind === "contact";
  const disabled = busy || !name.trim() || (contact && (!company || !email.trim()));
  const action = entry ? "Save changes" : "Create record";
  const hint = useShortcutHint("mod+enter");
  useShortcut(disabled || addingCompany ? null : "mod+enter", () => form.current?.requestSubmit(), {
    description: action,
    when: () => !!form.current?.contains(document.activeElement),
  });
  const nameId = nested ? "new-company-name" : "record-name";
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled || addingCompany) return;
    const host = companyDomain(domain);
    if (!contact && host === null)
      return notify("Check the website", "Enter a domain or website address.", {
        variant: "error",
        href: null,
      });
    if (contact && !validPhone(phone.trim()))
      return notify("Check the phone number", "Enter a phone number with its country code.", {
        variant: "error",
        href: null,
      });
    setBusy(true);
    try {
      const base = { name: name.trim(), id: original?.id, expectedRevision: original?.revision };
      const id = contact
        ? await repo.saveContact({
            ...base,
            organizationId: company,
            email: email.trim(),
            phone: phone.trim(),
            jobTitle: jobTitle.trim(),
          })
        : await repo.saveCompany({ ...base, domain: host ?? "", description: description.trim() });
      await onSaved(id, createMore);
      if (createMore) {
        setName("");
        setEmail("");
        setPhone("");
        setJobTitle("");
        setDomain("");
        setDescription("");
        setCompany(companyId);
        requestAnimationFrame(() => nameInput.current?.focus());
      }
    } catch (error) {
      if (error instanceof PipelineError && [401, 403].includes(error.status)) onDenied();
      notify("Could not save " + kind, error instanceof Error ? error.message : "Try again.", {
        variant: "error",
        href: null,
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        className="flex max-h-[min(90dvh,33rem)] flex-col gap-0 overflow-hidden rounded-[13px] border bg-card p-0 sm:max-w-[min(50rem,calc(100vw-2rem))] [&>[data-slot=dialog-close]]:top-2 [&>[data-slot=dialog-close]]:right-2 [&>[data-slot=dialog-close]]:size-7 [&>[data-slot=dialog-close]]:text-muted-foreground"
        style={{
          boxShadow:
            "0 0 0 3px var(--card), 0 0 0 4px var(--border), 0 14px 54px -8px rgb(16 24 40 / 22%), 0 3px 14px rgb(16 24 40 / 7%)",
        }}
        overlayClassName={
          nested ? "bg-black/10" : "bg-transparent supports-backdrop-filter:backdrop-blur-none"
        }
        showCloseButton={!busy}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          nameInput.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (opener instanceof HTMLButtonElement && opener.isConnected) {
            event.preventDefault();
            opener.focus();
          }
        }}
      >
        <DialogHeader className="shrink-0 border-b px-3 pr-12">
          <DialogTitle className="flex h-11 items-center text-sm font-medium">
            {entry ? "Edit" : "Create"} {contact ? "Contact" : "Company"}
          </DialogTitle>
          <DialogDescription className={contact && entry ? "pb-3 text-xs" : "sr-only"}>
            {contact && entry
              ? "Open deals use these details. Signed agreements keep the original contact information."
              : "Enter the " + kind + " details."}
          </DialogDescription>
        </DialogHeader>
        <form ref={form} onSubmit={submit} className="flex min-h-0 flex-col">
          <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain p-4" inert={busy}>
            <RecordField id={nameId} label={contact ? "Contact name" : "Company name"}>
              <Input
                ref={nameInput}
                id={nameId}
                className={fieldStyle}
                placeholder="Set name"
                required
                maxLength={contact ? 160 : 200}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </RecordField>
            {contact ? (
              <>
                <RecordField id="record-email" label="Email">
                  <Input
                    id="record-email"
                    className={fieldStyle}
                    placeholder="Set email address"
                    required
                    type="email"
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </RecordField>
                <RecordField
                  id="record-company"
                  label="Company"
                  action={
                    !entry && (
                      <Button
                        type="button"
                        size="xs"
                        variant="link"
                        className="px-0 font-normal"
                        disabled={busy}
                        onClick={() => setAddingCompany(true)}
                      >
                        New company
                      </Button>
                    )
                  }
                >
                  {entry ? (
                    <Input id="record-company" className={fieldStyle} value={entry.company.name} readOnly />
                  ) : (
                    <CompanyPicker companies={companies} value={company} onChange={setCompany} />
                  )}
                </RecordField>
                <RecordField id="record-title" label="Job title" optional>
                  <Input
                    id="record-title"
                    className={fieldStyle}
                    placeholder="Set job title"
                    maxLength={120}
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                  />
                </RecordField>
                <RecordField id="record-phone" label="Phone" optional>
                  <Input
                    type="tel"
                    id="record-phone"
                    className={fieldStyle}
                    placeholder="Set phone number"
                    maxLength={48}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </RecordField>
              </>
            ) : (
              <>
                <RecordField id="record-domain" label="Website" optional>
                  <Input
                    id="record-domain"
                    className={fieldStyle}
                    placeholder="Set domain"
                    maxLength={512}
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                  />
                </RecordField>
                <RecordField id="record-description" label="Description" optional>
                  <Textarea
                    id="record-description"
                    rows={1}
                    className={fieldStyle + " h-auto min-h-8 resize-none py-[5px]"}
                    placeholder="Set description"
                    maxLength={2000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </RecordField>
              </>
            )}
          </div>
          <DialogFooter className="shrink-0 flex-row items-center justify-end gap-4 border-t p-2">
            {!entry && !nested && (
              <Label className="cursor-pointer font-normal text-muted-foreground">
                <Switch
                  size="sm"
                  checked={createMore}
                  onCheckedChange={setCreateMore}
                  disabled={busy}
                  className="data-[state=checked]:bg-primary data-[state=unchecked]:bg-muted-foreground/20 [&>span]:translate-x-0 data-[state=checked]:[&>span]:translate-x-[calc(100%-2px)]"
                />
                Create more
              </Label>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={disabled}
              aria-keyshortcuts={hint.ariaKeyshortcuts}
              aria-label={action}
              className="h-7 gap-1.5 rounded-lg px-2 disabled:opacity-70"
            >
              {action}
              <kbd
                aria-hidden="true"
                className="rounded border border-current/25 px-1 font-sans text-[11px] leading-4"
              >
                {hint.text}
              </kbd>
            </Button>
          </DialogFooter>
        </form>
        {addingCompany && (
          <DirectoryEditor
            nested
            kind="company"
            companyId=""
            companies={companies}
            repo={repo}
            onDenied={onDenied}
            onClose={() => setAddingCompany(false)}
            onSaved={async (id) => {
              await onSaved(id, true);
              setCompany(id);
              setAddingCompany(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
