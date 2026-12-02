# C — Home and work

*Module spec for screen group C (plan §10), 2 Dec 2026. Owner: `fe/home`. This is the stage-2 build checklist: every screen with its purpose, layout, data, interactions, states, roles, AI twin, global notes and acceptance. Read with [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §4–6, §12 and the backend's `SCREEN_INVENTORY.md` (group C), `API_PLAN.md` and `openapi.json`.*

| ID | Screen | Type | Route | Phase | Built in |
|---|---|---|---|---|---|
| HOM-01 | Operations home | Page | `/` | C2 | stage 2 |
| HOM-02 | Phone operations | Page | `/` at < 900 px | C2 | stage 2 |
| HOM-03 | Activity feed | Page | `/activity` | P1 | stage 2 |
| TSK-01 | My tasks | Page | `/tasks` | C2 | stage 2 |
| TSK-02 | Task | Drawer | `/tasks?task=<id>` (and on any record) | C2 | stage 2 |
| TSK-03 | Playbooks | Page | `/settings/playbooks` | P1 | stage 2 |
| TSK-04 | Apply playbook | Dialog | from a shipment (`?apply=playbook`) | P1 | stage 2 |
| CAL-01 | Deadlines calendar | Page | `/calendar` | P1 | stage 2 |
| — | Notifications page | Page | `/notifications` | C2 | stage 2 (the bell drawer SH-05 is F0 shell's) |

i18n namespaces: `home` (HOM-*, CAL-01, notifications page), `tasks` (TSK-*). Screen id in a comment at the top of each screen component.

## Data layer (built in stage 1)

All under `lib/api/operations/` (owned by `fe/home`). Screens import hooks from `@/lib/api/operations/hooks` and pure logic from `@/lib/api/operations`.

| What | Interface | Adapters | Hooks | Logic |
|---|---|---|---|---|
| Operations home | `OperationsApi.summary` → `operations_summary` `GET /operations/summary?since=&limit=` | `operationsHttp` (typed client), `operationsMock` | `useOperationsSummary(q)` (refetch 60 s + live) | `cutoffViews`, `nextCutoff`, `cutoffTone`, `sortAtRisk`, `RISK_TONE`, `documentsReadyPct`, `moneyLines`, `ageingFor`, `receivablesState`, `recordHref` |
| Activity | `OperationsApi.activity` → `activity_feed` `GET /activity?subject_type=&subject_id=&cursor=&limit=` | both | `useActivity(q)` (cursor list) | `filterActivity` (kind, person/AI, date: client-side), `activityByDay`, `isAiEvent` |
| Tasks | `TasksApi` → `list_tasks`, `get_task`, `create_task`, `update_task`, `archive_task`, `restore_task`, `add_checklist_item`, `update_checklist_item`, `remove_checklist_item` | `tasksHttp`, `tasksMock` (the `/tasks` contract F0's `lib/api/tasks` uses; this mock store replaces F0's per-record demo handlers so a record's TasksPanel and My tasks share one set of tasks) | `useTasks(q)`, `useTask(id)`, `useCreateTask`, `useUpdateTask` (optimistic, If-Match), `useToggleTaskDone`, `useBulkUpdateTasks`, `useArchiveTask`, `useRestoreTask`, `useAddChecklistItem`, `useUpdateChecklistItem` (optimistic), `useRemoveChecklistItem` | `taskQuery(scope)`, `matchesTaskQuery`, `dueBucket`, `groupByDue`, `groupByStatus`, `groupByRecord`, `applyTaskUpdate`, `taskUpdateRefusal`, `toggleDone`, `checklistProgress`, `bulkOutcome`, `PRIORITY_TONE` |
| Notifications page | `NotificationsApi` → `list_notifications` `GET /notifications?unread=`, `mark_notification_read`, `mark_all_notifications_read` | `notificationsHttp`; mock runs on F0 shell's `lib/api/notifications` store (bell and page share it) | `useNotificationsPage(unreadOnly)`, `useMarkNotificationRead`, `useMarkAllNotificationsRead` (both optimistic on the infinite lists) | `notificationsByDay`, `notificationHref`, `NOTIFICATION_TONE`, `markReadLocally`, `markAllReadLocally` |
| Calendar | `OperationsApi.calendar` → **`// MOCK: GET /calendar?from=&to=&kind=`** (not in openapi.json; API_PLAN "new") | both | `useCalendar({from,to,kinds})` | `monthRange`, `eventsByDay`, `CALENDAR_TONE`, `dayIn`, `zonedInstant` |
| Playbooks | `OperationsApi.listPlaybooks/createPlaybook/updatePlaybook/archivePlaybook/applyPlaybook` → **`// MOCK:`** `GET/POST /playbooks`, `PATCH/DELETE /playbooks/{id}`, `POST /shipments/{id}/playbooks/{pid}/apply` | both | `usePlaybooks`, `useCreatePlaybook`, `useUpdatePlaybook`, `useArchivePlaybook`, `useApplyPlaybook` | `planPlaybook` (TSK-04 preview), `sortSteps`, `stepIssues` |
| Live updates | `registerHomeStream()` (called on import) adds to F0's stream registry | — | — | `HOME_STREAM_RULES`, `homeKeysForEvent` |
| Money | — | — | — | `decAdd/decSub/decSum/decCmp/decRound/decNormalize` (BigInt, exact) |

Mock-mode rules (mirroring `app/services/task_service.py`, `operations_service.py`): writes to tasks need `If-Match` (428 without, 412 stale with `current_version`), archived task → 409 `subject_archived`, reminder in the past → 400, assignee must be a member who can read trade → 400, checklist ≤ 100 items, closing (`done`/`cancelled`) stamps `completed_at` and clears `remind_at`, restore only what is archived (400), `include_archived` needs `records:archived` (403). Summary hides receivable amounts without `finance:read` (`amounts_visible: false`, `amount: null`). Who "I" am, my permissions and AI switches come from F0's demo sign-in (`lib/auth/demo`, `lib/permissions-map`, mock `/ai/features`); tests override with `mockSession.configure()`.

Query keys: `opKey(operationId, init)` → `["operations"|"activity"|"tasks"|"notifications", operationId, params]`; MOCK endpoints use `["calendar", …]`, `["playbooks", …]`. Live events: `task.*`/`shipment.task_*` → tasks, operations, calendar; `shipment.*` → operations, calendar; `approval.*` → operations; `payment.*`/`invoice.*` → operations; `*` → activity.

---

## HOM-01 Operations home (`/`)

**Purpose.** The first screen of the day: what will miss a cut-off, what's stuck and why, what's waiting for me, where the money is. Every tile is a door into the screen that fixes it. Replaces `components/operations/*` (legacy data in `lib/api/operations/legacy`).

**Layout (desktop ≥ 900 px; canvas board `Main`).** PageHeader: "Operations" + date line in the workspace time zone + greeting ("Good morning, Asha") + actions *Import from Excel* (P-data) and *New shipment*. Then:
1. **Hero strip** (3 columns at ≥ 1280, 2 at 900–1279):
   - *Overnight*: "46 tasks done overnight · 5 decisions need you · Review" — `overnight.total`, `overnight.by_automation[]` (name + count, AI mark), `decisions.count` → `/approvals`; `decisions.oldest_at` as "oldest 7 h".
   - *Next hard cut-off*: live countdown `nextCutoff(next_cutoffs)` (ticks every second via `useNow`), label, ref chip → `/shipments/{shipment_id}`, then the next 3 cut-offs list with `cutoffTone`.
   - *Documents ready to ship*: ring = `documentsReadyPct(documents)`; lines: `mismatches` blocking, `awaited` from others, `in_review`, `ready` verified; "Review mismatches →" → `/documents?filter=mismatch`.
2. **Money in motion** (finance tile): per-currency `moneyLines(receivables.outstanding)` and `overdue` (never converted on the client; base-currency equivalent only if F0 `lib/format` base equivalents are on), `overdue_invoices`, `reminders_waiting` (→ approvals), `realisation_open` (pack-dependent label, see Global). `receivablesState` = `counts_only` → amounts read "Hidden for your role" with counts; `unavailable` → `receivables.message`.
3. **At risk** list: `sortAtRisk(at_risk.shipments)`: ref, `risk_label` (tone `RISK_TONE`), `reason`, ETD, the four track pips (`tracks.ops/documents/money/regulatory` state + label). Row → shipment. Header count = `at_risk.count`.
4. **My tasks due** block: `useTasks({assignee:"me", open:true, due_before: end of tomorrow})`, grouped `groupByDue` (overdue, today, tomorrow), max 6, "All tasks →" `/tasks`. Checkbox completes (`useToggleTaskDone`).
5. **Shipments by phase**: `phases[]` as a compact bar (count per phase) → `/shipments?phase=`.
6. **AI at work** (only when AI is on): `ai_feed` lines with the AI mark and relative time; live line from F0 stream when present; "AI activity →".
7. **Recent activity** (people + AI): `useActivity({limit: 8})` → "All activity" `/activity`.

**Interactions.** Every number is a link. `R` refreshes. Hero countdown turns warn < 72 h and block < 24 h. Live updates (SSE) refresh tiles with no reload; a new cut-off inside 24 h raises an attention toast (F0 registry, stage 2 with i18n text).

**States.** Skeleton per tile (matching shapes); empty states per tile ("No cut-offs in the next 7 days", "Nothing at risk"); error per tile with retry (one failing tile doesn't blank the page); offline banner from F0; AI off → hide "AI at work" and AI marks, overnight shows people's work only; permission-hidden money tile; first-run (no shipments) → onboarding nudge ("Add your first shipment" / "Import from Excel").

**Roles.** `trade:read` to see the page (403 → F0 NoAccess). Money amounts need `finance:read` (server withholds; UI says "Hidden for your role"). Viewer: no complete-task checkbox (needs `trade:write`).

**AI twin.** Manual twin is the page itself; AI adds the overnight summary, AI feed and the Purser suggested prompts ("What could miss the vessel?") in the assist panel.

**Global / packs.** Times in the workspace zone; cut-offs also show the port's zone on hover ("18:00 Kolkata · 13:30 Hamburg"). Money per currency, never summed across currencies. "Realisation open" is the India pack's term; label comes from the pack (other packs hide it when 0/unsupported). Greeting/date via `lib/format`.

**Acceptance.** (1) Cut-off countdown ticks and matches `next_cutoffs[0]`. (2) Completing a due task from the home removes it at once and survives reload. (3) A role without `finance:read` sees counts with "Hidden for your role", no amounts. (4) AI off: no AI marks, no AI feed. (5) Each tile links to its screen. (6) Axe clean; keyboard reaches every tile link in order.

## HOM-02 Phone operations (`/` < 900 px; canvas `PhoneOperations`)

Same data as HOM-01, stacked: greeting → countdown card → "5 decisions need you" (sticky approval CTA) → at-risk cards → my tasks due (swipe right = complete, with undo toast) → documents ring → money (finance only) → AI at work (collapsed). Bottom tabs from F0. Touch targets ≥ 44 px; no horizontal scroll at 360/390/430. **Acceptance:** at 390 px all tiles render as cards, task swipe completes with undo, no horizontal scroll.

## HOM-03 Activity feed (`/activity`)

**Purpose.** Everything that happened, filterable. **Layout.** ListPage (F0 patterns): filter bar with record type (multi), person (members + "AI" + "System"), date range; day headers (`activityByDay`), each row: actor avatar or AI mark, `line`, record chip (`recordHref(subject_type, subject_id)`), relative time with absolute on hover. **Data.** `useActivity({subject_type?, subject_id?})`, `filterActivity` for person/date/kind on loaded pages (**gap**: `GET /activity` filters only by one record; person/date filters are client-side over loaded pages — noted for the backend). **States.** skeleton rows, empty ("Nothing happened in this range"), load more (cursor), live prepend on `*` events. **Roles.** `trade:read`. **AI.** AI rows carry the AI mark and link to the run (T module) when `payload.ai_run_id` exists. **Acceptance.** filter by "AI" shows only AI rows; new event appears within 2 s via SSE.

## TSK-01 My tasks (`/tasks`)

**Purpose.** My, team and overdue tasks across all records; plan the day; bulk complete or reassign.

**Layout.** PageHeader "My tasks" + count + *New task*. Tabs (URL `?scope=`): **Mine** `taskQuery("mine")` · **Team** `taskQuery("team")` · **Unassigned** · **Overdue** `taskQuery("overdue", now)` · **Done** (mine). View switch (URL `?view=`): **List** grouped by due (`groupByDue`, workspace zone) · **Board** by status (`groupByStatus`, columns open → in progress → waiting on someone else → blocked → done; drag = status change; any move is allowed by the backend, so no illegal drops) · **By record** (`groupByRecord`). Row: checkbox, title, record chip (`task.subject.label` → `recordHref`), priority dot (`PRIORITY_TONE`), due (relative + absolute; overdue in block tone), assignee avatar, checklist `2/3`, source mark (AI/timer/tracking). Bulk bar on multi-select: *Complete*, *Reassign…* (member picker), *Reschedule…* (date), *Set priority*, *Archive*.

**Data.** `useTasks(query)` (cursor, 100 per page), `useUpdateTask`, `useToggleTaskDone`, `useBulkUpdateTasks` → `{ok, failed}` → toast "3 completed · 1 couldn't (changed by someone else)", `useArchiveTask`. Members for filters/reassign from F0 (`list_members` / `useMe`).

**Interactions.** Keyboard: `J/K` move, `X` complete/reopen, `E` open drawer, `A` assign, `D` due date, `⌘Enter` save in drawer, `C` new task. Optimistic: a completed task leaves open lists at once, comes back on refusal (412 → F0 ConflictDialog: reload). Click row → TSK-02 drawer (`?task=<id>`).

**States.** skeleton list/board; empty per tab ("Nothing due. Tasks you create or are assigned land here."); error; archived (Done tab with "Show archived" needs `records:archived`); permission: viewer sees read-only (no checkbox/bulk); conflict 412 handled per row.

**Roles.** `trade:read` to view tasks on records you can see (backend filters by readable record kinds). `trade:write` to change. Archived view: `records:archived`.

**AI twin.** "Suggest my day" (P1/T) orders tasks; AI-created tasks (`source: ai`) show the AI mark and "Created by Follow-ups"; manual creation always available.

**Global.** Due dates by the workspace's calendar day and week (Monday start; pack/workspace first-day-of-week when F0 exposes it); times shown in the user's zone with the zone named.

**Acceptance.** (1) Complete from list: leaves "Mine", appears in "Done". (2) Bulk complete 3 with one stale → toast reports 1 failure and that row stays. (3) Board drag to "Blocked" persists. (4) Phone: cards, swipe complete, sticky *New task*. (5) Keyboard-only: J/K/X/E path completes a task.

## TSK-02 Task drawer

**Purpose.** Read and edit one task. **Layout.** Drawer (sheet full-screen on phone): title (inline edit), record chip, status segmented control (`STATUS` list; reopen from done), priority, assignee picker (members who can read trade), due date-time, reminder (must be future), detail (multiline), checklist (add, tick, reorder by drag, remove; `checklistProgress`), comments (F0 W-08), History (W-06 `audit` on `task`). Footer: *Complete* / *Reopen*, more menu: *Archive* (→ restore banner when archived). **Data.** `useTask(id)`, `useUpdateTask`, `useAddChecklistItem`, `useUpdateChecklistItem` (optimistic tick), `useRemoveChecklistItem`, `useArchiveTask`, `useRestoreTask`; refusal pre-check `taskUpdateRefusal`. **States.** loading skeleton; 404 → "This task doesn't exist or was removed"; archived → banner + read-only + *Restore* (owners/admins); 412 → ConflictDialog (DiffView); 400 reminder in past inline under the field. **Create.** Same drawer in create mode from TSK-01 and from any record's Tasks tab: `useCreateTask` with `subject_type/subject_id`, checklist lines, Idempotency-Key per create. **Acceptance.** checklist tick updates "2/3" instantly; archiving shows the banner; reminder in the past shows the field error without a request.

## TSK-03 Playbooks (`/settings/playbooks`) — P1, MOCK endpoints

**Purpose.** Task templates with relative due dates (e.g. "ETD − 7 days: VGM"). **Layout.** Settings list of playbooks (name, applies to, step count, updated) + *New playbook*; editor page/drawer: name, description, applies to, steps table (title, anchor select: booking confirmed / SI / VGM / CY cut-off / ETD / ETA / delivered, offset days ±365, hour 0–23, priority, assignee: unassigned / shipment owner / member, checklist lines). A timeline preview orders steps (`sortSteps`). **Data.** `usePlaybooks`, `useCreatePlaybook`, `useUpdatePlaybook` (If-Match), `useArchivePlaybook`; validation `stepIssues` before save; mock enforces unique name (409 `name_taken`), ≥ 1 step, `settings:manage`. **Roles.** `settings:manage`. **Acceptance.** a step with offset 400 shows an inline error; archived playbooks hidden unless "Show archived".

## TSK-04 Apply playbook (dialog on a shipment) — P1, MOCK endpoint

**Purpose.** Pick a playbook and preview the tasks it creates. **Layout.** Dialog: playbook select → preview table from `planPlaybook(steps, shipmentDates, {timeZone, ownerId})`: title, due (or "When ETD is known" for `unresolved_anchor`), "already past" warning (`in_past`), assignee, checklist count. *Create N tasks*. **Data.** shipment dates from the shipment record (H module's hook), `useApplyPlaybook` → `{created, skipped}`; toast "6 tasks added · 1 waits for ETA". Re-applying skips steps already applied. **Acceptance.** steps with unknown anchors are listed as skipped; tasks appear on the shipment's Tasks tab and in TSK-01.

## CAL-01 Deadlines calendar (`/calendar`) — P1, MOCK endpoint

**Purpose.** Cut-offs, ETD/ETA, LC expiry and presentation, payment and realisation due, licence and certificate expiry, task due dates in one calendar. **Layout.** Month grid (Monday first, `monthRange`) with a list/agenda toggle (agenda default on phone); kind filter chips (`CALENDAR_TONE` dot per kind); a day cell shows up to 3 chips + "+n"; clicking opens a day popover with every event (label, ref chip → `recordHref`, detail, time in the workspace zone and the port zone when `time_zone` is set). Date-only deadlines (expiries) sit on their date regardless of zone (`eventsByDay`). Past events dimmed; `done` ones struck through. **Data.** `useCalendar({from,to,kinds})` with `from/to` from `monthRange`; prev/next month in the URL (`?month=2026-12`). **Gap.** `GET /calendar` doesn't exist (API_PLAN: new; only `/shipments/calendar` covers shipments). The http adapter calls `/calendar` and is marked `// MOCK:`. **Acceptance.** filter to "Cut-offs" shows only cut-offs; month navigation keeps the filter; agenda on phone.

## Notifications page (`/notifications`)

**Purpose.** The full history behind the bell (SH-05 drawer is F0 shell's). **Layout.** ListPage: tabs *All* / *Unread* (count `first.unread_count`), *Mark all read*; day headers (`notificationsByDay`, workspace zone); row: kind icon/tone (`NOTIFICATION_TONE`), title, body, relative time, unread dot; click marks read and opens `notificationHref` (approvals → `/approvals?id=`). Link to notification preferences (`/settings/profile`, F0). **Data.** `useNotificationsPage(unread)`, `useMarkNotificationRead`, `useMarkAllNotificationsRead` (optimistic; the bell's count follows via invalidation). **States.** empty ("You're all caught up"), loading, error, live prepend on `notification.created`. **Acceptance.** mark all read zeroes the bell and the page instantly; a new notification appears live.

## Definition of done (all C screens)

Plan §12: tokens and primitives only; every string in `home`/`tasks` catalogues; all states (loading, empty, error, archived, permission-hidden, cost-hidden where money shows, 412, AI off, offline); responsive matrix 360 → 3840 (PARALLEL_BUILD); keyboard complete; axe clean; screen id comment; unit tests for logic (done in stage 1: `lib/api/operations/__tests__`); one Playwright spec `tests/e2e/home.spec.ts` covering HOM-01 tiles, TSK-01 complete/bulk/drawer, notifications mark-all, calendar filter, at desktop and phone.

## Built (stage 2) and how other modules link in

| Screen | File | Entry by URL |
|---|---|---|
| HOM-01/02 | `components/operations/home-screen.tsx` | `/` |
| HOM-03 | `components/operations/activity-screen.tsx` | `/activity` (`qf=ai`, filters in the URL) |
| TSK-01 | `components/tasks/tasks-screen.tsx` | `/tasks?scope=mine\|team\|unassigned\|overdue\|done`, `v=board` |
| TSK-02 | `components/tasks/task-drawer.tsx` | `/tasks?task=<id>` (also `?id=`, the shell's subject link); create: `/tasks?new=1&subject_type=<type>&subject_id=<id>[&title=]` |
| TSK-03 | `components/tasks/playbooks-screen.tsx` | `/settings/playbooks[?playbook=<id>\|new]` |
| TSK-04 | `components/tasks/apply-playbook-dialog.tsx` | `/tasks?apply=playbook&shipment=<shipment id>` (the shipment page links here) |
| CAL-01 | `components/operations/calendar-screen.tsx` | `/calendar?month=YYYY-MM&kind=cutoff,etd&view=month\|agenda&day=` |
| Notifications | `components/operations/notifications-screen.tsx` | `/notifications[?tab=unread]` |

Added in stage 2: `OperationsApi.shipmentPlan` (`GET /shipments/{id}`: booking dates and owner for the TSK-04 preview), `useWorkspacePeople`, `useMeId`, `useShipmentPlan`. The tasks mock now also serves F0's `/tasks` operations (one store for a record's TasksPanel and My tasks). Attention toasts (`components/operations/attention.ts`): `inbox.thread_held`, `task.reminder_due` (for me), `inbox.commitment_overdue`, while Home, Tasks or Inbox is open.

## Completion audit (2 Dec 2026)

Every C and N screen id is implemented (no stubs). Checked in mock mode at 390, 768, 1024, 1440, 1920 and 2560 in light and dark (228 screenshots, no horizontal scroll, no console errors) and as a viewer with AI off. Fixes from the audit: the home tasks tile groups by Overdue / Today / Tomorrow and offers *New task*; *New shipment* / *Import* only for roles with `trade:write`; task rows get due-date and priority columns from 1280 px and the owner's name from 1536 px; keyboard hints render as key caps (read-only roles see only the keys they can use); dialogs no longer nest two footers; TSK-04 picks a playbook from cards; calendar grid no longer stretches to the rail's height and shows refs from 1600 px; party names aren't set in mono. Specs: `tests/e2e/home.spec.ts` (acceptance flows) and `tests/e2e/inbox.spec.ts` (channel filter, full message, filing, assign, log a call, viewer, template archive, task create, notification open); the pre-rework `operations.spec.ts` is gone with the screen it tested.
