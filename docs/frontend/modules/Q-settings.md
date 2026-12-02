# Q — Settings and setup (SET-01 … SET-17, TPL-01/02, MSG-02, FX-01, AI-08)

*Stage 1 spec, 2 Dec 2026. The build checklist for stage 2. Owner: `fe/setup`. Namespace: `settings`.*

Read with: FRONTEND_PLAN §3, §5 (list/record pages, archive/dependents, ETag conflict), §7 (PackForm), §12 (DoD); SCREEN_INVENTORY group Q (+ TPL-01/02 from I, MSG-02 from N, FX-01 from L, AI-08 from T); SCOPE_OF_WORK §6 Settings nav; design boards `docs/design/Settings.dc.html`, `RulePacks.dc.html`, `Integrations.dc.html`.

## Layout for every settings page

- **Routes** under `app/(app)/settings/<section>/page.tsx` (server component with `metadata`, renders one client screen from `components/settings/<section>/`). Rule packs stay at `/rule-packs`, integrations at `/integrations` (SCREEN_INVENTORY).
- **Frame:** Settings home (SET-01) lists sections; each section page uses the F0 `PageHeader` (title, one-line purpose, primary action) and a 2-level breadcrumb "Settings › Section". ≥ 1280 px shows a left section rail (sticky, from `SETTINGS_SECTIONS`) inside the page; below that, the rail becomes a "Settings" back link.
- **Old URLs redirect:** the pre-rework screen used tabs on `/settings`; `LEGACY_REDIRECTS` in `components/settings/sections.ts` maps `?tab=` to the new routes (add a `redirect()` in the `/settings` page for those query values).
- **Every write** sends `If-Match` (`etagOf(record)`) where the record is versioned; a 412 opens the F0 ConflictDialog; archive answers 409 `has_dependents` → ArchiveDialog with the dependents; 403 hides actions and shows "Hidden for your role" / `missingPermissionText`.
- **Data layer:** every hook below is in `lib/api/<domain>/hooks.ts`; register mocks + live rules once with `registerSetupDomains()` from `lib/api/setup`.

## SET-01 Settings home (Page, `/settings`, C0)
- **Purpose:** index of every section, searchable.
- **Layout:** search field (⌘/ focuses) + groups from `groupSections(visibleSections(me.permissions))`: Company · People and access · Documents and messages · Money · Rules and countries · Data and connections · Account. Each tile: label, one-line description, a status hint where cheap (registrations expiring count from `needsAttention`, integrations needing attention from `providerState`, AI switch).
- **AI switches (SET-01 x-screen):** "AI features" card listing `list_ai_features` (GET /ai/features) with the workspace switch and per-feature toggles `set_ai_feature` (PUT /ai/features/{key}); hooks from F0 core (`useAiFeatures`, `useSetAiFeature` in `lib/api/me`). Each feature row shows its manual twin text (`AIFeatureRead.manual`) and why it's off (`reason_label`). Owners/admins only (`automations:manage`).
- **Acceptance:** sales users don't see Billing/Audit/FX; searching "gstin" finds Registrations and Locations.

## SET-02 Company (Page, `/settings/company`, C0)
- **Data:** `useWorkspace` (get_workspace GET /workspace), `useUpdateWorkspace` (update_workspace PATCH /workspace), `useBrand` (get_brand GET /workspace/brand), `useUploadBrandImage` (put_logo PUT /workspace/logo, put_letterhead PUT /workspace/letterhead). `me` (GET /me) embeds the tenant: invalidated on save.
- **Layout:** record-style page, sections in cards: Identity (name, legal name, trade name, trade roles), Registered address, Signatories (list with default radio; `withDefaultSignatory`; members picker for `membership_id`), Money and time (base currency, FY start month with the current FY label `fiscalYearLabel`, time zone, locale), Brand (logo, letterhead with live preview, limits from `BRAND_LIMITS`), Data region (read-only `home_cell` → `regionLabel`). Profile-gap banner from `companyGaps` ("Add a signatory before issuing documents").
- **Interactions:** inline edit per card with Save/Cancel; only changed fields sent (`tenantPatch`); validation `validateCompanyForm` (time zone via Intl, one default signatory, address fields). Changing base currency/FY shows a confirm ("Numbers already issued keep their FY label").
- **States:** 422 field errors incl. nested (`registered_address.city`, `signatories`); 413/415 on images.
- **Roles:** read `tenant:read`; edit `settings:manage`.
- **Global:** address country from reference; labels neutral (no "GST" unless pack says so).
- **Acceptance:** setting time zone "America/Sao_Paulo" saves; "Mars/Olympus" shows the server's message; letterhead upload over 2 MB is refused client-side.

