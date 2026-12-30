# Feature map

Paths open with `npm run verify:screen -- --path <path>`. Browser tests are in `tests/browser/` and show working selectors and setup for each area.

| Area | Paths | Shown when it works | Restricted `member` | Browser tests |
|---|---|---|---|---|
| Purchases | `/finance/purchases` | Table "Purchases"; search, filters and a detail panel | Redirected to Home | `purchases`, `finance-access`, `kept-work` |
| Income & Spend | `/finance` | "Register income" and "Update balance" | Redirected to Home | `season-finances`, `finance-access` |
| Budgets | `/finance/budgets` | Region "Department budgets" with each department | Redirected to Home | `finance-access` |
| Parts (bill of materials) | `/production/bom`, `?group=part`, `?weight=1`, `?tab=cost` | Region "Parts"; "New" adds a placement, revision or build ("New build" is its own button until there is a build); each record has a "…" menu; "View settings" groups by part and shows weights; "Download bill of materials" saves JSON; tab "Cost & CO₂e" | Can browse and download, without "New" and "Cost & CO₂e" | `bom`, `bom-edits`, `bom-stock`, `bom-supply`, `bom-costing`, `bom-weight`, `bom-projects`, `bom-testing` |
| Projects | `/projects`, `/projects?area=production`, `/business/projects` | Table "Projects list"; "Find projects"; "Filter projects" has Area. `/production/projects` redirects to the Engineering area | Can browse, without "+ New project" | `member-work`, `module-projects`, `module-return` |
| Components | `/projects/<id>?tab=design`, production projects only. A component opens at `/production/schedule?component=<id>` | Region "Design" with the project's components; "Add component" lists subsystems from Vehicle systems, which hold the names and owners. A component has one page, in the region "Schedule": "Next step" at the top leads its owners on, and Home names the same step. Below are the plan and the design. It is edited in place, takes pasted sheet rows and has "Finish design". "Explore another concept" in its menu gives a table "Concepts", where one is chosen with a reason. "Last year's approach" has the owners' notes, and the design from an earlier season when there is one. "Files" lists CAD, drawings, production files and design report, each with Drive links or "Not needed". "Feedback" at the bottom has open and resolved comments, a concept filter and a composer. A finished component has "Add to bill of materials", which needs a car build, and then shows part numbers and a status per part. Project leads see "Ready for budget" under `?tab=budget` | Adds and runs the components they are responsible for; cannot change the budget | `project-components` |
| Schedule | `/production/schedule`, `?component=<id>`, `?view=components`, `?view=machines` | Region "Schedule" with the canvas "Activity network": each component grouped by vehicle system, with its stages Design, Prepare, Production and Assembly on the way to the finished car; a stage opens in place to show and edit its steps, and "Confirm plan" makes a suggested stage into tasks. The canvas pans and zooms, and a selected component shows its details. "Components" is a table, tightest first. The page of a component has its "Activity network" and "Steps", an editable table that is folded away while it is designed. Members outside the project see the plan and can comment, but not the design. Open comments are counted on the canvas and in the table. It gets steps when it is added under Design in its project, or with "Suggest plan". Suggested steps are not in My tasks or the project. Nothing after Design starts before a concept is chosen. "Machines" shows the queue for each shared machine | Sees every component; edits the ones they are responsible for and reports on steps assigned to them | `schedule` |
| Tasks | `/tasks`, `/production/tasks?view=board`, `/business/tasks` | List or board with counted columns; removable filter chips and separate Clear filters / Reset view | Sees permitted tasks; adds tasks only for themselves, edits the description of assigned tasks and comments | `task-access`, `member-work`, `module-tasks`, `manufacturing`, `task-types`, `quick-wins`, `kept-work` |
| Phone layout | `/`, `/tasks`, `/tasks/<id>` with `--size 390x844` | One column with Home, My tasks and the account menu; other addresses show "Increase your window size" | The same access as on wider screens | `phone` |
| Files in Drive | `/projects/<id>?tab=files`, `/tasks/<id>` | Region "Files" with the project's Drive folder and attached links | Can attach and remove links | `drive-files` |
| Pipeline | `/sponsor-pipeline`, `/companies`, `/contacts` | Region "Pipeline board" with a column for each stage | Stays on the page with "Try again" and no records | `pipeline`, `deal-follow-ups` |
| Partner requests | `/partner-requests?request=<id>` | Opens the linked request with its queue alongside it | Redirected to Home | `partner-requests`, `partner-agreement`, `quick-wins` |
| Sponsor funding reviews | `/finance/sponsor-reviews?review=<id>` | Reveals the linked review; unchanged confirmations survive focus | Redirected to Home | `quick-wins` |
| Recruiting | `/recruiting/applications`, `/recruiting/positions` | Applications and positions | Redirected to Home | `platform`, `kept-work` |
| Members | `/members`, `/departments` | Directory with search; Members display choices survive navigation | Can browse | `member-directory-access`, `quick-wins` |
| Inbox and calendar | `/mail`, `/calendar` | Synthetic messages and events | Same local fixtures | `member-loading`, `member-work`, `kept-work` |
| Onboarding and help | `/`, `/user-guide` | "Get started" tour and guide topics | Shows only permitted topics | `get-started`, `get-started-focus`, `member-help` |

## Things to know

- A fresh browser shows the "Welcome to Helix" banner above every page. Click "Not now" first when checking page height or full-page layout.
- `verify:screen` prints "Redirected" when the page opened somewhere else. That is right for a denied role and wrong otherwise.
- Budget roles can be narrowed with `budgetRole=project_lead`, `department_lead`, `finance` or `head_of_finance`, added to the path.
- Local changes are kept in browser storage. They last through reloads within a run and disappear afterwards.

Update this file in the same change when a path, main control or access rule changes.
