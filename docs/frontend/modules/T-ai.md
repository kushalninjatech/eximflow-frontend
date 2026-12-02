# T · AI layer and agentic surfaces (AI-02 … AI-07, AI-10 … AI-13)

*2 Dec 2026 · branch `fe/ai-ops` · owner: the ai-ops build agent. Build checklist for stage 2 (screens). Plan: `docs/FRONTEND_PLAN.md` §6.1–6.8, §6.10. Backend: ADR 0026 (approvals and autonomy), ADR 0210 (agentic architecture), `docs/plans/AI-agentic.md` (AG1–AG6), `app/core/autonomy.py`, `app/core/approval_constants.py`.*

Out of scope here (other owners): Purser (AI-01, `purser` namespace), rule suggestions (AI-08, rule packs), "Draft with AI" (AI-09, `components/ai` + every editor), AI switches page (SET-01, settings), usage/allowances (AI-14), WhatsApp link (AI-15), connected apps (AI-16), automated contact endpoints (AI-17).

---

## 0. What every screen in this group shares

**The data layer is done** (stage 1). Screens import hooks only:

| Domain | Import | What it covers |
|---|---|---|
| Approvals 2.0 | `@/lib/api/approvals` · logic `@/lib/api/approvals/logic` | queue, detail, approve/edit/reject, batch, undo, report wrong, limits |
| Automations | `@/lib/api/automations` | automations, stats, pause one / pause all |
| Autonomy | `@/lib/api/autonomy` · logic `@/lib/api/autonomy/logic` · vocabulary `@/lib/api/autonomy/catalogue` | policy writes, earned-autonomy proposals, gates and readiness, accuracy and shadow samples, AI limits, the matrix, the never list |
| Desks | `@/lib/api/desks` | desks, cases (plans), turns, pause/resume/run now, off/shadow/on, next steps |
| AI runs | `@/lib/api/ai-runs` | runs list, run detail, a record's AI activity feed |
| Memory | `@/lib/api/memory` · logic `@/lib/api/memory/logic` | learned facts to confirm or reject |

**The legacy screens** (`components/approvals`, `components/automations`) still run on `lib/api/approvals/legacy` and `lib/api/automations/legacy` and keep compiling. Stage 2 replaces them, then deletes `legacy/` and points the two outside callers of `lib/api/approvals/mock-state` (nav counts in `lib/api/me`, correction requests in `lib/api/documents`) at the new mock (`proposeMock`, `listApprovals`). The board view's "assign" (`POST /approvals/{id}/assign`) is legacy only: not in the contract and not in plan §6.4, so Approvals 2.0 drops it.

**AI off (hard rule 12).** Every surface here checks `useAiEnabled()` (workspace) and `useAiFeature(key)` (per automation). Workspace AI off: the nav group "AI" disappears (shell does this), `/ai/*` and `/automations` render the AI-off state (`ai.off.*`) with the manual way, `/approvals` still lists decisions people must make (approvals exist for person-sent messages too) but hides "Allow similar", AI badges and desk grouping. A paused automation shows "Paused" with `manual` from `GET /ai/features`. A desk `off` keeps its cases readable and its Next steps checklist working (`ai_planning: false`).

**Visual language (§6.1).** `AiMark` + "AI" on anything AI produced; `Confidence` ("97% confident"); below threshold → warn tone and "Check this" (`ai.memory.lowConfidence`). "Why?" → `ExplainPopover` with `reasoningOf(a.reasoning)` (trigger, reasoning, if approved, evidence). Provenance (model, prompt version, run id) behind a disclosure, linking to the run (`/ai/activity/{run_id}`). Evidence (§6.2): `EvidenceLink` from `reasoning.evidence` / `run.evidence` — no evidence, no value.

**Copy.** Namespace `ai` (`messages/en/ai.json`): labels for every enum (actions, recipient classes, levels, statuses, route reasons, automation and desk names, risks, tabs, urgency, modes), approve verbs, refusals, undo/batch/swipe, desks, runs, accuracy, autonomy, memory. Never "agent"; desks are "Documentation desk" etc. The API also sends English `*_label` fields: use the catalogue by key, fall back to the server label for values the catalogue doesn't know.