## SET-03 Registrations (Page, `/settings/registrations`, C0) — PackForm
- **Data:** `useRegistrationTypes(country)` (list_registration_types GET /registration-types), `useRegistrations` (list_registrations GET /registrations, filters `type_code`, `country`, `expiring_within_days`, `include_archived`), `useCreateRegistration` (create_registration), `useUpdateRegistration` (update_registration PATCH, If-Match), `useArchiveRegistration` (archive_registration DELETE, If-Match).
- **Layout:** list page (F0 ListPage): columns Type (pack name), Number (mono, copy), Scope (e.g. "Mundra (INMUN1)"), Valid from–to, Status label (`registrationTone`: expired block, expiring warn), Prints on documents (toggle). Grouped by country when more than one (home pack first). "Needs attention" strip at top (`needsAttention`).
- **Create/edit:** drawer with **PackForm** rendering the chosen type's fields from `RegistrationTypeRead` (name, hint, expires → dates required, multiple → several allowed) plus issuer, scope, notes, attach certificate (document picker → `document_id`). Type picker lists `addableTypes`. Country picker for foreign registrations (EORI for an EU warehouse, TRN for a UAE branch).
- **Validation:** `validateRegistrationForm` + `checkRegistrationNumber` live; server answers 422 `registration_invalid` (field `number`), 409 `registration_single` / `registration_duplicate`, 422 `registration_expiry_required`.
- **States:** archived rows behind "Show archived" (owners/admins, `records:archived`); empty state explains the pack ("India asks for IEC and GSTIN; add your AD codes per port").
- **Roles:** read `tenant:read`; write `settings:manage`.
- **AI twin:** later "Read from certificate" (document reading) fills the drawer; manual form is the twin.
- **Acceptance:** renewing the expiring LUT moves it to Active; a second IEC is refused with "Archive the old one first"; Vietnam workspace sees MST.

## SET-04 Bank accounts (Page, `/settings/bank-accounts`, C0)
- **Data:** `useBankAccounts` (list_bank_accounts, `currency`, `include_archived`), `useBankAccount`, `useCreateBankAccount` (create_bank_account), `useUpdateBankAccount` (update_bank_account PATCH If-Match), `useSetDefaultBankAccount`, `useArchiveBankAccount` (archive_bank_account DELETE If-Match).
- **Layout:** cards grouped by currency; default badge per currency ("Prints on USD proformas and invoices"); warning for currencies without default (`currenciesWithoutDefault`). Card: label, bank, holder, number (masked `••••4821` unless `bank:reveal`; "Show" requires the permission and re-fetches unmasked), SWIFT, routing, AD code, intermediary.
- **Create/edit:** drawer, fields adapt to country (`usesIban`, `ROUTING_TYPES`); client checks `validateBankAccountForm`; server 422 `bank_invalid` with `details.field`.
- **Interactions:** "Make default for USD" (optimistic, others in that currency lose it); archive (default cleared by server).
- **Roles:** read `finance:read` or `settings:manage` (tile visibility); write `finance:write`; full numbers `bank:reveal`.
- **Acceptance:** admin sees masked numbers and no Add button; finance adds a KES account (first KES → default).

## SET-05 Branches and locations (Page, `/settings/locations`, P1)
- **Data:** `lib/api/locations` — **all endpoints `// MOCK:`** (GET/POST /locations, PATCH/DELETE /locations/{id}).
- **Layout:** list of sites (kind, name, city/country, tax id, default port); registered office pinned first.
- **Rules:** one registered office (`withRegisteredOffice`); GSTIN state must match the site's state (`gstinStateMismatch`); archive refused for the registered office (409) and for sites with open shipments (409 has_dependents).
- **Roles:** `settings:manage`.

