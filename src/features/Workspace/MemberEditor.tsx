import { departmentAccess } from "../ProjectManagement/permissions";
import { useState, type FormEvent } from "react";
import { Button } from "@libs/components/ui/button";
import type { MemberChange, WorkspaceDirectory, WorkspaceMember } from "./types";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@libs/components/ui/tabs";
import { MemberAccessEditor } from "./MemberAccessEditor";
import { Input } from "@libs/components/ui/input";
import { Label } from "@libs/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@libs/components/ui/dialog";

export default function MemberEditor({
  member,
  data,
  busy,
  onSave,
  onClose,
  canManageAccess,
  setBusy,
  onAccessSaved,
  onCloseAutoFocus,
}: {
  canManageAccess: boolean;
  setBusy: (busy: boolean) => void;
  onAccessSaved: () => void;
  onCloseAutoFocus: (event: Event) => void;
  member: WorkspaceMember;
  data: WorkspaceDirectory;
  busy: boolean;
  onSave: (change: MemberChange) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(member.name);
  const [helixRole, setHelixRole] = useState(member.helixRole ?? "");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy)
      await onSave({
        action: "save_member",
        id: member.id,
        expectedRevision: member.revision,
        name,
        helixRole: helixRole.trim() || null,
        departments: data.departments.map(d => ({ id: d.id, revision: d.revision, member: d.memberIds.includes(member.id), lead: (d.leadIds ?? (d.leadId ? [d.leadId] : [])).includes(member.id), access: departmentAccess(d, member.id) })),
      });
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        onCloseAutoFocus={onCloseAutoFocus}
        className="max-h-[90svh] overflow-y-auto"
        showCloseButton={!busy}
      >
        <DialogHeader>
          <DialogTitle>Edit member</DialogTitle>
          <DialogDescription>
            Manage member details, department access, and space access.
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue={canManageAccess ? "access" : "details"}>
          <TabsList aria-label="Member settings">
            {data.canAdmin && <TabsTrigger value="details" disabled={busy}>Details</TabsTrigger>}
            {canManageAccess && <TabsTrigger value="access" disabled={busy}>Access</TabsTrigger>}
          </TabsList>
          {data.canAdmin && <TabsContent value="details">
            <form className="space-y-4" onSubmit={(event) => void submit(event)}>
              <fieldset disabled={busy} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="member-name">Name</Label>
                  <Input
                    autoFocus
                    id="member-name"
                    maxLength={160}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="member-title">Assigned Helix Position</Label>
                  <Input
                    id="member-title"
                    maxLength={150}
                    value={helixRole}
                    onChange={(e) => setHelixRole(e.target.value)}
                  />
                </div>

              </fieldset>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={onClose}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Saving…" : "Save member"}
                </Button>
              </DialogFooter>
            </form>
          </TabsContent>}
          {canManageAccess && <TabsContent value="access">
            <MemberAccessEditor member={member} data={data} busy={busy} setBusy={setBusy} onSaved={onAccessSaved} />
          </TabsContent>}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