**Permissions.** `approvals:decide` to approve/reject/undo (viewer can read only). Money actions: the approver's limit (`limitRefusal`, `useApprovalLimits`): own limit → role limit → owner only; payments ≥ the workspace payment threshold need the owner; same currency only. "Allow similar": owner/admin. `automations:manage` (owner/admin): policy levels, accept proposals, review samples, AI limits. `settings:manage`: pause/resume automations and desks (AI switches). `master:write`: confirm/reject facts. `trade:write`: pause/resume/run a desk plan. Hide actions a role can't take; the API refuses anyway (403 → `common.errors.forbidden`).

**Global.** Recipients, parties and money come from many countries (fixtures: DE, AE, BR, US, KE, VN, JP, PE, SG, IN). Money always `formatMoney`; times in the viewer's zone, with the port's zone for cut-offs (`formatInZones`). Message previews keep the language they'll be sent in (`messageOf(...).language`, e.g. pt-BR, de, es) with `dir="auto"`. Filings show the pack's name for the declaration (`packTerm`), never an India default. Logical CSS everywhere; swipe direction flips in RTL.

**States every screen implements:** loading (skeletons shaped like the cards/rows), empty, error (retry), permission-hidden, AI off, offline (stream state), conflict 412 (`ConflictDialog`), 409 refusals with the server's words, cost-hidden where money from supplier costs appears (freight quotes for roles without cost visibility: "Hidden for your role").

**Live updates.** Registered in each domain's `keys.ts`: `approval.*` refreshes approvals, desks, runs, automations and the record's activity; `desk.*` desks + runs; `autonomy_policy.*`, `automation.demoted` automations/proposals/accuracy; `memory.*` memory; `ai_feature.*` desks + AI switches. `approval.created` raises an attention toast ("New approval waiting for you"). Screens may add `useStreamEvent("approval.", …)` for a row pulse.

---

## 1. AI-02 Approvals — "Waiting for you" (`/approvals`) · Approvals 2.0

