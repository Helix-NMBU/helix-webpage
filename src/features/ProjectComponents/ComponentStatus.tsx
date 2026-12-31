import { useState } from "react";
import { AvatarStack, AvatarStackCount } from "@libs/components/avatar-stack";
import { Tooltip, TooltipContent, TooltipTrigger } from "@libs/components/ui/tooltip";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { AssigneeAvatars, MemberAvatar } from "../ProjectManagement/TaskAssignees";
import { TaskStatusIcon } from "../ProjectManagement/TaskStatus";
import type { ProjectMember } from "../ProjectManagement/types";
import { COMPONENT_STAGES, componentProgress, placedParts, type ComponentOwner, type ProjectComponent } from "./components";

const stages = { draft: "In budget", review: "Budget in review", approved: "Budget approved" } as const;
export function ComponentStatus({ component }: { component: ProjectComponent }) {
  const { t } = useMemberLanguage();
  const { stage, done, total } = componentProgress(component.readyAt, placedParts(component));
  const { label, icon } = COMPONENT_STAGES[stage];
  return <span className="flex items-center gap-2 whitespace-nowrap"><TaskStatusIcon status={icon} />{t(stage === "ready" && component.budget ? stages[component.budget] : label)}
    {stage === "in_production" && <span className="tabular-nums text-muted-foreground">{done}/{total}</span>}</span>;
}

// Directory members have a photo. Everybody else is shown by name.
const ownerPeople = (owners: ComponentOwner[], members: ProjectMember[]): ProjectMember[] =>
  owners.map(({ memberId, name }) => members.find(member => member.id === memberId) ?? { id: memberId ?? name, name });

export function Owners({ owners, members, showNames }: { owners: ComponentOwner[]; members: ProjectMember[]; showNames?: boolean }) {
  const people = ownerPeople(owners, members);
  return people.length > 0 && <AssigneeAvatars assigneeIds={people.map(person => person.id)} members={people} showNames={showNames} showNamesAtAllSizes={showNames} />;
}

const MAX_PICTURES = 3;

/** Only the pictures. The names come up on hover, focus and tap. */
export function OwnerPictures({ owners, members }: { owners: ComponentOwner[]; members: ProjectMember[] }) {
  const { t } = useMemberLanguage();
  const [open, setOpen] = useState(false);
  if (!owners.length) return null;
  const people = ownerPeople(owners, members);
  const names = people.map(person => person.name).join(", ");
  return <Tooltip open={open} onOpenChange={setOpen}>
    <TooltipTrigger type="button" aria-label={`${t("Responsible")}: ${names}`} onClick={event => { event.preventDefault(); setOpen(true); }}
      onFocus={event => {
        // Moving to a row outside the view scrolls the list, and a scroll closes the names. Show them again after it.
        const trigger = event.currentTarget;
        requestAnimationFrame(() => { if (trigger.matches(":focus-visible")) setOpen(true); });
      }}
      className="flex rounded-full outline-offset-2 outline-ring focus-visible:outline-2">
      <AvatarStack className="pointer-events-none">
        {people.slice(0, MAX_PICTURES).map(person => <MemberAvatar key={person.id} member={person} />)}
        {people.length > MAX_PICTURES && <AvatarStackCount>+{people.length - MAX_PICTURES}</AvatarStackCount>}
      </AvatarStack>
    </TooltipTrigger>
    <TooltipContent aria-label={names} className="flex-col items-start gap-0.5">{people.map(person => <span key={person.id}>{person.name}</span>)}</TooltipContent>
  </Tooltip>;
}
