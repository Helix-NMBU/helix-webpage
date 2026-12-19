/** Only established internal task/project routes are safe sign-in destinations. */
export function isProjectTaskPath(path: string): boolean {
  return /^\/(?:tasks|season-overview|project-management(?:\/(?:overview|production|partnership-deliverables|marketing|operations))?)$/.test(path.split(/[?#]/)[0]);
}

/** Workspace slugs are generated from the fixed department catalog. */
export function isWorkspacePath(path: string): boolean {
  return /^\/(?:user-guide|members(?:\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:\/(?:created|projects))?)?|projects|(?:projects|chats)\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|departments(?:\/(?:management|mechanical-and-production|electronics|software-and-autonomous|business-and-marketing|logistics|finance))?)$/.test(path.split(/[?#]/)[0]);
}