**Purpose.** One queue of everything AI (or a person's draft) proposes that needs a decision: what will happen, to whom, why, evidence, risk flags and the policy that routed it here (§6.4).

**Layout.** Desktop (canvas board 4): header "Waiting for you" + count + "N done automatically today" (from `useAutomations()` `stats.automatic` today, or the activity feed); tabs All · Deadline risk · Money · Decisions with server counts (`useApprovalQueue().counts`); toolbar: Group by desk | urgency (`groupQueue`), search (`matchesSearch`), "Approve N low-risk" (batch). Two panes from 1024 px: grouped list (left, 400 px) and the selected card (right, AI-03). Group headers: desk name + count + most-urgent dot (`QueueGroup.urgency`, `urgencyTone`). Rows: title, recipient + flag, subject ref, countdown (`formatCountdown(expires_at)`), risk chips (≤ 2 + "+N"), money. Phone: AI-05.

**Data.**
- `list_approvals` `GET /approvals?status=pending&tab=&automation=&cursor=&limit=` → `ApprovalPage` (`items`, `counts`, `next_cursor`) — `useApprovalQueue({ tab, automation })` (`.items`, `.counts`, `.loadMore()`).
- `get_approval` `GET /approvals/{approval_id}` — `useApproval(id)` (deep links, decided ones too).
- `approve` `POST /approvals/{approval_id}/approve` `ApproveRequest {edits?, allow_similar}` — `useApprove()` (optimistic: leaves every pending queue and the counts; If-Match = the version shown).
- `reject` `POST /approvals/{approval_id}/reject` `RejectRequest {reason}` — `useReject()`; reason codes (`ai.approvals.reasonCodes`) are kept client-side until AG1.3 adds `reason_code` (MOCK; not sent over http).
- `undo` `POST /outbox/{outbox_item_id}/undo` → `UndoResult` — `useUndoApproval()`.
- `get_approval_limits` `GET /settings/approval-limits` — `useApprovalLimits()` for the pre-check.
- MOCK `POST /outbox/{outbox_item_id}/report-wrong` (AG1.3) — `useReportWrong()`.
- Batch approve: no endpoint; `useBatchApprove()` approves each eligible item (`partitionBatch`) and returns per-item results.

**Interactions.**
- Keyboard (`useShortcuts` from the shell): J/K next/previous (`stepSelection`), A approve (⌘↵ too), E edit, R reject (focus reason), Esc close editor. After a decision select `nextAfterRemoval`.
- Approve → undo countdown on the card: "Sending in 0:28 · Undo" (`undoState(a, now)`, `formatClock`), then "Sent for you". Internal decisions (facts, rules, bank details: `undoSecondsFor` = 0) say "Done" at once. Undo after the window → toast `ai.approvals.undo.tooLate`.
- Edit (messages only, `editableFields`): subject/body/attachments; `changedEdits` so an untouched editor approves as-is (earned autonomy counts it). Validation `validateEdits`. Recipients are never editable ("Reject and draft again").
- "Allow similar to run on its own" checkbox: shown only when `allowSimilarPossible(a)` and role owner/admin; hint `ai.approvals.allowSimilarHint` with the recipient's short name.
- Batch: "Approve N low-risk items" → confirm dialog listing them; excluded reasons summarised (`ai.approvals.batch.excluded`); results toast.
- Reject (AI-04): reason (1–1,000) + optional reason code chips.
- Approve disabled with reason (`approveBlock`): decided, expired, permission, over limit / other currency / owner required, outbound-check findings ("Edit the message first").

**States.** Empty ("Nothing is waiting for you"), all tabs zero, expired items (grey, "Expired", not actionable), 409 "already decided" → reload card, 403 limit → keep card, show block, 409 `scan_blocked` → findings inline at the excerpt, 412 → conflict dialog.

**Roles.** Viewer: read-only (no buttons). Ops/sales: decide within limits. Finance: money within limit. Owner/admin: allow similar.

**AI twin / manual.** This is where the AI's work becomes a person's decision. With AI off it still lists person-routed approvals (e.g. Purser off, composer sends) and money decisions.

**Acceptance.**
1. Queue grouped by desk shows Documentation, Logistics, Collections, Sales, Other; by urgency starts with "Due now".
2. J/K moves selection; A approves the selected item; it leaves the list and the tab counts drop by one at once; "Sending in 0:30 · Undo"; Undo restores status "Undone".
3. Editing the Osaka reply to remove the link approves it as "Edited and approved"; approving unedited is blocked with the finding.
4. As `demo_ops`, the LC amendment (USD 184,500.00) shows "Above your approval limit" and no approve button; as `demo_finance` it approves.
5. Batch approves the 7 low-risk fixtures; the freight quote, bank change and payment stay.
6. Reject needs a reason; "A fact is wrong" on a reminder lowers that policy to "Always ask" (visible on /ai/autonomy).

## 2. AI-03 Approval detail (`/approvals?id=`) — the card / panel

**Layout.** `ApprovalCard` (components/ai) fed by `toCardModel(a, deskName, limit)`: title, source (desk or automation), recipient (name, flag, channel, contacts), "What started it" (`trigger`), "Why it's here" (`route_reason_label` + level badge `routedLevel`), "If you approve" (`if_approved`), preview (message `messageOf` / quotes `quotesOf` as a comparison table with the recommended one marked / decision fields from `payload`), evidence links, risk chips (`risksOf`, blocking first), confidence, money. Decided: status, who/when ("Approved by Priya Nair · 10:42"), `edit_diff` rendered with `wordDiff`, reject reason. Link to the run (`/ai/activity/{ai_run_id}`), the record (`subject_ref`), the desk case (`/ai/desks/cases/{desk_case_id}`).

**Data.** `useApproval(id)`; run via `useAiRun(a.ai_run_id)` (provenance disclosure).

**Acceptance.** Deep link to a decided approval shows its outcome; to an unknown id shows not-found inside the panel, the queue stays.

## 3. AI-04 Reject approval (dialog)

Reason textarea (required, ≤ 1,000), reason-code chips (optional, `REJECT_REASON_CODES`; the first four are critical: explain "This lowers similar actions to Always ask"), "Reject" (verb-first: "Reject suggestion"). Submit with ⌘↵. 422 → field error. Focus returns to the queue's next item.

## 4. AI-05 Phone approvals (`/approvals` at < 900 px)

Stacked cards, one per screen width, bottom-sticky "Approve" (≥ 44 px). Swipe right to approve (`swipeAction(a, limit)`): `approve` → immediate, undo toast; `confirm` → bottom sheet "Approve this? It has something to check." with the risks; `open` → swipe disabled, tap opens the card (needs edit, over limit, bank details, deleting data: tier C is web-only with step-up, ADR 0210 §7). Swipe left = skip (next card), never reject. Tabs become a segmented control; group headers sticky. Web push is the shell's (service worker); a pushed approval deep-links to `/approvals?id=`.

**Acceptance.** At 390 px no horizontal scroll; swipe on a low-risk reminder approves with undo; swipe on the freight quote asks first; swipe on the Osaka reply is disabled with the reason.

## 5. AI-06 Automations (`/automations`)

**Purpose.** Each automation, its stats and approval level; pause; per-action policies (canvas board 7: "Choose what runs on its own and what waits for you").

**Layout.** Header + "Pause all automations" (owner/admin, `usePauseAll`). KPI strip (`automationsSummary`): today, waiting, done automatically, accuracy (decision-weighted, exact), paused. Cards grouped by desk (`byDesk`): name, desk, status (on/paused with `pausedReason`), Today · Accuracy · Approved as-is (`automationViews` percents), "Before it acts" level segmented control (Always ask · Ask if unsure · Act, then tell me) per policy row (action × recipient class), conditions summary (channels, parties, amount cap), earned-autonomy proposal inline (`policy.suggestion.message` → "Apply"/"Not now"), demoted note. "Readiness" link per row opens AI-13 drawer. Learned facts panel (AI-07) at the side ("N things learned this week").

**Data.**
- `list_automations` `GET /automations` → `AutomationRead[]` — `useAutomations()` / `useAutomationViews()` (joined with `list_ai_features`).
- `put_policy` `PUT /automations/{key}/policy` `PolicyWrite` — `useSetPolicy()` (optimistic on the list; body from `toPolicyWrite(policy, { level })` so threshold/conditions are kept).
- `list_autonomy_suggestions` `GET /automations/suggestions` — `useAutonomySuggestions()`, `useAcceptSuggestion()`.
- `set_ai_feature` `PUT /ai/features/{key}` (pause/resume one) and `PUT /ai/features/all` (pause all) — `usePauseAutomation()`, `usePauseAll()`.

**Rules surfaced.** Levels above "Always ask" are refused for never-automatic actions and sensitive classes (400 `policy_not_allowed`) and, from AG1.3, without gate evidence (409 `autonomy_gate_not_met`, `raiseRefusal` predicts it: show the gate's missing checks instead of an error). Raising is always a person's act; lowering always allowed.

**Acceptance.** Lowering "Reminders to forwarders" to Always ask updates the card at once; raising supplier reminders to "Act, then tell me" is refused with "27/50 samples"-style gate text; pausing Follow-ups turns the feature off everywhere (`useAiFeature("follow_ups")` false) and shows the manual way.

## 6. AI-07 Learned facts — memory review (panel on `/automations`, page `/ai/memory`)

**Purpose.** Facts, preferences and procedures the AI learned, awaiting confirmation (§6.10).

**Layout.** Groups by scope (`groupForReview`: party → product → lane → workspace → person), each with "N to check". Row: kind chip (`ai.memory.kinds`), text, confidence (+ "Check this" below 0.75, `isLowConfidence`), source (`ai.memory.sources`), provenance list (`provenanceOf`: "Learned from three similar edits in Approvals" with ref links), validity ("Valid until …", `expiresSoon`), conflict banner (`conflictsOf` → "Disagrees with what you confirmed before" with both texts side by side). Actions: Confirm / Reject with optional note. Filter: waiting / confirmed / rejected / expired; scope.

**Data.** `list_memory` `GET /memory?status=&scope=&scope_id=&needs_review=` — `useMemoryList(filters)` / `useMemoryReview()`; `get_memory`; `confirm_memory` / `reject_memory` `POST /memory/{id}/confirm|reject {note?}` — `useConfirmMemory()`, `useRejectMemory()` (optimistic; the fact leaves "to check" lists). Party names: `scope_label` in mock; in http resolve `scope_id` with the parties/products hooks. Deciding a fact settles its `confirm_memory` approval (and vice versa).

**Roles.** `master:write` to decide (`canDecide`); others read.

**Acceptance.** Confirming the Al Noor Sortex fact removes it from "to check" and closes its approval in the queue; deciding an already-decided fact shows the 409 text; finance sees no buttons.

## 7. Desks (`/ai/desks`, `/ai/desks/[desk]`) and AI-11 desk case view (`/ai/desks/cases/[caseId]`)

**Purpose.** Role-shaped AI workers (Documentation, Logistics, Collections, Sales; Compliance runs inside Documentation until the P1 compliance modules) and what each is doing (§6.5, ADR 0210 §4).

**Overview layout.** Four desk cards: name, mode (Off · Shadow mode · On, `ai.modes`/`modeHints`), open plans, waiting for you, scheduled, done in 7 days, accuracy with interval, spend this month vs budget, last turn. Header totals (`deskTotals`). Admin: mode switch (`useSetDeskMode`).

**Desk page.** Tabs or sections: Working on (cases: subject ref + label, plan progress bar `planProgress`, next wake, budget `budgetState`, paused by), Waiting for you (this desk's approvals: `useApprovalQueue()` filtered by `deskGroupOf(a) === desk`), What it did recently (`useDeskTurns(desk)` → `turnHeadline`), Autonomy (DESK_ACTIONS × recipient classes from the autonomy matrix, read-only with a link to /ai/autonomy), Accuracy (job `${desk}_desk` from `useAccuracy`), Pause/Resume of the desk = mode.

**Case view (AI-11).** Subject header with links (`case.links`), plan steps in `orderItems` order with state chips (`ai.desks.itemStates`), tone (`itemTone`), due countdown, "waits for …" (`unmetDependencies`), next action, attribution "Proposed by Logistics desk · approved by Priya" (`attribution`), the step's approval inline (mini card → AI-03). Turns timeline (`useCaseTurns`): trigger, selections, note, used model or not, cost, status (stale = "Re-planned: the record changed"). Actions: Pause / Resume (`usePauseCase`/`useResumeCase`, If-Match), Run now (`useWakeCase`; disabled with `wakeRefusal` text: desk off, paused, 12 turns today).

**Data (all MOCK until AG1.1/AG2; `lib/api/desks/types.ts` lists the paths).** `GET /desks`, `GET /desks/{desk}/turns`, `PUT /ai/features/{desk}_desk {mode}`, `GET /desk-cases`, `GET /desk-cases/{id}`, `GET /desk-cases/{id}/turns`, `POST /desk-cases/{id}/pause|resume|wake`.

**One writer.** Desks never write records; a step that changes a shipment is an approval ("apply record change") and shows as such. Never imply a desk sent something on its own unless the approval's route is `auto_with_undo`.

**Acceptance.** Approving the BL correction marks the EXP-0418 step done with "approved by Priya Nair"; Run now on a paused plan says "Resume it first"; switching Documentation off keeps plans readable and Run now says the desk is off; Sales in shadow mode shows "Would have …" turns.

## 8. AI-10 Next steps panel (shipment, invoice, enquiry record rail)

Owned here as a component (`components/ai-ops/next-steps`) that record pages mount in their right rail (`RecordPage` `rail.extra`). `useNextSteps("shipment" | "invoice" | "requirement", id)` (MOCK `GET /shipments/{id}/next-steps` etc.). With a desk planning: steps with states and the desk's mark; with desks off: the same list titled "Checklist" (`ai.desks.nextStepsManual`) — the manual twin.

## 9. AI activity feed and runs (`/ai/activity`, `/ai/activity/[runId]`)

**Activity feed (every record).** Registered by stage 2 into the shell's assist panel "AI activity" tab (`registerAssistTab({ id: "activity", … })` while a record is open) and the record page's rail (`rail.ai`). `useAiActivity(subjectType, subjectId)` → `toActivityItem` → `AiActivityItem` (components/ai): what AI read, checked, decided, proposed, drafted, did; outcome chips (pending/approved/edited/rejected/sent/undone), who decided, evidence, link to the approval (pending) or the run.

**Runs list.** Filters: desk, job (`jobOptions(desk)`), outcome (`RUN_OUTCOMES`), status, mode; `useAiRuns(filters)`; table (cards on phone): time, job, summary, subject, outcome (`outcomeTone`), cost, duration; totals bar (`runTotals`: count, exact USD cost, tokens, cache share). "Needs attention" quick filter (`needsAttention`).

**Run detail.** Header (job, desk, subject, outcome, status, mode), waterfall of steps (`timeline`), tools used, evidence, model calls (model, purpose: primary/fallback, tokens, cost, latency, errors), provenance (prompt id + version, trace id), output summary. Never raw prompts.

**Data (MOCK until the backend publishes run endpoints).** `GET /ai/runs`, `GET /ai/runs/{id}`, `GET /ai/activity?subject_type&subject_id`.

**Roles.** Everyone with `trade:read` sees activity on records they can see; cost columns only for `automations:manage` (owner/admin).

**Acceptance.** Approving an item updates its run's outcome to Approved and the record's activity feed without reload; filtering by Logistics shows only its runs; the deferred document check run shows the timed-out call.

## 10. AI-12 Accuracy and shadow mode (`/ai/accuracy`)

**Layout.** One row per job (automations and desks): mode, headline metric with interval (`MeasuredRate` → "96% (93–98%, 357 items)", `certainty` → "Early" under 30), precision on blocking findings (Document check), verdict mix bar (match / partial / miss / not needed / nobody acted), critical errors and last one, shadow window (started, ends at 60 days), 14-day trend sparkline. Drill-in: disagreement samples (`useShadowSamples(job, { verdict: "disagreements" })`): what AI would have done vs what staff did, per-field scores, critical badge, "Mark reviewed" with note (`useReviewSample`). "Change level" opens the readiness drawer for that job's policies (owners promote here, never automatically).

**Data (MOCK until AG1.2).** `GET /ai/accuracy`, `GET /ai/accuracy/{job}/samples`, `POST /ai/accuracy/samples/{id}/review`.

**Publishing rule (ADR 0210 §6).** Numbers are never shown as "published accuracy" unless `publishable(n, workspaces, days)`; synthetic numbers are labelled synthetic.

## 11. AI-13 Automation readiness (drawer from AI-06 / AI-12)

Per action × recipient class (`useReadiness(key)`): current level, gate checks (`evaluateGate`: samples x/y, lower bound vs need, critical errors, golden pass^5) with a progress ring, volume 30 d, approve-as-is / edit / reject rates with intervals, rejects by reason, undo count, shadow agreement, coverage, median minutes AI vs person, cost per item, recent examples. Level control limited to `highestAllowed(...)`; refusals explained (`ai.autonomy.refusals`). MOCK `GET /automations/{key}/readiness` (AG1.3).

## 12. Autonomy matrix and the never list (`/ai/autonomy`)

**Layout.** Matrix (`buildMatrix(automations, readiness)`): rows = action types, columns = recipient classes (`RECIPIENT_CLASSES`); each cell = level badge (`AutonomyBadge`), who set it and when ("Set by Asha Mehta 12 days ago"), lock (`cellLock`: Never automatic · Always asks · No gate yet), gate progress, proposal dot, demoted note. Scrolls inside its box below 1280 px; phone: list grouped by action. Permanent "Never automatic" panel (`neverAutomaticList()`: move money, change bank details, file with a government system, accept LC amendments, change buyer commitments, delete data, remember facts, add rules) with `ai.autonomy.neverHint`. Earned-autonomy proposals list (`useAutonomySuggestions`) with Apply (`useAcceptSuggestion`) / Not now. Workspace limits (`useAiSettings`/`useSaveAiSettings`, If-Match): daily automatic cap, anomaly hold, "told you" digest, desk case budget.

**Data.** `list_automations`, `put_policy`, `list_autonomy_suggestions` (contract); MOCK `GET /automations/{key}/readiness`, `GET|PUT /ai/settings`.

**Acceptance.** The never list is visible without scrolling on desktop; applying the "Reminders to brokers" proposal raises it to Ask if unsure; applying the supplier-reminders proposal is refused with the gate's missing samples and the proposal stays; a demoted cell shows "Lowered to Always ask after a mistake".

---

## 13. Routes

| Route | Screen | Nav |
|---|---|---|
| `/approvals` (`?id=`) | AI-02/03/04/05 | exists |
| `/automations` (`?key=` readiness drawer, `?panel=memory`) | AI-06, AI-07, AI-13 | exists |
| `/ai/desks`, `/ai/desks/[desk]`, `/ai/desks/cases/[caseId]` | desks, AI-11 | `/ai/desks` exists |
| `/ai/activity`, `/ai/activity/[runId]` | runs, run detail | `/ai/activity` exists |
| `/ai/accuracy` | AI-12 | add one line to `nav.ts` (additive) |
| `/ai/autonomy` | matrix + never list | add one line |
| `/ai/memory` | AI-07 full page | add one line |

## 14. Endpoints not in openapi.json (`// MOCK:` in the http adapters)

`GET /automations/{key}/readiness` · `GET /ai/accuracy` · `GET /ai/accuracy/{job}/samples` · `POST /ai/accuracy/samples/{id}/review` · `GET|PUT /ai/settings` · `POST /outbox/{id}/report-wrong` · `reason_code` on reject · `GET /desks` · `GET /desks/{desk}/turns` · `PUT /ai/features/{desk}_desk {mode}` · `GET /desk-cases` · `GET /desk-cases/{id}` · `GET /desk-cases/{id}/turns` · `POST /desk-cases/{id}/pause|resume|wake` · `GET /shipments|invoices|orders/requirements/{id}/next-steps` · `GET /ai/runs` · `GET /ai/runs/{id}` · `GET /ai/activity`. Fields on approvals that AG1 adds (`desk`, `desk_case_id`, `trigger_provenance`, `content_provenance`, `reject_reason_code`, `autonomy_policy_id`, `outbox_not_before`) are optional extensions (`ApprovalAgenticFields`).

**Backend gaps to raise.** (1) A person's approval is sent at once (`not_before=None`), so "Sending in 0:30 · Undo" can't be undone over http; the mock holds 30 s — ask for the same hold on person approvals. (2) `list_approvals` has no `subject_type/subject_id` or `desk` filter (record rails and desk pages filter client-side from the first page). (3) Approvals carry no `outbox_item.not_before`; the undo countdown needs it on `ApprovalRead`.

## 15. Tests (stage 2)

`tests/e2e/ai-ops.spec.ts`: the acceptance flows above at desktop and phone; keyboard path J/K/A/E/R; undo; batch; AI off (`ef_mock_ai=off`) hides AI surfaces and keeps manual paths; viewer role read-only; dark + RTL snapshot of the queue; axe on each route.

---

## 16. Stage 2 — what is built where

| Scope | Route | Implementation |
|---|---|---|
| AI-02 queue, AI-03 detail, AI-04 reject, batch, undo tray | `/approvals` (`?id=`, `?tab=`, `?group=urgency`, `?view=history`) | `components/ai-ops/approvals/approvals-screen.tsx`, `approval-detail.tsx`, `preview.tsx` (message + editor, quotes, decision fields, edit diff), `dialogs.tsx`, `queue-list.tsx` |
| AI-05 phone approvals (< 900 px) | `/approvals` | `components/ai-ops/approvals/phone-queue.tsx` (swipe toward the end approves; risky asks; tier C opens), detail in a full-screen drawer |
| AI-06 automations, AI-13 readiness | `/automations` (`?key=` opens readiness) | `components/ai-ops/automations/automations-screen.tsx`, `readiness.tsx` |
| AI-07 learned facts | panel on `/automations`, page `/ai/memory` | `components/ai-ops/memory/memory-review.tsx`, `memory-screen.tsx` |
| Desks overview and desk page | `/ai/desks`, `/ai/desks/[desk]` | `components/ai-ops/desks/desks-screen.tsx`, `desk-screen.tsx`, `parts.tsx` |
| AI-11 desk case view | `/ai/desks/cases/[caseId]` | `components/ai-ops/desks/case-screen.tsx` |
| AI-10 next steps (for record rails) | mounted by record pages | `components/ai-ops/next-steps.tsx` → `<NextStepsPanel subjectType="shipment" subjectId={id} />` in `rail.extra` |
| AI activity feed | assist panel "AI activity" tab on record routes; record rail | `components/ai-ops/activity/activity-feed.tsx` (`AiActivityFeed`, `useAiActivityTab`, `AiActivityAssist` mounted once in `app/(app)/layout.tsx`) |
| Runs list and run detail | `/ai/activity`, `/ai/activity/[runId]` | `components/ai-ops/activity/runs-screen.tsx`, `run-screen.tsx` |
| AI-12 accuracy and shadow mode | `/ai/accuracy` (`?job=` opens disagreements) | `components/ai-ops/accuracy/accuracy-screen.tsx` |
| Autonomy matrix, Never automatic, proposals, workspace limits | `/ai/autonomy` | `components/ai-ops/autonomy/autonomy-screen.tsx`, `never-list.tsx` |
| AI off (every surface) | — | `components/ai-ops/ai-off.tsx` |

Record pages mount the AI pieces like this (no import of this module's internals beyond these components):

```tsx
rail={{ ai: <AiActivityFeed subject={{ type: "shipment", id }} limit={6} />, extra: <NextStepsPanel subjectType="shipment" subjectId={id} /> }}
```

The legacy screens (`components/approvals`, `components/automations`) and `lib/api/automations/legacy` are gone. `components/approvals/use-hotkeys.ts` stays for Document review; `lib/api/approvals/legacy` stays behind `lib/api/approvals/mock-state.ts` for Document review's correction requests, which are also proposed into the Approvals 2.0 store with the same id.

---

## 17. Completion audit (2 Dec 2026)

Every screen in scope was opened at 390, 768, 1024, 1440, 1920 and 2560 px in light and dark (plus AI off), with no horizontal scroll and no console errors, and clicked through in mock mode: approve/undo, edit, reject with code, batch, history, phone swipe and drawer, automations level/pause, readiness, memory confirm/reject with note, desk mode, case pause/resume/run now, run filters, accuracy review, autonomy proposals and limits (412 path).

Fixed in the audit: dialog bodies had no padding (reject, batch, swipe confirm now use `DialogBody`); R focuses the reject reason (the native dialog focused Close); automations KPI strip balanced at every width with captions on each tile and numbers through `formatNumber`; desk cards show accuracy, spend and last run in one row; case rows keep full labels, with the next run beside the ref and plan meters in one aligned column; the case summary shows a progress meter and keeps chips beside the ref on phone; phone run filters sit behind a "Filters · n" toggle; run totals show placeholders while loading and the cache share through `formatPercent`; segmented filters and record refs never wrap mid-word on phone; the Never-automatic list sits beside the proposals with lock marks; accuracy rows use two columns on tablets and say plainly when a job has no shadow comparisons; the automations AI-off state names the manual way.

Still open (not this module's files): record pages (shipments, invoices, enquiries, parties) have not mounted `AiActivityFeed` / `NextStepsPanel` in their rails yet (§16 shows the one line); the assist panel's AI activity tab already covers every record route.