## SET-06 Users (Page, `/settings/users`, C0)
- **Data:** `useMembers` (list_members GET /workspace/members), `useUpdateMember` (update_member PATCH /workspace/members/{member_id}: role, status, approval limit), `useRemoveMember` (remove_member DELETE), `useInvitations` (list_invitations, status filter), `useInvite` (create_invitation), `useRevokeInvitation` (revoke_invitation DELETE /workspace/invitations/{id}); billing seat check `seatAvailable` (SET-16).
- **Layout (canvas "Team & roles"):** table: person (avatar `initials`, name, email), role (select from `assignableRoles(me.role)`), approval limit (effective: own or role, `effectiveLimit`), status, last active; invitations tab with status (`shownInvitationStatus`, failed delivery shows the error and Resend). Search `matchesMember`. Phone: cards.
- **Interactions:** role change confirm shows gains/loses (`roleChangeDiff`); deactivate (status disabled) vs remove; bulk invite (`parseInviteList`).
- **Guards (server + `roleChangeRefusal`, `removalRefusal`, `inviteRefusal`):** last owner can't be demoted/disabled/removed (409 `last_owner`), only owners touch owners (403), can't remove yourself (409 `remove_self`), one open invitation per email (409 `invitation_open`).
- **Roles:** read `tenant:read`; write `members:manage`.
- **Acceptance:** admin can't promote to owner (option absent; API 403 if forced); demoting the only owner shows the server message.

## SET-07 Roles and permissions (Page, `/settings/roles`, C0 / P1)
- **Data:** `useRoles` (list_roles GET /roles: label, description, member_count, permissions, sees_full_bank_details); custom roles `useCustomRoles` etc. — **`// MOCK:` GET /roles/custom, POST /roles, PATCH/DELETE /roles/{id}** (P1).
- **Layout:** C0: role cards + a matrix (rows `PERMISSION_GROUPS`, columns roles, ✓ cells) with plain labels `PERMISSION_LABELS`; member counts link to Users filtered. P1: "New role" drawer (based on, permissions, hidden fields: costs, margins, supplier identity, bank details).
- **Rules:** custom role names unique incl. fixed role names; `workspace:data` stays with owners; archive refused while members hold it (has_dependents).
- **Acceptance:** matrix matches the backend exactly (unit test on `ROLE_PERMISSIONS`).

## SET-08 Approval limits (Page, `/settings/approval-limits`, C0)
- **Data:** `useApprovalLimits` (get_approval_limits GET /settings/approval-limits), `useSetApprovalLimits` (set_approval_limits PUT with If-Match `W/"<version>"`, `W/"0"` first time).
- **Layout:** table of roles (owner row fixed "No limit") with amount + currency; margin floor %; payment threshold ("Payments of this or more need the owner"). Explainer with an example computed by `canApproveAlone`.
- **Validation:** `validateLimits` (one per role, no owner, amounts ≥ 0, floor 0–99.99); PUT replaces the whole object (`toUpdate`).
- **Roles:** read `settings:manage` or `finance:read`; write `settings:manage` AND `finance:write` (owner only in practice).
- **Used elsewhere:** `canApproveAlone`, `marginBelowFloor` power QUO-07 and payment approvals (other modules import from `lib/api/approval-limits`).

## SET-09 Numbering (Page, `/settings/numbering`, C0)
- **Data:** `useNumberingSeries` (list_numbering_series), `useSaveNumberingSeries` (put_numbering_series PUT /numbering-series/{key}, If-Match when versioned), `useNumberPreview` (preview_number GET …/preview).
- **Layout:** table per series (`seriesLabel`): template (mono), reset (`RESET_LABELS`), next number, live preview (`previewSamples`: next, next+1, first of next period). Token chips insert `{seq:4}`, `{fy}`, `{fyyyy}`, `{yyyy}`, `{yy}`.
- **Validation:** `templateError` (exactly one `{seq:N}`, width 1–9, known tokens, braces only around tokens); warn on lowering the counter (`lowersSequence`) and width overflow (`overflowsWidth`).
- **Roles:** `settings:manage`.

