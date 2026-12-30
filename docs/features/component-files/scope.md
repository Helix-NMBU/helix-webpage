# CFL · Link component files and show what is missing

Status: in progress · [HELIX-149](https://linear.app/helixnmbu/issue/HELIX-149)

## Need and users

Component owners hand in CAD, drawings, production files and reports by placing them in Google Drive. Project leads and the workshop cannot see from the app what has been handed in or which file to use. A design can be finished without a drawing.

## Requested outcome

Each component shows the files it needs, links to them in Drive and names what is missing. This is the first of three possible steps. Upload from the app and approval of deliveries would be scoped separately, after members have used this one.

## Workflow

1. The owner opens a component and finds a **Files** section with one row for each type of file.
2. The owner saves the file in Drive, then pastes its link on the right row with a name. A row can hold several links.
3. A row that does not apply is marked **Not needed**. This can be undone.
4. The component list shows progress, such as 2/4. Your components on Home shows it too.
5. **Finish design** names the missing files and asks whether to continue. It does not block.
6. Files can still be added, replaced and removed after the design is finished, because production files often come later.

### Checklist

| File | Component has a part Helix makes | Every part is bought |
| --- | --- | --- |
| CAD | Needed | Needed |
| Drawings | Needed | Hidden |
| Production files, such as DXF, STL or G-code | Needed | Hidden |
| Design report | Needed | Needed |

A row is complete when it has at least one link or is marked Not needed. A component without parts uses the first column. If the parts change, links on a hidden row are kept and the row stays visible while it has any.

## Rules

- Whoever can edit the component can change its files: project managers and leads, and owners who work in the project. Everyone else who can open the project can open the links. The server checks this on every request.
- Files belong to a concept, as the CAD link did. The chosen concept counts for the component, and the files of concepts that were not chosen are kept as they were.
- Files are independent of the locked design. Changing them does not reopen the component, change its budget or raise the bill of materials version.
- Two people can add files at the same time without losing either link. The same link cannot be added twice to one concept.
- New links must point to Google Drive or Docs and use the existing link validation. Drive still decides who can open a file.
- Each link records who added it and when.
- A closed season is read-only. Components stay on wider screens, as today.
- Failed changes keep the typed text and use the shared error toast. All text exists in English and Bokmål.

## Existing CAD link

The checklist replaces the single CAD link on each concept. The migration copies each saved link to the CAD row, including links outside Drive, so nothing is lost. The old column is kept until a later release.

## Boundaries

Excluded: uploading files, creating Drive folders, renaming files, version history, approval, reminders, blocking production, checklists per part and any new Google permission.

The app cannot tell whether a link still works, is the latest version or holds the right content. A complete checklist means that links were added, not that the design was reviewed.

## Decisions

Henrik confirmed these on 30 December 2026.

1. **Checklist:** use the four file types above for every department that uses components.
2. **Missing files:** anyone who can edit the component can continue without them. Requiring a lead waits for the approval step.
3. **Level:** the checklist belongs to the component, not to each part. A component with ten parts can therefore look complete with one drawing.

## Acceptance

- **CFL-R1** An owner adds a CAD link, reloads and sees it with its name. A viewer can open it but cannot change it, also when calling the API directly.
- **CFL-R2** A component with a made part shows four rows. One with only bought parts shows two. Switching a part between make and buy never deletes a link.
- **CFL-R3** Not needed completes a row and can be undone. Removing the only link makes the row missing again.
- **CFL-R4** Finishing a design with files missing lists them. Cancel changes nothing. Continue finishes the design. With nothing missing, no question is shown. The existing requirements for parts and prices still apply.
- **CFL-R5** Files can be changed after the design is finished, in the budget or in the bill of materials, without changing any of those.
- **CFL-R6** The component list, the component page and Home show the same progress.
- **CFL-R7** Every existing CAD link opens from the CAD row after the migration.

## Suggested delivery

1. **CFL-01 · Link files to a component** ([HELIX-150](https://linear.app/helixnmbu/issue/HELIX-150)). Database, permissions, migration of the CAD link and the Files section. Covers R1, R2, R3, R5 and R7.
2. **CFL-02 · Show what is missing** ([HELIX-151](https://linear.app/helixnmbu/issue/HELIX-151)). Progress in the component list and on Home, and the question at Finish design. Covers R4 and R6. Depends on CFL-01.

Use the existing API entrypoint, so the function count does not grow. Apply the migration before releasing the application. Test permissions, simultaneous changes and the migration on isolated PostgreSQL, and check pointer, keyboard, focus and narrow layouts with the verify skill.

## Success

After two weeks of use, check how many finished designs have a complete checklist, and whether the workshop opens files from the app. Consider upload from the app if members use the checklist but find pasting links slow.

## Evidence

At main 0cc91ec, see `src/features/ProjectComponents`, `src/features/ProjectManagement/drive-files.ts`, `src/features/ProjectManagement/DriveFilesSection.tsx`, `api/_lib/drive-files-service.ts` and migrations 120, 123, 124 and 127. Use the [glossary](../../../CONTEXT.md) and [local test setup](../../testing/local-platform-testing.md).
