import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ProjectLink } from "../Workspace/ProjectLink";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { partPath } from "../ProjectComponents/components";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { bomProjectRepository } from "./repository";
import { outstandingQuantity } from "./supply/model";
import type { BomProjectIndex } from "./project-links";
import { PartStageSelect } from "./PartStage";
import type { BomWorkspace, PartStage } from "./types";

type Links = Map<string, BomProjectIndex["projects"]>;
type PlacementIndex = { version?: number; links: Links; supply: BomProjectIndex["supply"] | null };
const empty: PlacementIndex = { links: new Map(), supply: null };
const Projects = createContext<PlacementIndex>(empty);

export function PlacementProjectProvider({ data, children, onDenied }: { data: BomWorkspace; children: ReactNode; onDenied: (status: number) => void }) {
  const [request] = useState(bomProjectRepository);
  const [placements, setPlacements] = useState(empty);
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const directory = useWorkspace()?.data;

  useEffect(() => {
    let generation = 0;
    let active = true;
    async function load() {
      if (!active) return;
      const current = ++generation;
      // A new status keeps the version, so the rows need not lose their purchases while they load.
      setPlacements(previous => previous.version === data.version ? previous : empty);
      try {
        const index = await request.index();
        if (!active || generation !== current || data.season !== index.season) return;
        const next: Links = new Map();
        for (const project of index.projects) {
          for (const id of project.placementIds) {
            if (!next.has(id)) next.set(id, []);
            next.get(id)!.push(project);
          }
        }
        setPlacements({ version: data.version, links: next, supply: data.version === index.version ? index.supply : null });
      } catch (error) {
        if (!active || generation !== current) return;
        const denied = error instanceof ProjectRequestError && [401,403].includes(error.status);
        if (denied) onDenied(error.status);
        notify(t("Could not load linked projects"), error instanceof ProjectRequestError ? t(error.message) : t("Please try again."), {
          variant: "error", href: null,
          ...(!denied ? { action: { label: t("Try again"), onClick: () => { if (generation === current) void load(); } } } : {}),
        });
      }
    }
    void load();
    window.addEventListener("focus", load);
    return () => { active = false; window.removeEventListener("focus", load); };
  }, [data, directory, request, t, notify, onDenied]);
  return <Projects.Provider value={placements}>{children}</Projects.Provider>;
}

export function PlacementProjects({ placementId, buildId, own }: { placementId: string; buildId: string; /** The project the subsystem is designed in. It only shows here with a task. */ own?: string }) {
  const projects = useContext(Projects).links.get(placementId)?.filter(({ id, tasks }) => id !== own || tasks.some(task => task.placementIds.includes(placementId)));
  const { t } = useMemberLanguage();
  if (!projects?.length) return null;
  const origin = {
    origin: partPath({ buildId, placementId }),
    focusId: "bom-placement-" + placementId,
  };
  return <ul aria-label={t("Linked projects")} className="flex flex-wrap gap-x-3 gap-y-1">
    {projects.map(project => <li key={project.id}>
      <ProjectLink {...origin} className="underline underline-offset-2" to={"/projects/" + project.id + "?tab=bom"}>{project.name}</ProjectLink>
      {project.tasks.filter(task => task.placementIds.includes(placementId)).map(task =>
        <span key={task.id}> · <ProjectLink {...origin} className="underline underline-offset-2" to={"/tasks/" + task.id}>{task.title}</ProjectLink></span>)}
    </li>)}
  </ul>;
}

export function PlacementStage({ id, stage, required, ...props }: { id: string; stage: PartStage; required: number; name: string; canEdit: boolean; onChange: (stage: PartStage) => void }) {
  const { committed = 0, received = 0 } = useContext(Projects).supply?.[id] ?? {};
  return <PartStageSelect {...props} part={{ stage, required, committed, received }} labelClassName="sr-only @3xl:not-sr-only" />;
}

export function PlacementSupply({ id, required, unit }: { id: string; required: number; unit: string }) {
  const { supply } = useContext(Projects);
  const { t } = useMemberLanguage();
  const { committed = 0, received = 0, invalidated } = supply?.[id] ?? {};
  // Until something is on its way, the quantity and status beside it say the same.
  if (!committed && !received && !invalidated) return null;
  return <p className="mt-1 text-xs text-muted-foreground">
    {t("Committed")} {committed} · {t("Received")} {received} · {t("Outstanding")} {outstandingQuantity(required, received)} {unit}
    {invalidated && " · " + t("Invalid allocation")}
  </p>;
}