## SET-10 Master lists (Page, `/settings/lists`, C1 / P1)
- **Payment terms (C1):** `lib/api/payment-terms` — `usePaymentTerms` (list_payment_terms), `useCreatePaymentTerm` (create_payment_term), `useUpdatePaymentTerm` (update_payment_term If-Match), `useArchivePaymentTerm` (archive_payment_term; 409 has_dependents when parties use it as default). Editor: components (kind, %, days, trigger, milestone label) with running "remaining %" (`remainingPercent`), validation `componentsProblem` + `TERM_MESSAGES`, wording preview `describeTerm`, presets `TERM_PRESETS`, instalment preview `instalments(total)`. Roles: `settings:manage` or `finance:write`.
- **Units, package types, ports and places (P1):** tabs (`?list=units|packages|ports`). Each shows the workspace's own entries from `lib/api/master-lists` (**`// MOCK:`** GET/POST `/master-lists/{kind}`, PATCH/DELETE `/master-lists/{kind}/{id}`, POST `…/{id}/restore`) above the standard list it extends, read from the typed reference operations (`list_units` UN/ECE Rec 20, `list_package_types` Rec 21, `list_ports` UN/LOCODE search). Units convert exactly to a standard base (`unitEquation`); package types carry size and empty weight (`packageSize`, exact `packageVolumeM3`); places (ICD, CFS, private terminal, bonded warehouse, border post) carry the UN/LOCODE port they ship via. Checks `masterEntryProblems` return codes (`lists.master.problems.*`): a code can't repeat a standard code (`code_standard`) or another entry (409 `code_taken`); place codes start with their country; entries in use refuse archive (409 has_dependents) and renaming (`code_in_use`). Roles: read all; write `settings:manage`; archived rows need `records:archived`.

## SET-11 Country packs (Page, `/settings/country-packs`, C6)
- **Data:** `usePackList` / `usePackDetail` (list_country_packs GET /country-packs, get_country_pack GET /country-packs/{code}) and `useTogglePack` (set_workspace_country_packs PUT /workspace/country-packs `{codes}`); same keys as F0 core's `useCountryPacks`.
- **Layout:** pack list (`sortPacks`: home first, enabled, rest) with switches (home locked, `canToggle`); detail drawer: tax ids, registrations, declarations, programmes, realisation scheme, remittance, and **effective-dated parameters** as timelines (`parameterTimelines`: current, history, announced), "Verify" notes (`needsVerification`), sources.
- **Rules:** home pack can't be sent (422 `pack_is_home`), unknown pack 422 `pack_not_found`. Toggling refreshes registration types.
- **Roles:** read all; write `settings:manage`.

