import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { ProjectDetailSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { LoadDirectory } from "./DirectoryComponents";
import { ProjectDetail } from "./ProjectDetail";
import { useWorkspace } from "./WorkspaceContext";

export function ProjectDetailPage() {
  const workspace = useWorkspace();
  const { projectId } = useParams();
  const [params] = useSearchParams();
  const data = workspace?.data;
  if (!data) return workspace?.loading
    ? <ProjectDetailSkeleton tab={params.get("tab")} board={params.get("view") === "board"} />
    : <LoadDirectory title="Projects" columns={5} />;
  const project = data.projects.find(p => p.id === projectId);
  if (!project) return <Navigate to="/projects" replace />;
  return <ProjectDetail key={project.id} project={project} directory={data} />;
}
