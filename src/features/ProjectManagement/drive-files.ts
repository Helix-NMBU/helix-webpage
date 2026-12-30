export type DriveFileKind = "document" | "spreadsheet" | "presentation" | "form" | "folder" | "file";
export interface DriveFile { id: string; title: string; url: string }
export interface DriveFiles { projectId: string; folderUrl: string | null; files: DriveFile[] }
export type DriveFileTarget = { projectId: string } | { taskId: string };
export type DriveFileAction =
  | { action: "attachFile"; title: string; url: string }
  | { action: "removeFile"; fileId: string }
  | { action: "setFolder"; url: string | null; expectedUrl: string | null };
export interface DriveFilesRepository {
  load(target: DriveFileTarget): Promise<DriveFiles>;
  change(target: DriveFileTarget, action: DriveFileAction): Promise<DriveFiles>;
}

export type DriveIconKind = DriveFileKind | "pdf";
export const driveKindNames: Record<DriveIconKind, string> = {
  document: "Document", spreadsheet: "Spreadsheet", presentation: "Presentation", form: "Form", folder: "Folder", pdf: "PDF", file: "File",
};
/** A Drive link does not say what an uploaded file is, but its name often does. */
export function driveIconKind({ url, title }: Pick<DriveFile, "url" | "title">): DriveIconKind {
  try {
    const { kind } = driveLink(url);
    return kind === "file" && /\.pdf$/i.test(title) ? "pdf" : kind;
  } catch { return "file"; }
}
export const DRIVE_TITLE_LIMIT = 200;
const editors: Record<string, DriveFileKind> = {
  document: "document", spreadsheets: "spreadsheet", presentation: "presentation", forms: "form", drawings: "file",
};
// Shorter values are path words, such as the "e" in a published form's address.
const ID = "([A-Za-z0-9_-]{10,200})";

/** Keeps a link to one Drive file or folder and drops sharing and account details from it. */
export function driveLink(value: string): { url: string; kind: DriveFileKind } {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.port || url.username || url.password) throw new Error();
    const path = url.pathname.replace(/\/u\/\d+(?=\/)/, "").replace(/^\/a\/[a-z0-9.-]+(?=\/)/i, "");
    const query = new URLSearchParams();
    const keep = (name: string, text: string | null | undefined, pattern: RegExp) => { if (text && pattern.test(text)) query.set(name, text); };
    const result = (base: string, kind: DriveFileKind, hash = "") => ({ url: base + (query.size ? `?${query}` : "") + hash, kind });

    if (url.hostname === "docs.google.com") {
      const [, editor, id] = path.match(new RegExp(`^/([a-z]+)/d/${ID}(?:/|$)`)) ?? [];
      const kind = editors[editor];
      if (!kind) throw new Error();
      // Helix keeps several meetings or topics in one document, each on its own tab.
      if (kind === "document") keep("tab", url.searchParams.get("tab"), /^t\.[a-z0-9]{1,40}$/i);
      const gid = kind === "spreadsheet" ? url.hash.match(/^#gid=(\d{1,20})$/)?.[1] ?? url.searchParams.get("gid") : null;
      keep("gid", gid, /^\d{1,20}$/);
      const sheet = query.get("gid");
      keep("resourcekey", url.searchParams.get("resourcekey"), /^[A-Za-z0-9_-]{1,200}$/);
      return result(`https://docs.google.com/${editor}/d/${id}/edit`, kind, sheet ? `#gid=${sheet}` : "");
    }
    if (url.hostname !== "drive.google.com") throw new Error();
    keep("resourcekey", url.searchParams.get("resourcekey"), /^[A-Za-z0-9_-]{1,200}$/);
    const folder = path.match(new RegExp(`^/drive/folders/${ID}/?$`))?.[1];
    if (folder) return result(`https://drive.google.com/drive/folders/${folder}`, "folder");
    const file = path.match(new RegExp(`^/file/d/${ID}(?:/(?:view|preview|edit))?/?$`))?.[1];
    if (file) return result(`https://drive.google.com/file/d/${file}/view`, "file");
    // This older form can point to a file or a folder, so leave Drive to resolve it.
    const id = /^\/(?:open|uc)\/?$/.test(path) ? url.searchParams.get("id") : null;
    if (!id || !new RegExp(`^${ID}$`).test(id)) throw new Error();
    query.set("id", id);
    return result("https://drive.google.com/open", "file");
  } catch {
    throw new Error("Paste a link to a file or folder in Google Drive.");
  }
}

export function driveFolderLink(value: string): string {
  let link: ReturnType<typeof driveLink> | undefined;
  try { link = driveLink(value); } catch { /* Reported below. */ }
  if (link?.kind !== "folder") throw new Error("Paste a link to a folder in Google Drive.");
  return link.url;
}

export function driveFileTitle(value: string): string {
  const title = value.trim();
  if (!title || title.length > DRIVE_TITLE_LIMIT) throw new Error("Enter a name of up to 200 characters.");
  return title;
}