## SET-12 Rule packs (Page, `/rule-packs`, C2) + AI-08 Rule suggestions (Panel)
- **Data:** `lib/api/rule-packs` — `useRulePacks` (list_rule_packs), `useRulePack` (get_rule_pack: draft + published), `useRulePackVersions` (list_rule_pack_versions / get_rule_pack_version), `useCreateRulePack`, `useSaveRulePackDraft` (update_rule_pack PUT, If-Match), `usePublishRulePack` (publish_rule_pack), `useArchiveRulePack` / `useRestoreRulePack`, `useInstallStarterRulePacks`, `useRequiredDocumentsPreview` (preview_required_documents); document checks `useCheckRules` / `useUpdateCheckRule` (list_check_rules, update_check_rule, install_starter_check_rules); suggestions `useRuleSuggestions`, `useAcceptRuleSuggestion`, `useRejectRuleSuggestion` (list/get/create/accept/reject rule suggestion).
- **Layout (canvas board 12):** left: pack list (origin starter/custom, jurisdiction, published vN, draft badge `packState`, rule count, "1 suggestion"); right: editor — "Editing · v3 draft · updated …", rules table (condition summary `conditionSummary`, document `documentName`, provider `PROVIDER_LABELS`, lead days, stage `STAGE_LABELS`, level), dependencies, "Test on a shipment" (runs the **client engine** `requiredDocuments` on the draft via `snapshotOf(pack,"draft")` against facts picked from a real shipment or typed), "Publish v4" with notes and the diff (`diffVersions`). Tab "Document checks" for check rules (severity, active).
- **Rule editor:** dialog with conditions builder (countries/regions incl. EU, GCC, ASEAN, USMCA; HS prefixes/ranges `hsMatches`; incoterms; payment methods; flags; LC; preference), key from name (`ruleKeyFrom`), validation `ruleErrors` / `packErrors` (duplicate keys, dependency loops `findDependencyCycle`).
- **AI-08 panel:** suggestion cards with AI mark, "Suggested by AI · 87% confident" (`suggestionConfidence`), evidence (shipment/message refs, linked), effect (`suggestionEffect`: adds/replaces in target pack). Actions: Add to pack (choose pack when none; accept adds to the **draft** — publish still needed), Edit first (opens the rule dialog prefilled, then accept), Reject (reason required — "so the AI learns"). Card leaves the queue optimistically.
- **AI twin:** the manual rule editor is the twin of AI-08; AI off → panel hidden, manual editing unchanged.
- **Rules (server + mock):** publish without draft 409 `nothing_to_publish`; archived pack 409; decided suggestion 409 `suggestion_decided`; code taken 409.
- **Roles:** read all; write `settings:manage`.
- **Acceptance:** accepting the Vietnam phyto suggestion puts it in "Core trade documents" draft; testing a shipment IN→VN with wooden pallets lists PHYTO before publishing; publish creates v2.

## SET-13 Integrations (Page, `/integrations`, C3)
- **Data:** `useIntegrations` (list_integrations GET /integrations; polls while pending), `useConnectIntegration` (connect POST /integrations/{provider}/connect → `redirect_url`), `useSyncIntegration` (sync POST …/sync), `useDisconnectIntegration` (disconnect DELETE /integrations/{provider}). Tally card from `lib/api/tally` (`useTallyStatus`).
- **Layout (canvas 15):** "N connected · AI only works with what you connect here"; Tally hero card (status, last sync, company, Sync now, Settings → `/integrations/tally`); provider cards from `CATALOGUE` grouped by `CATEGORY_LABELS` with state (`providerState`/`stateTone`), connected addresses, last sync (`minutesSince`), Connect/Reconnect/Disconnect; planned ones "Coming soon". Footer note: connections per user through Composio; nothing sent without approval.
- **Roles:** read all; change `integrations:manage`.
- **Acceptance:** connect Outlook → pending → back from provider → sync → connected with address; Gmail degraded shows "Reconnect".

## SET-14 Audit log (Page, `/settings/audit`, C0)
- **Data:** `useAuditLog` (audit_log GET /audit with `subject_type`, `subject_id`, `actor_id`, cursor). Workspace-wide needs `audit:read`.
- **Layout (canvas "Audit log"):** filter bar (actor: person picker → `actor_id`; record type → `subject_type`; kind All/People/AI/System and text search applied to loaded pages via `matchesAudit`); timeline grouped by day (`groupByDay` in tenant zone); row: when, who (AI mark for AI, link to run `ai_run_id`), record (`subjectLabel` + link), summary, expandable field diffs (`showValue`, masked "Changed (hidden)"). Export CSV of loaded rows (`auditToCsv`) — the API has no audit export resource.
- **Roles:** `audit:read` (owner, admin).

## SET-15 Security (Page, `/settings/security`, C0)
- **Data:** `lib/api/security` — **all `// MOCK:`** (GET/PUT /workspace/security, GET /me/sessions, DELETE /me/sessions/{id}); API_PLAN says Clerk's own components: in http mode render Clerk `<UserProfile>` security section for the person's own 2FA and sessions, and keep the workspace policy card behind the MOCK endpoints.
- **Layout (canvas "Security & data"):** workspace policy (require two-step with impact text `twoFactorImpact`, allowed sign-in methods `SIGN_IN_LABELS`, session length `SESSION_TIMEOUTS`), data region (`regionLabel`), model training "Never", my sessions (`otherSessions` with Sign out).
- **Roles:** policy `tenant:manage`; sessions: self.

