# Feature map

Paths open with `npm run verify:screen -- --path <path>`. Browser tests are in `tests/browser/` and show working selectors and setup for each area.

| Area | Paths | Shown when it works | Restricted `member` | Browser tests |
|---|---|---|---|---|
| Purchases | `/finance/purchases` | Table "Purchases"; search, filters and a detail panel | Redirected to Home | `purchases`, `finance-access`, `kept-work` |
| Income & Spend | `/finance` | "Register income" and "Update balance" | Redirected to Home | `season-finances`, `finance-access` |
| Budgets | `/finance/budgets` | Region "Department budgets" with each department | Redirected to Home | `finance-access` |
| Bill of materials | `/production/bom` | Region "Bill of materials"; "New build" | Can browse, without "New build" | `bom`, `bom-edits`, `bom-stock`, `bom-supply`, `bom-costing`, `bom-weight`, `bom-projects`, `bom-testing` |
| Projects | `/projects`, `/production/projects`, `/business/projects` | Table "Projects list"; "Find projects" | Can browse, without "+ New project" | `member-work`, `module-projects`, `module-return` |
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
