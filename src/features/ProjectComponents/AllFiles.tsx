import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@libs/components/ui/table";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { driveIconKind, driveKindNames } from "../ProjectManagement/drive-files";
import { DriveFileIcon } from "../ProjectManagement/DriveFileIcon";
import type { ComponentConcept } from "./components";
import { COMPONENT_FILE_ROWS, type ComponentFile, type ComponentFiles } from "./files";
import type { LastYear } from "./last-year";

const quietLink = "rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Every file of a component: from the design, the other concepts and last year. They are attached where they belong. */
export function AllFiles({ files, concepts, lastYear, address }: { files: ComponentFiles; concepts: ComponentConcept[]; lastYear: LastYear | null | undefined; /** Where the files of a concept are changed. */ address: (concept: ComponentConcept) => string }) {
  const { t } = useMemberLanguage();
  const { state } = useLocation();
  const row = ({ id, title, url, kind }: Pick<ComponentFile, "id" | "title" | "url"> & { kind?: ComponentFile["kind"] }, from: ReactNode) => {
    const icon = driveIconKind({ title, url });
    return <TableRow key={id}>
      <TableCell className="min-w-32 whitespace-normal"><span className="flex items-center gap-2">
        <DriveFileIcon kind={icon} label={t(driveKindNames[icon])} className="size-4 shrink-0" />
        <a href={url} target="_blank" rel="noopener noreferrer" className={`min-w-0 break-words ${quietLink}`}>{title}</a></span></TableCell>
      <TableCell className="text-muted-foreground">{kind && t(COMPONENT_FILE_ROWS.find(item => item.kind === kind)!.label)}</TableCell>
      <TableCell className="max-w-60 truncate">{from}</TableCell>
    </TableRow>;
  };
  // The design comes first.
  const ordered = [...concepts].sort((a, b) => Number(b.chosen) - Number(a.chosen));
  const rows = [
    ...ordered.flatMap(concept => files.files.filter(file => file.conceptId === concept.id)
      .map(file => row(file, <Link to={address(concept)} replace state={state} className={quietLink}>{concept.chosen ? t("Design") : concept.name}</Link>))),
    ...(lastYear?.previous?.files ?? []).map(file => row(file, lastYear!.previous!.season)),
    ...(lastYear?.link ? [row({ id: "last-year", title: t("Last year's files"), url: lastYear.link }, t("Last year"))] : []),
  ];
  if (!rows.length) return <p className="py-10 text-center text-sm text-muted-foreground">{t("No files yet")}</p>;
  return <Table aria-label={t("All files")} className="[&_td]:h-10 [&_td]:py-0">
    <TableHeader><TableRow className="hover:bg-transparent"><TableHead className="w-full">{t("Name")}</TableHead><TableHead>{t("Type")}</TableHead><TableHead>{t("Belongs to")}</TableHead></TableRow></TableHeader>
    <TableBody>{rows}</TableBody>
  </Table>;
}