## SET-16 Billing and plan (Page, `/settings/billing`, C0)
- **Data:** `lib/api/billing` — **`// MOCK:` GET /billing, GET /billing/invoices** (billing provider not chosen).
- **Layout (canvas "Plan & billing"):** plan card (name, price, renews), seats meter (`extraSeats`, `extraSeatCost`), shipments and AI usage meters (`usagePct`, `usageTone`), payment method, invoices list with PDF links; trial banner (`trialDaysLeft`).
- **Roles:** owner (`workspace:data`).

## SET-17 Delete workspace (Dialog, from Security/Billing, P1)
- **Data:** `useDeletionRequest` (get_workspace_deletion_request GET /workspace/deletion-request; 404 → null), `useRequestDeletion` (request_workspace_deletion POST `{confirm_name}`), `useCancelDeletion` (cancel_workspace_deletion DELETE).
- **Flow:** dialog explains retention (`retention_basis`), typed confirmation must equal the workspace name exactly (`deletionConfirmed`); after scheduling, a block banner across Settings "Deletion scheduled for {date} · Cancel" (`graceDaysLeft`, `canCancelDeletion`).
- **Rules:** 422 `confirmation_mismatch`; 409 `delete_already_scheduled`; 409 `nothing_to_cancel` once running.
- **Roles:** owner (`workspace:data`).

## TPL-01 / TPL-02 Document templates (Pages, `/settings/templates`, `/settings/templates/[type]`, C1)
- **Data:** `lib/api/document-templates` — `useDocumentTemplates` (list_templates), `useBuiltinTemplates` (list_builtin_templates), `useDocumentTemplate` (get_template), `useCreateDocumentTemplate` (create_template), `useUpdateDocumentTemplate` (update_template If-Match), `useArchiveDocumentTemplate` (delete_template), `useRestoreDocumentTemplate` (restore_template), `useTemplatePreview` (preview_template, **text/html**: `requestText`).
- **TPL-01:** one row per document type (`templateRows`): active template (or built-in), variants (buyer variants, languages), "Copy built-in" (`copyOfBuiltin`).
- **TPL-02:** split view — settings form (name, language, letterhead lines `parseLetterhead`, logo, default/active, source editor with `sourceProblem` checks) left; live preview (debounced) right; Versions later.
- **Rules:** one template per type + variant + language (409 `template_exists`); default per type+language (setting one clears the other); restore 409 `template_taken`.
- **Roles:** `settings:manage`. (Shared with group I: the document engine module reads `useDocumentTemplates` for pickers.)

## MSG-02 Message templates (Page, `/settings/message-templates`, C3)
- **Data:** `lib/api/message-templates` — `useMessageTemplates` (list_message_templates: purpose, channel, subject_type, include_archived), `useMergeFields` (list_merge_fields), `useMessageTemplate`, `useCreateMessageTemplate`, `useUpdateMessageTemplate` (If-Match), `useArchiveMessageTemplate`, `useRenderedTemplate` (render_message_template for a real record).
- **Layout:** list grouped by purpose (`PURPOSE_LABELS`) with channel and language; editor drawer: name, purpose (defaults subject type `PURPOSE_SUBJECT`), channel, language, subject (email only), body with merge-field picker (`catalogueGroups`), WhatsApp approved template name/language/parameters; live preview with sample values (`renderLocal(SAMPLE_VALUES)`) highlighting `[missing: …]`, warnings for unknown (`unknownFields`) and unfillable (`unfillableFields`) fields; "Preview with a real record" → render.
- **Rules:** names unique (409 `name_taken`); unknown merge fields 422; subject only for email; WhatsApp needs language; purpose and channel fixed after creation.
- **Roles:** `settings:manage`.

