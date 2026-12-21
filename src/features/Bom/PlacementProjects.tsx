import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ProjectLink } from "../Workspace/ProjectLink";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { useWorkspace } from "../Workspace/WorkspaceContext";
import { bomProjectRepository } from "./repository";
import type { BomProjectIndex } from "./project-links";
import type { BomWorkspace } from "./types";

type Links = Map<string, BomProjectIndex["projects"]>;
const Projects = createContext<Links>(new Map());

export function PlacementProjectProvider({ data, children, onDenied }: { data: BomWorkspace; children: ReactNode; onDenied: (status: number) => void }) {
  const [request] = useState(bomProjectRepository);
  const [links, setLinks] = useState<Links>(new Map());
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const directory = useWorkspace()?.data;

  useEffect(() => {
    let generation = 0;
    let active = true;
    async function load() {
      if (!active) return;
      const current = ++generation;
      setLinks(new Map());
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
        setLinks(next);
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
  return <Projects.Provider value={links}>{children}</Projects.Provider>;
}

export function PlacementProjects({ placementId, buildId }: { placementId: string; buildId: string }) {
  const projects = useContext(Projects).get(placementId);
  const { t } = useMemberLanguage();
  if (!projects?.length) return null;
  const origin = {
    origin: "/production/bom?build=" + buildId + "&placement=" + placementId,
    focusId: "bom-placement-" + placementId,
  };
  return <ul aria-label={t("Linked projects")} className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
    {projects.map(project => <li key={project.id}>
      <ProjectLink {...origin} className="underline underline-offset-2" to={"/projects/" + project.id + "?tab=bom"}>{project.name}</ProjectLink>
      {project.tasks.filter(task => task.placementIds.includes(placementId)).map(task =>
        <span key={task.id}> · <ProjectLink {...origin} className="underline underline-offset-2" to={"/tasks/" + task.id}>{task.title}</ProjectLink></span>)}
    </li>)}
  </ul>;
}
