import { IconFileText } from "@tabler/icons-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@libs/components/ui/dialog";
import { SidebarMenuButton } from "@libs/components/ui/sidebar";
import { useMemberLanguage } from "./MemberLanguage";

const topics = [
  ["Tasks", "Open Tasks to see your assignments. Expand a department under Your spaces to see the whole team’s tasks and projects."],
  ["Your spaces", "Drag a space to reorder it, or focus its name and press Alt + ↑ or Alt + ↓."],
  ["Profile", "Select your name at the bottom of the sidebar, then choose Profile to edit your details and CV."],
  ["Settings", "Open Settings to change your language, manage app connections and check which model providers are connected."],
] as const;

export function MemberDocumentation() {
  const { t } = useMemberLanguage();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <SidebarMenuButton tooltip={t("Documentation")}>
          <IconFileText aria-hidden="true" />
          <span>{t("Documentation")}</span>
        </SidebarMenuButton>
      </DialogTrigger>
      <DialogContent className="max-h-[85svh] overflow-y-auto" closeLabel={t("Close")}>
        <DialogHeader>
          <DialogTitle>{t("Documentation")}</DialogTitle>
          <DialogDescription>{t("Getting started with the Helix member platform")}</DialogDescription>
        </DialogHeader>
        <dl className="space-y-4">
          {topics.map(([title, description]) => (
            <div key={title}>
              <dt className="font-medium">{t(title)}</dt>
              <dd className="mt-1 leading-relaxed text-muted-foreground">{t(description)}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
