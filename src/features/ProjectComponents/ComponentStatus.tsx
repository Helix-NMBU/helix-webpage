import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { AssigneeAvatars } from "../ProjectManagement/TaskAssignees";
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

export function Owners({ owners, members, showNames }: { owners: ComponentOwner[]; members: ProjectMember[]; showNames?: boolean }) {
  // Directory members have a photo. Everybody else is shown by name.
  const people = owners.map(({ memberId, name }) => members.find(member => member.id === memberId) ?? { id: memberId ?? name, name });
  return people.length > 0 && <AssigneeAvatars assigneeIds={people.map(person => person.id)} members={people} showNames={showNames} showNamesAtAllSizes={showNames} />;
}
