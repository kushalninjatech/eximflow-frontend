# N — Messages and inbox

*Module spec for screen group N (plan §10, §6.10 smart inbox), 2 Dec 2026. Owner: `fe/home`. Stage-2 build checklist. Read with [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §4–6, §12, the backend's `SCREEN_INVENTORY.md` (group N), `API_PLAN.md` (Messages, Inbox) and ADRs 0096 (a person sending is the approval), 0097 (templates, archived threads come back), 0108 (WhatsApp files).*

| ID | Screen | Type | Route | Phase | Built in |
|---|---|---|---|---|---|
| INB-01 | Inbox | Page | `/inbox` | C3 | stage 2 (rework of `components/inbox`) |
| INB-02 | Thread | Panel | `/inbox?thread=<id>` | C3 | stage 2 |
| INB-03 | Link thread | Dialog | from INB-02 | C3 | stage 2 |
| INB-04 | Reply (by hand) | Drawer | from INB-02 | C3 | stage 2 |
| INB-05 | Log call or meeting | Dialog | from INB-02 and party/record pages | P1 | stage 2 |
| INB-06 | AI summary and suggestions (smart inbox card) | Panel | in INB-02 | AI | stage 2 |
| MSG-01 | Composer | Drawer | from any record (Messages tab, "Email"/"WhatsApp" actions) | C3 | stage 2 |
| MSG-02 | Message templates | Page | `/settings/message-templates` | C3 | stage 2 |

i18n namespace: `inbox` (INB-*, MSG-*). Screen id in a comment at the top of each screen component.

## Data layer (built in stage 1)

| What | Interface (operationId → path) | Hooks | Logic |
|---|---|---|---|
| Threads | `InboxApi` (`lib/api/inbox`): `list_threads` `GET /inbox/threads?filter=&channel=&cursor=&limit=` · `get_thread` `GET /inbox/threads/{id}` · `update_thread` `PATCH /inbox/threads/{id}` (If-Match; `assigned_to`, `archived`, `read`) · `link_thread` `POST …/link` (exactly one of `shipment_id`, `order_id`, `ignore`) · `message_body` `GET /inbox/messages/{id}/body` · `save_message_attachment` `POST /inbox/messages/{id}/attachments/{aid}/save` · link targets: `list_shipments` `GET /shipments?q=` + `list_sales_orders` `GET /orders/sales-orders?q=` | `useInboxThreads({filter, channel})`, `useThread(id)`, `useMessageBody(id)`, `useUpdateThread` (optimistic across every cached list + detail; leaves lists it no longer matches), `useLinkThread` (optimistic), `useSaveAttachment`, `useLinkTargets(q)`; `patchThreadEverywhere` | `isArchived`, `isUnread`, `matchesFilter`, `applyThreadUpdate`, `applyLink`, `linkBodyError`, `toRowView`, `counterpart`, `topRisk`, `riskTone`, `sortRiskFlags`, `replySubject`, `whatsAppWindowOpen/ClosesAt`, `lastInboundAt`, `replyBlocker`, `draftBlocker` |
| Smart inbox (AI) | `thread_analysis` `GET /inbox/threads/{id}/analysis` (409 `ai_feature_disabled` when Smart inbox is off) · `draft_reply` `POST …/draft-reply {instruction}` → `ProposalOutcome` (approval, nothing sent) | `useThreadAnalysis(id, {enabled})`, `useDraftReply` | `smartCard` (verified vs unverified facts, low confidence < 0.75, sorted promises), `promiseView`, `sortPromises`, `confidentCandidate` (one-click link only when one candidate clearly wins), `openPromisesDue` |
| Manual reply | `reply_to_thread` `POST /inbox/threads/{id}/replies` (Idempotency-Key) → `OutboundMessageRead` | `useReplyToThread` | composer logic below |
| Messages | `MessagesApi` (`lib/api/messages`): `send_message` `POST /messages` · `undo` `POST /outbox/{id}/undo` · `list_communication_log` `GET /messages?subject_type=&subject_id=` · recipients `list_contacts` `GET /parties/{id}/contacts` · attachments `list_documents` `GET /documents?shipment_id=` | `useSendMessage` (one Idempotency-Key per message), `useUndoSend`, `useCommunicationLog(subject)`, `useRecipients(partyId)`, `useAttachmentOptions(subject)` | `composerIssues` (backend order), `blockingIssues`, `toMessageCreate`, `sortRecipients`, `statusAt`, `undoRemainingMs`, `canUndo`, `undoUntil`, `attachmentsTotal`; constants `MAX_ATTACHMENT_BYTES` 20 MiB, `MAX_ATTACHMENTS` 20, `WHATSAPP_CAPTION_MAX` 1024, `MAX_SCHEDULE_DAYS` 30, `UNDO_WINDOW_MS` 30 s, `WHATSAPP_MEDIA` |
| Templates | `list_message_templates`, `get_message_template`, `create_message_template`, `update_message_template` (If-Match), `archive_message_template` (If-Match), `list_merge_fields`, `render_message_template` | `useMessageTemplates(q)`, `useMessageTemplate(id)`, `useMergeFields`, `useRenderedTemplate(id, {subject_type, subject_id, contact_id})`, `useCreateMessageTemplate`, `useUpdateMessageTemplate`, `useArchiveMessageTemplate` (optimistic) | `MERGE_CATALOGUE`, `SUBJECT_GROUPS`, `renderTemplate` (live preview with `[missing: …]` markers), `usedFields`, `unknownFields`, `syntaxError`, `templateIssues`, `templatesFor`, `hasMissingMarker` |
| Interactions | `list_interactions` `GET /interactions?subject_type=&subject_id=` · `log_interaction` `POST /interactions` | `useInteractions(subject)`, `useLogInteraction` | — |

No `// MOCK:` endpoints in this group: everything is in openapi.json.

Mock-mode rules (mirroring `inbox_service.py`, `inbox_actions_service.py`, `inbox_ai_service.py`, `message_service.py`, `message_template_service.py`, `approval_service.py` undo): list filters as the repository (archived threads return when a newer message arrives); PATCH needs If-Match (428/412) and assignees who can read trade (422 `assignee_not_member`); link exactly one existing target (422 / 422 `link_target_missing`); analysis 404 until AI read the thread, 409 `ai_feature_disabled` when off; AI drafts refused for held threads and threads without a party or a reachable contact (409); manual replies 409 `no_party` / `no_recipient`, default contact = the party contact who wrote, subject "Re: …", reply marks the thread read; send checks recipients from master data (422 `recipient_not_found`, `recipient_no_address`), schedule (now < `send_at` ≤ 30 days), template channel and record kind (`wrong_subject`), missing merge fields (422 `missing_merge_fields` with `fields`), WhatsApp (one contact, no subject, one file, 24-hour window → 409 `whatsapp_window_closed` unless an approved template, file types/sizes, caption ≤ 1,024), attachments (archived/superseded 409, ≤ 20 MiB total), first contact (409 `first_contact_unconfirmed` with `contacts`, then `confirm_first_contact: true`); messages are queued with a 30 s undo window (or until `send_at`), then read as sent; undo only inside the window (409 after); risky or unstored attachments can't be filed (409 `attachment_risky` / `attachment_not_stored`). Templates: unique names (409 `name_taken`), unknown merge fields / syntax (422), WhatsApp templates have no subject, WhatsApp template name needs a language, archived templates can't be edited or used (409), `settings:manage` to change.

Live events (F0 registry + `HOME_STREAM_RULES`): `inbox.*` → inbox (threads, detail, analysis); `inbox.commitment_*` → also operations; `message.*`, `outbox.*` → messages, inbox; `message_template.*` → message-templates; `interaction.*` → interactions; `approval.*` → messages (drafts).

---

## INB-01 Inbox (`/inbox`)

**Purpose.** Every email and WhatsApp conversation with buyers, suppliers and forwarders, sorted into trades; what needs a person is obvious; fraud never slips through. Rework of the existing `components/inbox` (which runs on `lib/api/inbox/legacy` until stage 2 replaces it).

**Layout (desktop; canvas board `Inbox`).** Two panes: list (380 px) + thread (INB-02). Header "Inbox" + subline "All channels · 14 new · 11 auto-filed" (unread count from the *Unread* filter's first page; auto-filed from analysis when AI is on). Filter tabs (URL `?filter=`): **All** · **Needs linking** · **Risk** · **Mine** · **Unread** · **Archived**; channel switch (URL `?channel=`): All · Email · WhatsApp. Row (`toRowView`): channel icon, counterpart (`counterpart`, our domains from the workspace), relative time, subject (bold when unread), preview, chips: link state ("Needs linking" warn / linked record chip from `shipment_id`/`order_id`), risk chip (`topRisk` + `riskTone`, "Held" block tone when `held`), assignee avatar, message count.

**Interactions.** Click/Enter opens INB-02 (`?thread=`). Keyboard: `J/K` move, `E` archive (`useUpdateThread {archived:true}`), `U` toggle read, `A` assign (member picker), `L` link (INB-03), `R` reply (INB-04), `/` focus search (F0 search within inbox P1). Archive/unread/assign update every cached list instantly (thread leaves "Unread" when read, leaves "Mine" when reassigned) and roll back on refusal; a 412 refetches the thread and says "Someone changed this conversation — try again". Opening a thread does **not** mark it read automatically for the team; it marks read after 2 s visible (one `PATCH {read:true}`), as the backend's read state is shared by the team.

**States.** skeleton rows; empty per filter ("Nothing needs linking"); no inbox connected → empty state with "Connect Gmail, Outlook or WhatsApp" → `/integrations`; error; load more (cursor); live prepend on `inbox.message_received`; offline banner.

**Roles.** `trade:read` to see; `trade:write` for assign/archive/read/link; viewer read-only.

**AI twin.** With Smart inbox on: auto-filed counts, intent chips on rows (from analysis when cached), "Risk" tab fed by the security screen (deterministic, works with AI off too — `risk_flags` come from intake rules). With it off: the list and every manual action work unchanged.

**Global.** Messages in any language; previews show the original text; the card (INB-06) shows the translation with "Translated from Arabic". Right-to-left previews render with `dir="auto"`. Times relative + absolute in the user's zone.

**Acceptance.** (1) Archive from the list removes the row instantly and it shows under Archived. (2) Mark unread puts it back under Unread. (3) Held threads show the block-tone "Held" chip and can't be replied to by AI. (4) Phone: list → full-screen thread → back. (5) Keyboard J/K/E path.

## INB-02 Thread (`/inbox?thread=<id>`)

**Layout.** Header: subject, counterpart + channel, linked record chip (or "Needs linking" with *Link*), assignee, actions *Reply* (INB-04), *Draft with AI* (INB-06), *Log call* (INB-05), more: Archive / Mark unread / Assign. **Held banner** when `held`: block tone, `hold_reason` label, `risk_details[]` (label, detail, evidence quote) and the safe next steps: *Verify by phone* (shows the contact on file from the party, never from the message) and *Link to party*; AI drafting disabled. Then the smart card (INB-06) when AI is on. Then messages oldest → newest: from name/address, to/cc, sent time, language, forwarded-by note, risk flags per message, `preview` with *Show full message* (`useMessageBody`, plain text only — HTML is never rendered), attachments: filename, size, *Save to record* (`useSaveAttachment` with record picker defaulting to the linked shipment/order; risky → disabled with `risk_reason`; not stored → disabled) or "Filed on EXP-0418" when `document_id`. Then our replies from the communication log (`useCommunicationLog({type:"message_thread", id})`): status (`statusAt`), undo countdown while queued (`undoRemainingMs`, *Undo* → `useUndoSend`). Right rail: linked record summary, party card (name, country, contacts on file), candidate references (`candidate_refs`), activity.

**States.** loading; 404; held; archived (banner "Archived — a new message brings it back"); AI off (no card); permission read-only; 409/412 errors on actions.

**Acceptance.** full body loads on demand; saving an attachment shows "Filed on <record>"; a manual reply appears below with an undo countdown that cancels it.

## INB-03 Link thread (dialog)

Search shipments and sales orders (`useLinkTargets(q)`), list with kind, ref, line; the smart card's candidates on top with score and reasons (`confidentCandidate` pre-selects when clear); *Link*, or *Doesn't need a link* (`ignore`). `linkBodyError` guards "exactly one". Optimistic link chip; 422 `link_target_missing` → "That shipment or order no longer exists". **Gap:** the inventory says "shipment, order or party" but `ThreadLink` supports only shipment, order or ignore; a party link happens through the party on the thread (backend) — noted for the backend. **Acceptance:** linking from "Needs linking" moves the thread out of that tab.

## INB-04 Reply by hand (drawer; the MSG-01 composer in reply mode)

To: the party contact who wrote (default) or chosen contacts (`useRecipients(party_id)`); channel fixed to the thread's; subject prefilled `replySubject(subject)` (email only); template picker (`templatesFor(list, channel, "message_thread")`) with live preview (`useRenderedTemplate`); body; attachments from the linked record (`useAttachmentOptions`); *Send* or *Schedule*. Pre-send checks `composerIssues` (inline, in the backend's order); first contact → confirm dialog naming the contacts (`first_contact_unconfirmed`) then resend with `confirm_first_contact: true` (same Idempotency-Key). WhatsApp: window state from `lastInboundAt` → "Window open until 14:20" or "Window closed — use an approved template". After send: "Sending in 0:30 · Undo" toast, then "Sent". **Blockers** (`replyBlocker`): no party → "Link this conversation to a party first"; no permission (needs `trade:write` + `approvals:decide`) → hidden. **Acceptance:** reply queues with undo; first-contact confirm path; WhatsApp closed window offers only approved templates.

## INB-05 Log call or meeting (dialog) — P1

Kind (call, meeting, visit, email, WhatsApp, follow-up, note), direction, contact (party's contacts), when (≤ 1 day ahead), duration (0–1,440 min), summary (required), outcome, next step + date (creates a follow-up reminder on the backend). `useLogInteraction` → list via `useInteractions(subject)` on the party/record (Messages tab). Shared with ENQ-05 (F sales) — same endpoints; if `fe/sales` builds the dialog first, reuse it. **Acceptance:** logged call appears at the top of the record's interactions.

## INB-06 Smart inbox card (AI panel in INB-02)

**Purpose.** What the message is, what it asks, what was promised, where it belongs, and whether it's safe. **Layout** (`smartCard(analysis)`; AI gradient mark only here): intent chip (`intent_label`, secondary intents), summary, confidence ("93% confident"; < 75 % warn tone + "Check this"), translated note ("Translated from Vietnamese"), **facts** with evidence (click → highlight the quoted span in the message; facts with `found: false` listed separately under "Couldn't find this in the message — check it"), **linked records** (decision: auto-linked / already linked / needs linking with candidates and scores), **promises captured** (`promises`: text, due, status tone, late flag; follow-up drafted → approval link), **fraud flags** (labels; held reason), **suggested actions** (`suggested_actions`: acknowledge, clarify, quotation → creates an enquiry/quote draft, follow up, reply, review attachments, link, record payment → payment suggestion), attachments routed (filed/held/not filed). *Draft reply* → instruction field (≤ 1,000 chars) → `useDraftReply` → "Draft waiting in Approvals" with link; never sends. Provenance (model, prompt version) in a details disclosure.

**States.** AI off (`useAiFeature("smart_inbox")` from F0) → card hidden, manual actions remain; 404 (not read yet) → "AI hasn't read this conversation yet"; held (`draftBlocker` = held) → drafting disabled with reason; deferred/needs review statuses shown.

**Acceptance.** facts link to their evidence; unverified facts are visibly separate; drafting a reply creates an approval and nothing is sent; AI off hides the card and the Inbox still works.

## MSG-01 Composer (drawer from any record)

**Purpose.** Email or WhatsApp from a shipment, order, quotation, invoice, party, LC or document, to that record's party contacts (master data only). **Layout.** Channel switch; To (contacts, `sortRecipients`: reachable first, first-contact badge); template picker (`templatesFor`) → rendered subject/body (`useRenderedTemplate`; missing fields as `[missing: shipment.vessel]` highlighted with "Fill in the shipment" link); edit freely (then `body` is sent instead of the template); attachments from the record (`useAttachmentOptions`: current, not archived; size total meter vs 20 MB); *Send* / *Schedule* (date-time ≤ 30 days); *Draft with AI* (T module, `POST /ai/drafts`, fills the same fields as ghost values). Issues shown inline from `composerIssues`; *Send* disabled while `blockingIssues` is non-empty. **After send.** Toast "Sending in 0:30 · Undo" (`undoRemainingMs` ticking; `useUndoSend`), then the Messages tab (communication log) shows the status: Scheduled, Waiting to send, Sending, Sent, Not sent (error), Undone. **Roles.** `approvals:decide` to send (the sender is the approval, ADR 0096) + write access to the record. **Global.** Templates per language (`locale`), the composer suggests the buyer's language template first; WhatsApp numbers in E.164. **Acceptance.** (1) Template with a missing field blocks sending and names the field. (2) Undo inside 30 s cancels; after, the button is gone and the log says Sent. (3) WhatsApp with two files is refused inline. (4) First-contact confirm flow.

## MSG-02 Message templates (`/settings/message-templates`)

**Layout.** Settings list grouped by purpose (`purpose_label`): name, channel, language, record kind, updated; filters purpose/channel/record kind; *New template*; "Show archived" (`records:archived`). Editor (page or wide drawer): name, purpose (fixed after create), channel (fixed after create), language (`locale` `xx` or `xx-YY`), record kind (any or one), description, subject (email only), body with merge-field palette (`useMergeFields`, grouped; click inserts `{{ group.field }}`), `{% if %}` helper; WhatsApp: approved template name + language + parameters (merge fields). **Live preview** against a sample record (pick one: `renderTemplate` locally with values, or `useRenderedTemplate` for a real record) showing missing markers. Validation before save: `templateIssues` (required, syntax, unknown fields, email-only subject, WhatsApp name ↔ language, name taken against the loaded list); server 409/422 mapped to fields. Save with If-Match (`useUpdateMessageTemplate`), archive with confirm (`useArchiveMessageTemplate`, optimistic). **Roles.** `settings:manage` to change; everyone with `trade:read` can use templates. **Acceptance.** an unknown field is flagged before saving; a German template previews with German text; archiving removes it from the composer's picker.

## Definition of done (all N screens)

Plan §12: tokens and primitives; strings in the `inbox` catalogue; states incl. held/fraud, AI off, archived, permission-hidden, 412, offline; responsive 360 → 3840 (two panes ≥ 1024, single pane with back below); keyboard complete; axe clean; RTL message rendering; screen id comments; unit tests for logic and adapters (done in stage 1: `lib/api/inbox/__tests__`, `lib/api/messages/__tests__`); Playwright `tests/e2e/inbox.spec.ts`: filter, archive/unread, link, manual reply with undo, AI draft into approvals, held thread blocked, templates editor preview, at desktop and phone.

## Built (stage 2) and how other modules link in

| Screen | File | Entry by URL |
|---|---|---|
| INB-01 | `components/inbox/inbox-screen.tsx` | `/inbox?filter=…&channel=email\|whatsapp` |
| INB-02 | `components/inbox/thread-pane.tsx` | `/inbox?thread=<id>` |
| INB-03 | `components/inbox/link-dialog.tsx` | from INB-02 (`L`) |
| INB-04 | `components/messages/composer.tsx` (reply mode) | from INB-02 (`R`) |
| INB-05 | `components/messages/log-interaction-dialog.tsx` | `/inbox?log=<type>:<id>[&party=<id>][&return=/path]` (party and record pages link here) |
| INB-06 | `components/inbox/smart-card.tsx` | in INB-02 when Smart inbox is on |
| MSG-01 | `components/messages/composer.tsx` | `/inbox?compose=<type>:<id>[&party=<id>][&compose_channel=email\|whatsapp][&return=/path]` (a record's Messages tab links here; `return` brings the person back on close) |
| MSG-02 | `components/messages/templates-screen.tsx` | `/settings/message-templates[?template=<id>\|new]` |

Added in stage 2: `MessagesApi.party` (`GET /parties/{id}`), `MessagesApi.recordParty` (the customer or supplier of a shipment, order, quotation, invoice or PO), hooks `useParty`, `useRecordParty`. Undo windows of messages sent from this tab: `components/messages/undo.tsx`.
