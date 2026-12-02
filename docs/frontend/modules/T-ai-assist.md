# T · AI layer, assistant side (ai-assist)

*Group T, part 1 of 2 (ai-ops owns Approvals, desks, AI activity and runs, shadow mode and autonomy). 2 Dec 2026, stage 1 of 2: the data layer is built and tested; this file is the build checklist for the screens in stage 2.*

Read with: [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §6.1–6.3, §6.9, §6.10, §7, §10, §12 · [PARALLEL_BUILD.md](../../build/PARALLEL_BUILD.md) · [frontend-patterns.md](../../frontend-patterns.md), [patterns/core.md](../../patterns/core.md) (AI gates, live updates, errors), [patterns/ui.md](../../patterns/ui.md) (`components/ai`: AiMark, Evidence, Draft review, Suggestion), [patterns/shell.md](../../patterns/shell.md) (assist panel slots, ⌘K, shortcuts), [patterns/patterns.md](../../patterns/patterns.md) (list/record pages, ArchiveDialog, ConflictDialog). Backend: ADR 0058 (Purser), 0059 (taint), 0057 (exception planner), 0062 (skills and evals), 0080 (switches), 0210 §7–§10, §13 (voice, external systems, metering, regulatory watch, new switches).

| Id | Screen | Type | Route / host | Phase |
|---|---|---|---|---|
| AI-01 | Purser | Page | `/purser` (`?c=<conversation id>`, `?q=<question>` from ⌘K) | AI |
| AIA-01 | Purser tab of the assist panel | Panel | shell assist panel (⌘J), tab id `purser` | AI |
| AIA-02 | Voice notes | Page + drawer | `/ai/voice-notes` (`?id=` opens the note) | AI (AG3) |
| AIA-03 | Regulatory watch | Page + drawer | `/ai/regulatory-watch` (`?id=`, `?pack=`) | AI (AG6) |
| AIA-04 | External systems | Page (4 tabs) | `/settings/external-systems` (`?tab=clients\|partners\|assistants\|activity`) | AI (AG4) |
| AIA-05 | Skills and evals | Page + record | `/settings/ai/skills`, `/settings/ai/skills/[id]` | AI |
| AIA-06 | AI features and usage | Page | `/settings/ai` (switches) · `/settings/ai/usage` (meter) | AI |
| AIA-07 | Recovery plans (exception planner) | Page + drawer; panel | `/ai/recovery` (`?shipment=&id=`); `RecoveryPlanPanel` for the shipment's Tracking tab (SHP-03h, ship-core/ship-ops host it) | AI / P2 |

`AIA-*` ids are proposed here (the inventory lists only AI-01…AI-09; these are the plan's "new agentic screens"). ai-ops uses its own ids; none collide.

Ownership: `app/(app)/purser/**`, `app/(app)/ai/{voice-notes,regulatory-watch,recovery}/**`, `app/(app)/settings/{ai,external-systems}/**`, `components/purser/**`, `components/ai-assist/**`, `lib/api/{purser,voice-notes,regulatory-watch,external-systems,ai-admin,exception-planner}/**`, `messages/en/purser.json` (namespace `purser`), `tests/e2e/ai-assist*.spec.ts`.

Nav (additive lines in `components/shell/nav.ts`, stage 2): group `ai` gets `voiceNotes → /ai/voice-notes`, `regulatoryWatch → /ai/regulatory-watch`, `recovery → /ai/recovery`; group `settings` gets `aiFeatures → /settings/ai` (permission `automations:manage` to change, everyone reads), `externalSystems → /settings/external-systems` (`integrations:manage`).

---

## 0. Shared facts for every screen here

**Data hooks (stage 1, done).** Each domain's `index.ts` exports an interface, `http` and `mock` adapters (chosen per call by `getApiMode()`), pure logic and hooks. Contract operations go through `callOp`; endpoints missing from `openapi.json` call the path the ADR implies and carry `// MOCK:`. Mock mode is fully clickable: seeded data from many countries, mutations change in-memory state and emit the same live events the backend would.

**AI gates.** Every surface checks `useAiFeature(key)` (contract keys: `purser`, `memory`, `skills`) and shows its manual twin when off. Keys from ADR 0210 §13 not yet in the `AIFeature` enum (`voice_notes`, `external_agents`, `translation`) are mocked in `lib/api/ai-admin/mock-gates.ts` (`setMockExtendedFeature`); in http mode read them from `/ai/features` once the backend adds them. An `ai_disabled` error (409 `ai_feature_disabled`) anywhere → the manual-path state, never a toast.

**Errors.** Branch on `err.kind` / `err.code`:

| code (409 unless noted) | Where | Show |
|---|---|---|
| `ai_feature_disabled` (kind `ai_disabled`) | all | manual path + reason from `/ai/features` |
| `skill_not_active` (400) | Purser create/ask with a skill | "That skill has no active version" + link to the skill |
| `conversation_archived` | ask in an archived conversation | "Restore to ask again" |
| `name_taken`, `unknown_tools` (400), `unknown_suite` (400) | skills | field errors (`name`, `tool_allowlist`, `eval_suite_id`) |
| `eval_required`, `eval_stale`, `already_active`, `no_previous` | skills activate / rollback | inline under the version (`purser.skills.blocker.*`) |
| `shipment_closed`, `exception_closed`, `option_unknown` (400) | recovery plans | banner; disable Choose |
| `costs_hidden` (403) | recovery plans (options carry costs) | "Hidden for your role" in place of the plan |
| `already_decided`, `superseded`, `quote_unverified` | regulatory watch | inline under Approve (`purser.regwatch.blocked.*`) |
| `untrusted_source`, `already_decided`, `already_transcribed` | voice notes | inline |
| `has_dependents` | voice note archive (open tasks), partner disconnect (queued messages) | ArchiveDialog listing `err.dependents` |
| `grant_revoked`, `already_revoked`, `write_tool_never`, `already_connected`, `already_authorized` | external systems | inline |
| `already_verified`, `signature_invalid`, `domain_mismatch` | assistant endpoints | inline under Verify |
| `precondition_failed` (412) | every versioned write (choose option, transcript, pack decisions, grants, partner tools, endpoints) | ConflictDialog → reload |
| `validation` (422) | forms | `err.fieldErrors` on fields |

**Live updates.** Registered in the domains' hooks: `purser.message.completed` (history + conversation), `skill.*`, `ai_usage.*`, `voice_note.*`, `pack_update.*`, `external_system.*`, `shipment.exception*` (+ the default shipment rules). Purser's `purser.delta` / `purser.tool` frames are consumed by `useAsk` directly.

**Never-automatic rule.** Every outward effect here is a draft in Approvals: Purser drafts, recovery-plan messages, voice-note memories and replies. Copy says "waiting in Approvals", never "sent". Regulatory changes and AI switch changes are always a person's act; endpoint verification and outside-content scope are owner/admin acts on the web only (ADR 0210 §7 tier C).

**Global.** Sample data spans DE, AE, BR, KE, VN, US, AU, SG, NL, DK and IN. Dates render in the viewer's zone (`formatDateTime`), money through `formatMoney` with its own currency, usage quantities through `formatQuantity`; voice-note language shows as its BCP-47 display name (`Intl.DisplayNames`) with "Translated from …". RTL: transcripts in Arabic render `dir="auto"`; record chips and amounts stay LTR (`.mono`).

---

## AI-01 Purser (page) · AIA-01 Purser tab (assist panel)

**Purpose.** Ask about the company's own records; answers cite records as chips; drafts wait in Approvals or open as forms; Purser never sends, pays, files or deletes.

**Layout (page, ≥ 1280).** Three columns: history sidebar 280 px (search field, "New conversation", groups Today / Yesterday / Previous 7 days / Older, an "Archived" disclosure), thread (max 760 px, centred), and an optional right rail with the answer's **Sources** (citation chips grouped by type) and **Drafted for your approval**. Composer docked at the bottom (glass), with suggested prompts above it on an empty thread. 900–1279: history collapses to a sheet behind a button; right rail folds into each answer. Phone: history is its own screen (`/purser`), a conversation pushes full screen, composer sticky with safe-area inset; prompts are horizontally scrollable chips (inside their row, no page scroll).

**Panel (AIA-01).** Register `useAssistTab({ id: "purser", order: 10, ai: true, … })` from `components/ai-assist/purser-tab.tsx` (mounted by the AI-01 module through a client provider in the `(app)` tree — additive line, or the shell's default imports it; agree with F0 shell). 400 px: last conversation or a new one, the page's suggested prompts (`useSuggestedPrompts(pathname, recordRef)`), the same thread and composer in compact density, "Open in Purser" → `/purser?c=`. Record pages pass their reference (`EXP-0418`) through the shell context so prompts read "Where is EXP-0418 now?".

**Data.**

| Hook | Operation | Path |
|---|---|---|
| `useConversations(q)` | `list_conversations` | `GET /purser/conversations?cursor&limit` (title search is client-side over loaded pages: no `q` in the contract) |
| `useThread(id)` / `useConversation(id)` | `get_conversation` | `GET /purser/conversations/{conversation_id}` |
| `useMessages(id)` | `list_messages` | `GET /purser/conversations/{conversation_id}/messages` (older pages) |
| `useCreateConversation()` / `useStartConversation()` | `create_conversation` | `POST /purser/conversations` `{title?, skill?}` |
| `useAsk(id)` | `ask` | `POST /purser/conversations/{conversation_id}/messages` `{content}`; live `purser.tool`, `purser.delta`, then `purser.message.completed` on `/stream` |
| `useArchiveConversation()` | — | `// MOCK: POST /purser/conversations/{id}/archive` and `/restore` |
| `useSuggestedPrompts(path, ref)` | — | pure (`suggestedPrompts`) filtered by `/me` permissions |

View models (`toMessageView`): `segments` (text, citation chips with `href`, "(unverified reference)"), `citations`, `drafts` (`draftsOf`: kind, summary, opens `approval` → `/approvals?id=` or `form` → the drafted quotation/document), `tools`, `stopKey` (`purser.stopped.*`), `readUntrusted`.

**Interactions.** Enter asks, Shift+Enter new line, ⌘↵ from ⌘K asks Purser (`?q=` auto-asks once). While streaming: step line from the running tool ("Looking up cut-offs"), text streams token by token, Stop (stops showing; the stored answer appears when it lands — there is no cancel endpoint). Answer actions: Copy (`plainText`), each citation chip opens its record (⌘-click new tab), each draft card "Review in Approvals" / "Open draft". History: search, archive/restore (optimistic), keyboard ↑/↓ through history, `n` new conversation. Shortcuts registered with `useShortcut` so they appear in "?".

**States.** Loading (thread skeleton: 3 bubbles), empty conversation (prompts + rule line `purser.page.rule`), empty history, streaming, stopped (`stopped.*` with the reason), failed (retry ask), tool denied (quiet "Not available to your role" chip on the tool line), read outside content (`answer.readOutside` note), AI off (`page.aiOff` + "Open search"; the panel tab hides — the shell's `ai: true` does it), archived conversation (read-only, Restore), offline (composer disabled with the offline banner), 404 conversation (NotFound inside the shell).

**Roles.** Every member (`tenant:read`). Tools follow the role: drafts need `trade:write` (quotations, messages), `documents:write`, `settings:manage` (rules), `master:write` (memories); receivables need `finance:read`. Purser says so in the answer; the UI never hides the composer.

**AI twin.** Search (⌘K, `/search`) and the record pages; with Purser off nothing else changes.

**Acceptance.** Ask "What could miss the vessel this week?" → streamed answer with EXP-0421 and EXP-0418 chips that open the shipments; ask "Remind Al Noor about EXP-0421" → a draft card "Waiting in Approvals" linking to the approval; as `demo_viewer` "Which invoices are overdue?" → told it isn't available, no chips; "Draft a reply to the latest email from Al Noor" → outside-content note, no draft; AI off → manual path; phone 390 px: history ↔ thread navigation, composer reachable, no horizontal scroll; keyboard-only ask and open a chip; axe clean; dark + RTL (ar-XB) snapshot.

---

## AIA-02 Voice notes

**Purpose.** Owners and staff speak instead of typing; AI transcribes and reads back what it understood as suggestions (tasks, facts to confirm, notes on a record, reply drafts) that a person saves or rejects. Notes from parties are untrusted: shown for context, they go through the inbox and propose nothing here (ADR 0210 §7).

**Layout.** List page (patterns ListPage): columns Recorded (relative + absolute tooltip), By / From, Language, Length, Record (chip), Status (`voice.status.*` StatusLabel), Suggestions (`proposalProgress`: "2 of 3 decided"). Filters: origin, status, search (transcript, translation, suggestions). Drawer (`?id=`, `w-drawer-lg`): audio player with waveform-free scrubber, transcript with the playing segment highlighted (`segmentAt`), translation toggle, confidence warning (`transcriptTone`), "Typed by a person" tag; **Here is what Purser understood** (`readBack`) — one card per suggestion with kind, editable text, due date and assignee for tasks, the evidence span (click → seek audio), Save / Not this (reason optional); footer billing line ("0.9 min on your voice meter"). Record button (web: MediaRecorder; upload fallback) top right. Phone: cards; drawer is a full-screen sheet; record is a sticky bottom action.

**Data.** All `// MOCK:` (wave AG3): `GET /voice-notes`, `POST /voice-notes` (multipart: file, duration_seconds, language, subject_type, subject_id), `GET /voice-notes/{id}`, `PATCH /voice-notes/{id}` (transcript, If-Match), `POST /voice-notes/{id}/transcribe`, `POST /voice-notes/{id}/proposals/{proposal_id}/accept|reject`, `POST /voice-notes/{id}/archive|restore`. Hooks: `useVoiceNotes`, `useVoiceNote`, `useUploadVoiceNote`, `useTranscribeVoiceNote`, `useUpdateTranscript`, `useAcceptProposal`, `useRejectProposal`, `useArchiveVoiceNote`. Logic: `uploadProblem`, `billedMinutes`, `acceptBlocker`, `acceptOutcome`, `proposalProgress`, `readBack`, `segmentAt`, `archiveDependents`.

**States.** Uploading (progress), transcribing (skeleton lines + "Transcribing…"), to review, reviewed, failed (reason + "Type the note"), untrusted party note (note banner, no suggestion cards), archived (read-only + Restore), AI off (no transcribe button; "Type the note" editor is the twin), 412 on transcript save, 409 has_dependents on archive (open tasks listed), permission-hidden actions (viewer: read only).

**Roles.** Read `trade:read`; record, edit and decide `trade:write`; memories `master:write` (they still wait for confirmation in Approvals).

**Acceptance.** Upload a 61 s Spanish note → transcribed, translation shown, a task suggestion saved → task created (toast with link); a memory suggestion → "Waiting in Approvals"; reject with reason → note becomes Reviewed; AI off → typed transcript saved; party note shows no suggestions; archive a note with an open task → dialog listing it; phone and keyboard paths.

---

## AIA-03 Regulatory watch

**Purpose.** AI reads regulators' notices and proposes country-pack changes with verbatim, verified quotes and a diff; a person with settings access approves to apply (at the effective date) or rejects with a reason. AI never edits a pack.

**Layout.** Page with status tabs (To review · Approved · Applied · Rejected · Replaced, counts from `ProposalPage.counts`) and a pack filter (flags). Rows grouped by pack (`groupByPack`): target label, kind, the change inline (`diffValue`: "1.20% → 1.50% (+0.30, +25.0%)"), effective date with countdown (`effectiveState`, `daysUntilEffective`), impact ("Touches 2 open records"), status. Drawer: summary; **Diff** (numeric: from → to with delta; list: added/removed/kept rows; text: word diff with ins/del marks); **Sources** (regulator, title, locator, the quote with "Quote found in the source" ✓ or warn, retrieved time, link out); **Second reading** (agrees, or disagrees with its value and note); **Impact** (record chips, rule suggestions count → `/rule-packs`); decision footer: Approve & apply / Approve for <date> (override note field appears when the second reading disagrees), Reject (reason). "Watched sources" secondary tab: regulator, kind, schedule, last checked, last change, status. Phone: cards, drawer full screen, sticky decision bar.

**Data.** All `// MOCK:` (wave AG6): `GET /regulatory-watch/proposals?pack&status&cursor&limit` (with `counts`), `GET /regulatory-watch/proposals/{id}`, `POST …/{id}/approve {override_note?}` (If-Match), `POST …/{id}/reject {reason}` (If-Match), `GET /regulatory-watch/sources?pack`. The ADR's tenant-facing read is `GET /country-packs/{code}/updates`; confirm the final shape with the backend. Hooks: `usePackProposals`, `usePackProposal` (with `diff`), `useRegSources`, `useApprovePackUpdate`, `useRejectPackUpdate`. Logic: `diffValue`, `diffWords`, `approveBlocker`, `rejectProblem`, `statusAfterApproval`, `effectiveState`, `groupByPack`.

**States.** Empty ("checked daily"), loading, unverified quote (Approve disabled + reason), disagreement (override note required), superseded (link to the newer proposal), decided (who/when/note), 412, permission-hidden decision bar (non-settings roles read only).

**Acceptance.** Approve the BR document-list change → Approved for its date, list shows "+ Phytosanitary certificate"; IN realisation change requires an override note; EU change can't be approved (quote not verified); reject with reason; viewer sees no decision bar.

---

## AIA-04 External systems

**Purpose.** See and control every outside system connected to the workspace: customers' own AI clients using EximFlow's MCP server, partners' MCP servers EximFlow reads from, buyer/supplier assistants talking to us (A2A), and what they did.

**Layout.** Settings page with four tabs. **AI clients:** rows per grant (client, member + role, scopes as toggles `external.scopeName.*`, rate limit, calls in 30 days, last used, Revoke). Turning on "Read outside content" opens a confirm dialog with the acknowledgement checkbox (owner only). **Partner systems:** per partner card: party chip + country flag, server URL, status (`external.partnerStatus.*`), tools table (name, description, read/write, state `toolState`: Allowed / Changed since approval — paused / Not allowed / Write tool — never used by AI), Allow / Stop using per read tool, Connect a partner dialog (party picker limited to forwarders, suppliers, carriers, customs brokers; https URL with `partnerUrlProblem`), "Finish connecting" for pending consent, Disconnect. **Buyer and supplier assistants:** per endpoint: party, card URL and domain (match check), signature state, accepted skills, Verify / Reject (reason). **Activity:** log table with filters (system type, connector, status), summary strip (`summarizeLogs`: calls, failed %, p95 ms). Phone: cards per row; tables scroll inside their box.

**Data.** All `// MOCK:` (wave AG4): `GET /external-systems/mcp-grants`, `PATCH /external-systems/mcp-grants/{id}`, `POST …/{id}/revoke`; `GET /external-systems/partners`, `POST /external-systems/partners`, `POST …/{id}/authorize`, `PUT …/{id}/tools/{name}`, `POST …/{id}/disconnect`; `GET /external-systems/party-endpoints`, `POST …/{id}/verify`, `POST …/{id}/reject`; `GET /external-systems/logs`. Versioned writes send If-Match. Hooks: `useMcpGrants`, `useUpdateMcpGrant`, `useRevokeMcpGrant`, `usePartnerConnections`, `useConnectPartner`, `useAuthorizePartner`, `useSetPartnerTool`, `useDisconnectPartner`, `useAgentEndpoints`, `useVerifyEndpoint`, `useRejectEndpoint`, `useExternalLogs`. The existing Integrations page (SET-13, setup) stays the home of Composio/Tally; link across.

**States.** Empty per tab (what each connection is for, how to connect), revoked grants dimmed at the bottom, needs-review banner when a tool's schema changed, has_dependents on disconnect (queued messages), signature/domain failures inline, AI off (`external_agents`) → MCP and A2A tabs show "Off for this workspace" with the manual twin ("the web app; email or WhatsApp to the same party"), permission (needs `integrations:manage`; others see NoAccess).

**Acceptance.** Add "Read outside content" to the Ops client as owner (acknowledged) and fail as admin; re-approve Atlas's changed tool → status Connected; Allow on a write tool is not offered; disconnect Atlas → dialog lists 2 queued messages; verify Harbor Lane, fail Mekong (domain) and Sertão (signature); filter the log to errors.

---

## AIA-05 Skills and evals (admins)

**Purpose.** Versioned procedures that narrow and shape Purser (prompt, tool allow-list, examples), each gated by an eval suite: only a version that passed its suite for exactly its content can go live; roll back to the last passing version.

**Layout.** List: name, description, active version, gate of the newest version (`versionGate` → `purser.skills.gate.*`), updated. Record page: header (name, description, active vN, Roll back to vM from `rollbackTarget`), versions timeline (newest first) with status, eval status and score (`evalResultOf`), cases table (name, passed, detail), Run evals, Make active (disabled with `activateBlocker` text), compare two versions (`diffVersions`: prompt line diff, tools added/removed, suite change). New skill / New version form: name (pattern `SKILL_NAME`), description, prompt template (10–8000), tool allow-list picker from `PURSER_TOOLS` (tags for drafting tools and outside-content tools), eval suite select (`EVAL_SUITES`), examples (≤ 20). Phone: versions as cards, diff stacked.

**Data.** Contract: `list_skills` `GET /skills`, `get_skill` `GET /skills/{skill_id}`, `create_skill` `POST /skills`, `add_version` `POST /skills/{skill_id}/versions`, `evaluate_version` `POST /skills/{skill_id}/versions/{version_no}/evaluate`, `activate_version` `POST …/{version_no}/activate`, `rollback` `POST /skills/{skill_id}/rollback`. Hooks: `useSkills`, `useSkill`, `useCreateSkill`, `useAddSkillVersion`, `useEvaluateVersion`, `useActivateVersion` (optimistic, rolls back on refusal), `useRollbackSkill`. Purser conversations can start with a skill (`create_conversation {skill}`).

**States.** Running evals (button spinner; result replaces), failed cases highlighted, stale gate, no active version, AI off for `skills` (evals refused; list read-only), roles (read `trade:read`; change `automations:manage`).

**Acceptance.** Activate Gulf v2 → refused until evals run, then active with v1 retired; LC explainer shows "Changed since evals"; Freight comparison fails the safety case with its detail; roll back Owner brief to v1; create a skill with an unknown tool → field error.

---

## AIA-06 AI features and usage

**Purpose.** Owners and admins switch AI on/off for the workspace or per feature, each with its manual twin and the reason it's off; everyone sees what AI did this month against the plan; owners set what happens at 100% and the daily budget.

**Layout.** `/settings/ai`: workspace switch (big), then features grouped (`groupFeatures`: Reading and checking · Drafting and following up · Purser · Other), each row: name, description, "Without AI: <manual>", reason label when off, switch (disabled with `switchBlocker`). Banner when any meter ≥ 80%. `/settings/ai/usage`: month picker, meter tiles (quantity / allowance, percentage bar with tone `meterTone`, projection `projectMonthEnd`, overage), daily bars per meter (small multiples, see dataviz rules), total model cost (owners/admins; "Hidden for your role" otherwise), today's budget left (`budgetLeftToday`), not-billed list, behaviour radio (pause / continue) and daily budget field (`validateBudget`), Download CSV. Phone: tiles in one column; charts scale to width.

**Data.** Switches: contract `list_ai_features` `GET /ai/features`, `set_ai_feature` `PUT /ai/features/{key}` through F0 core's `useAiFeatures` / `useSetAiFeature` (re-exported from `lib/api/ai-admin`; SET-01's card in setup uses the same hooks). Usage: `// MOCK: GET /ai/usage?month`, `// MOCK: PUT /ai/usage/settings`, `// MOCK: GET /ai/usage/export?month&format=csv`. Hooks: `useAiUsage(month)` (`meters` views, `attention`, `totalCostUsd`), `useUpdateUsageSettings` (optimistic), `useUsageExportUrl`.

**States.** Deployment-off features (can't enable, reason), AI off for workspace (every feature shows why), paused at 100% (`paused` → banner "AI paused: manual ways keep working"), costs hidden, empty month (zeros, not blank), loading skeleton tiles.

**Acceptance.** Toggle Purser off → Purser nav item and panel tab disappear, `/purser` shows the manual path; meters at 80/100% tone correctly; budget validation; sales role sees quantities without cost.

---

## AIA-07 Recovery plans (exception planner)

**Purpose.** When a shipment's plan breaks (rolled container, missed cut-off, transshipment delay, ETA slip), compare 2–4 recovery options with cost, delay and buyer impact, then choose one: it becomes tasks, follow-up timers and drafted messages waiting in Approvals.

**Layout.** `/ai/recovery`: open exceptions across shipments first (shipment chip, buyer + flag, kind, summary, age, tone `exceptionTone`), resolved and dismissed below. Drawer / `RecoveryPlanPanel`: facts strip (planned vs current ETD/ETA, `slip`, booking number, next sailing), options as comparison cards side by side (≥ 1280) or stacked: title, detail, delay (`purser.exceptions.delay`), cost (`formatMoney`, or "No extra cost" / "Cost not known yet"), buyer impact label, new ETA and shift, messages to approve (recipient role, subject; previews expand), tasks, follow-ups; "Suggested" badge on `recommendedOption`; Choose this plan (confirm dialog listing what will be created). Re-plan (kind select + note) for operations. Resolved: chosen option, who/when, outcome links (approvals, tasks).

**Data.** Contract: `list_exceptions` `GET /shipments/{shipment_id}/exceptions`, `get_exception` `GET …/{exception_id}`, `plan_exception` `POST /shipments/{shipment_id}/exceptions/plan {kind, note?}`, `choose_option` `POST …/{exception_id}/choose {option}` (If-Match). Cross-shipment list: `// MOCK: GET /exceptions?status&cursor&limit`. Hooks: `useExceptions`, `useShipmentExceptions`, `useException` (with `options` views), `usePlanException`, `useChooseOption` (optimistic). Logic: `toOptionViews`, `compareOptions`, `recommendedOption`, `chooseBlocker`, `slip`, `outcomeOf`.

**States.** No open plans, costs hidden (403 → "Hidden for your role" instead of options), closed shipment (re-plan disabled), resolved/dismissed read-only, 412 on choose (someone re-planned → reload), AI off (the options are deterministic; only message wording uses AI — templates are the twin, the page still works).

**Roles.** Read `trade:read` + cost access (`finance:read` or `trade:write`); plan and choose `trade:write`.

**Acceptance.** EXP-0421 rolled container: four options, "Priority loading" suggested; choose "Rebook with Kestrel" → resolved with 2 approvals, 1 task, 2 follow-ups; viewer gets "Hidden for your role"; stale version → conflict dialog.

---

## Stage 2: what was built (2 Dec 2026)

| Id | Route | Screen component |
|---|---|---|
| AI-01 | `/purser` (`?c=`, `?c=new`, `?q=`) | `components/purser/purser-screen.tsx` (thread, message, composer, history, citation-chip, use-purser-chat) |
| AIA-01 | assist panel tab `purser` (mounted by `app/(app)/layout.tsx`) | `components/ai-assist/purser-tab.tsx` |
| AIA-02 | `/ai/voice-notes` (`?id=`) | `components/ai-assist/voice-notes/*` (list, drawer, player, record/upload dialog) |
| AIA-03 | `/ai/regulatory-watch` (`?status=&pack=&id=&view=sources`) | `components/ai-assist/regulatory-watch/*` |
| AIA-04 | `/settings/external-systems` (`?tab=`) | `components/ai-assist/external-systems/external-systems-screen.tsx` |
| AIA-05 | `/settings/ai/skills`, `/settings/ai/skills/[id]` | `components/ai-assist/skills/*` |
| AIA-06 | `/settings/ai`, `/settings/ai/usage` | `components/ai-assist/ai-settings/*` |
| AIA-07 | `/ai/recovery` (`?shipment=&id=`); `RecoveryPlanPanel` for SHP-03h | `components/ai-assist/recovery/*` |

Notes and deviations:
- Switching one feature off (e.g. Purser) doesn't remove its nav item: the shell hides AI items only when the workspace switch is off. The screen and the panel tab show the manual path instead.
- Changing AI switches needs `settings:manage` (the switch endpoint's rule); usage limits need `tenant:manage` (owners).
- The workspace switch calls `// MOCK: PUT /ai/workspace`; switches for `voice_notes`, `external_agents`, `translation` call `PUT /ai/features/{key}` outside the AIFeature enum (`// MOCK:`).
- Partner candidates (connect dialog) read `list_parties` in http mode; recovery "Plan recovery" lists shipments with `list_shipments`.
- The legacy pre-contract Purser module (`lib/api/purser/legacy`) and its old e2e spec (`tests/e2e/purser.spec.ts`) are deleted; `tests/e2e/ai-assist.spec.ts` covers the acceptance lines above at desktop and phone.

## Completion audit (2 Dec 2026)

Every id above was clicked through in mock mode at 390, 768, 1024, 1440, 1920 and 2560 px in light and dark, plus AI off and the viewer role, with no console errors and no horizontal scroll. Fixes from the audit:
- Purser: one "New conversation" per layout (sidebar from 1280 px, header below it, page header on the phone history screen); the rail's "never sends" note shows only once there are answers.
- Usage: record-month and container-month meters count each record once, so they show no daily bars or month-end projection; whole allowances print without ".0"; the daily budget reads "Hidden for your role" where costs are hidden; the month label goes through `lib/format`.
- Tab and pack rails (regulatory watch, external systems) keep the selected item in view on phones (`?tab=activity` deep links) and fade the edge that scrolls (`ScrollRail` in `components/ai-assist/shared.tsx`).
- Recovery: planner text says "7 days", not "day(s)"; option footers wrap item by item; "Plan recovery" opens the new plan in the drawer; the planned toast no longer reads a missing `{date}`; an AI-off note shows on the list.
- Regulatory watch: rejected and replaced proposals show their date without an "In force" countdown.
- Skills: only the instructions box is monospace (its label and hint use the UI face).
- Voice notes: the "tomorrow morning" task is due 09:00 the next day.
- e2e: runs at the tablet projects too (history drawer below 1280 px; panel and sidebar steps need the 900 px shell); new flows for connecting a partner, planning a recovery for a new shipment and the usage CSV.

## Stage-2 checklist

- [x] Screen id comment at the top of each screen component.
- [x] Every state above, both themes; RTL (ar-XB) checked on Purser.
- [x] 390, 768, 1024, 1440, 1920 and 2560 screenshots checked in both themes; no horizontal scroll in the e2e spec at every project.
- [x] Keyboard paths: ask and open a chip (AI-01), reject a suggestion (AIA-02), approve with note (AIA-03), revoke (AIA-04), run evals and activate (AIA-05), toggle a feature with Space (AIA-06), choose a plan with Enter (AIA-07).
- [x] `tests/e2e/ai-assist.spec.ts` covering the acceptance lines at desktop and phone, axe on each page.
- [x] `lib/api/purser/legacy` deleted.
