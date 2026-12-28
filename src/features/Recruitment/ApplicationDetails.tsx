import { Button } from "@libs/components/ui/button";
import { useMemberLanguage } from "../MemberPlatform/MemberLanguage";
import { erasureDate } from "./stages";
import type { ApplicationRow } from "./website-api";

const destructive = "text-[color:color-mix(in_srgb,var(--destructive)_68%,var(--foreground))]";

export function ApplicationDetails({ row, busy, downloading, formatDate, onDownload, onDelete, onReject }: {
  row: ApplicationRow;
  busy: boolean;
  downloading: string | null;
  formatDate: (date: Date) => string;
  onDownload: (row: ApplicationRow, kind: "cv" | "photo") => void;
  onDelete: (row: ApplicationRow, opener: HTMLElement) => void;
  onReject: (row: ApplicationRow, opener: HTMLElement) => void;
}) {
  const { t } = useMemberLanguage();
  return (
    <div className="@container">
      <dl className="grid gap-4 py-3 text-sm @2xl:grid-cols-2">
        <div><dt className="text-muted-foreground">{t("Email")}</dt><dd><a className="underline" href={`mailto:${row.email}`}>{row.email}</a></dd></div>
        <div><dt className="text-muted-foreground">{t("Phone")}</dt><dd>{row.phone}</dd></div>
        <div><dt className="text-muted-foreground">{t("Study program")}</dt><dd>{row.study_program_other || row.study_program}</dd></div>
        <div><dt className="text-muted-foreground">{t("Study year")}</dt><dd>{row.year_of_study}</dd></div>
        <div className="@2xl:col-span-2"><dt className="text-muted-foreground">{t("Motivation")}</dt><dd className="max-w-prose whitespace-pre-wrap">{row.motivation}</dd></div>
        <div className="@2xl:col-span-2"><dt className="text-muted-foreground">{t("Other departments")}</dt><dd>{row.interested_departments.join(", ") || t("None selected")}</dd></div>
        {row.rejected_at && <div className="@2xl:col-span-2"><dt className="text-muted-foreground">{t("Deleted automatically")}</dt><dd>{formatDate(erasureDate(row.rejected_at))}</dd></div>}
      </dl>
      <div className="flex flex-wrap gap-2 py-2">
        <Button size="sm" variant="outline" disabled={downloading !== null} onClick={() => onDownload(row, "cv")}>{t(downloading === row.id + "-cv" ? "Preparing CV…" : "Download CV")}</Button>
        {row.photo_path && <Button size="sm" variant="outline" disabled={downloading !== null} onClick={() => onDownload(row, "photo")}>{t(downloading === row.id + "-photo" ? "Preparing photo…" : "Download photo")}</Button>}
        <Button size="sm" variant="outline" disabled={busy} onClick={event => onDelete(row, event.currentTarget)}>{t("Delete application")}</Button>
        {row.stage !== "rejected" && <Button size="sm" variant="destructive" className={destructive} disabled={busy} onClick={event => onReject(row, event.currentTarget)}>{t("Reject application")}</Button>}
      </div>
    </div>
  );
}