## FX-01 Exchange rates (Page, `/settings/fx-rates`, C5)
- **Data:** `lib/api/fx-rates` — `useFxRateList` (list_fx_rates: base, quote, include_archived; cursor), `useRecentFxRates`, `useRecordFxRate` (record_fx_rate: upsert per pair/day/source), `useUpdateFxRate` (update_fx_rate If-Match), `useArchiveFxRate` (archive_fx_rate).
- **Layout:** summary strip of latest per pair (`latestByPair`); table (date, pair, rate 8 dp tabular, source `SOURCE_LABELS`); "Add rate" drawer with inverse shown (`inverse`) and typo guard (`suspiciousJump`); "Import rates" paste dialog (`parseRateRows`).
- **Rules:** same currency 422; rate > 0; a rate used by a payment match can't change or archive (409 `fx_rate_in_use` with refs); same pair+day+source 409 `fx_rate_taken` on correction.
- **Logic shared with Money:** `convert`, `findRate` (≤ 7 days, inverse fallback), `cross`.
- **Roles:** read `finance:read`; write `finance:write`.

## Acceptance across the group
- Every screen meets plan §12; screen id comment at the top of each component.
- `tests/e2e/settings.spec.ts`: company edit + conflict (412), registrations PackForm (IN and VN), bank default switch, invite + role change guard, numbering preview, rule pack draft → test → publish + AI-08 accept, FX add with typo warning; phone 390 px; keyboard path; axe.

## Stage 2: built (screen → file)

| Id | Route | Screen |
|---|---|---|
| SET-01 | `/settings` (+ `?tab=` legacy redirects) | `components/settings/home/settings-home.tsx` (AI switches included) |
| SET-02 | `/settings/company` | `components/settings/company/company-screen.tsx`, `signatories.tsx` |
| SET-03 | `/settings/registrations` | `components/settings/registrations/registrations-screen.tsx` (PackForm drawer + per-registration drawer) |
| SET-04 | `/settings/bank-accounts` | `components/settings/bank-accounts/bank-accounts-screen.tsx`, `fields.tsx` |
| SET-05 | `/settings/locations` | `components/settings/locations/locations-screen.tsx` |
| SET-06 | `/settings/users` (`?tab=invitations`, `?q=`) | `components/settings/users/users-screen.tsx` |
| SET-07 | `/settings/roles` | `components/settings/roles/roles-screen.tsx` |
| SET-08 | `/settings/approval-limits` | `components/settings/approval-limits/approval-limits-screen.tsx` |
| SET-09 | `/settings/numbering` | `components/settings/numbering/numbering-screen.tsx` |
| SET-10 | `/settings/lists` (`?list=units\|packages\|ports`) | `components/settings/lists/lists-screen.tsx`, `master-list-tab.tsx` |
| SET-11 | `/settings/country-packs` | `components/settings/country-packs/country-packs-screen.tsx` |
| SET-12 + AI-08 | `/rule-packs` (`?pack=`, `?tab=checks`) | `components/rule-packs/rule-packs-screen.tsx`, `pack-editor.tsx`, `rule-dialog.tsx` |
| SET-13 | `/integrations` | `components/integrations/integrations-screen.tsx` |
| SET-14 | `/settings/audit` | `components/settings/audit/audit-screen.tsx` |
| SET-15 | `/settings/security` | `components/settings/security/security-screen.tsx` |
| SET-16 | `/settings/billing` | `components/settings/billing/billing-screen.tsx` |
| SET-17 | dialog from Security; banner on Settings home and Security | `components/settings/security/deletion.tsx` |
| TPL-01 / TPL-02 | `/settings/templates`, `/settings/templates/[type]?id=` | `components/settings/templates/templates-screen.tsx`, `template-editor-screen.tsx` |
| MSG-02 | `/settings/message-templates` | `components/settings/message-templates/message-templates-screen.tsx` |
| FX-01 | `/settings/fx-rates` | `components/settings/fx-rates/fx-rates-screen.tsx` |

Logic-layer copy (validation messages, refusals, rule summaries) comes from `messages/en/settings.json` → `logic.*` through `tSetup()` (`lib/api/setup/copy.ts`, the non-React translator, like `tUi`); a catalogue test fails if a key is missing.

Frame and shared pieces: `components/settings/kit.tsx` (SettingsPage with the section rail from 1680 px, Section/Panel, QueryGate, readable StatusLabel, form-error helpers, `useRun` toasts). Tests: `tests/e2e/setup.spec.ts`, `components/settings/__tests__/`.
