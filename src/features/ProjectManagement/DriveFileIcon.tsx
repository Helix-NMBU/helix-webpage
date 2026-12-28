import type { DriveFileKind } from "./drive-files";

export type DriveIconKind = DriveFileKind | "pdf";
// The colors members know from Google Drive. White marks keep them readable in both themes.
const pages: Record<Exclude<DriveIconKind, "folder">, { color: string; mark: string }> = {
  document: { color: "#4285f4", mark: "M8 11.5h8M8 14.5h8M8 17.5h5" },
  spreadsheet: { color: "#0f9d58", mark: "M8 11h8v7H8zM8 14.5h8M12 11v7" },
  presentation: { color: "#f4b400", mark: "M8 11.5h8v6H8z" },
  form: { color: "#7248b9", mark: "M8 11.5h.01M8 14.5h.01M8 17.5h.01M11 11.5h5M11 14.5h5M11 17.5h5" },
  pdf: { color: "#ea4335", mark: "M8 17.5c3-1 4.5-4 4-6.5M12 11c-.5 3 1.5 5 4 5M8.5 17c2-1.5 5-2 7.5-1" },
  file: { color: "#80868b", mark: "" },
};

export function DriveFileIcon({ kind, label, className }: { kind: DriveIconKind; label: string; className?: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 24 24" fill="none" className={className}>
      {kind === "folder"
        ? <path fill="#80868b" d="M4 5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-8l-2-2z" />
        : <>
          <path fill={pages[kind].color} d="M6 2a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z" />
          <path fill="#fff" fillOpacity=".45" d="M14 2v4a2 2 0 0 0 2 2h4z" />
          <path stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d={pages[kind].mark} />
        </>}
    </svg>
  );
}
