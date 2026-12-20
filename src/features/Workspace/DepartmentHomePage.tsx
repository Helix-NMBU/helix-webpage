import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { useEffect } from "react";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { DepartmentHomeSkeleton } from "../MemberPlatform/LoadingSkeletons";
import { useNotify } from "../MemberPlatform/MemberNotifications";
import { DepartmentWorkspace } from "./DepartmentWorkspace";
import { LoadDirectory } from "./DirectoryComponents";
import { departmentPath } from "./types";
import { useWorkspace } from "./WorkspaceContext";

export function DepartmentHomePage() {
  const workspace = useWorkspace();
  const data = workspace?.data;
  const { departmentId } = useParams();
  const [params] = useSearchParams();
  const { t } = useMemberLanguage();
  const notify = useNotify();
  const selected = data?.departments.find(
    (d) => departmentPath(d.name) === `/departments/${departmentId}`,
  );
  const denied =
    !!data &&
    (!selected || (!data.canManageProjects && !selected.memberIds.includes(data.viewerId)));
  useEffect(() => {
    if (denied)
      notify(
        t("Department access required"),
        t("You can open departments you belong to."),
        { variant: "error", href: null },
      );
  }, [denied, notify, t]);
  if (!data) return workspace?.loading ? <DepartmentHomeSkeleton tab={params.get("tab")} /> : <LoadDirectory title="Departments" columns={5} />;
  if (!selected || denied) return <Navigate to="/departments" replace />;
  return <DepartmentWorkspace key={`${data.viewerId}:${selected.id}`} department={selected} data={data} />;
}
