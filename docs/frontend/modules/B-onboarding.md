# B — Onboarding (ONB-01 … ONB-08)

*Stage 1 spec, 2 Dec 2026. The build checklist for stage 2. Owner: `fe/setup`. Namespace: `onboarding`.*

Read with: FRONTEND_PLAN §3 (design), §5 (patterns), §7 (global, PackForm), §12 (DoD); SCREEN_INVENTORY group B; design board `docs/design/Onboarding.dc.html`.

## Route and layout

- **Route:** `/onboarding` in the **focus layout** (`app/(focus)/onboarding/page.tsx`, no sidebar). Step is in the URL: `/onboarding?step=company|bank|team|import|connect|lanes|ready`, so Back/Forward and reload work.
- **Shell:** top bar with the wordmark, "Set up {workspace name}", "About 15 minutes", and Exit ("Finish later" → Home with the ONB-08 panel). Left rail (≥ 900 px) lists the steps with state marks (done ✓, skipped –, current •, todo ○); on phones the rail collapses to "Step 2 of 6" and a thin progress bar.
- **Footer (sticky, safe-area aware):** Back · Skip (optional steps only) · primary "Continue" (verb names the outcome: "Save company details", "Add bank account", "Send invitations", "Import 146 rows", "Connect Gmail", "Use these rule packs"), then "Open my workspace" on Ready.
- **Old URL:** the pre-rework wizard used local step state at `/onboarding`; same route, no redirect needed. Legacy data module: `lib/api/onboarding/legacy` (removed in stage 2).

## Data layer (built in stage 1)

| Need | Domain / hook | Operation(s) |
|---|---|---|
| Wizard progress, skips, lanes, checklist | `lib/api/onboarding` · `useOnboarding`, `useUpdateOnboarding` | `// MOCK: GET /workspace/onboarding`, `// MOCK: PATCH /workspace/onboarding` (not in openapi.json) |
| Step logic | `lib/api/onboarding/logic.ts` | `STEPS`, `currentStep`, `canFinish`, `progressPct`, `derivedStatus`, `laneFacts`, `packsForLanes`, `CHECKLIST`, `showChecklist` |
| Company | `lib/api/workspace` · `useWorkspace`, `useUpdateWorkspace`, `useBrand`, `useUploadBrandImage` | `get_workspace` GET /workspace · `update_workspace` PATCH /workspace · `get_brand` GET /workspace/brand · `put_logo` PUT /workspace/logo |
| Registrations (IEC/GSTIN… by pack) | `lib/api/registrations` · `useRegistrationTypes`, `useRegistrations`, `useCreateRegistration` | `list_registration_types` GET /registration-types · `list_registrations` GET /registrations · `create_registration` POST /registrations |
| Bank account | `lib/api/bank-accounts` · `useCreateBankAccount` | `create_bank_account` POST /bank-accounts · `list_bank_accounts` GET /bank-accounts |
| Team | `lib/api/members` · `useInvite`, `useInvitations`, `useMembers` | `create_invitation` POST /workspace/invitations · `list_invitations` · `list_members` |
| Import | `lib/api/imports` (wizard, see `P-data.md`) | `upload` POST /imports · `confirm_mapping` · `list_import_rows` · `update_import_row` · `confirm_import` |
| Connect | `lib/api/integrations` · `useIntegrations`, `useConnectIntegration`, `useSyncIntegration` | `list_integrations` GET /integrations · `connect` POST /integrations/{provider}/connect · `sync` POST /integrations/{provider}/sync |
| Trade lanes | `lib/api/rule-packs` + `lib/api/country-packs` · `useRequiredDocumentsPreview`, `useInstallStarterRulePacks`, `useTogglePack` | `preview_required_documents` POST /required-documents/preview · `install_starter_rule_packs` POST /rule-packs/install-starter · `set_workspace_country_packs` PUT /workspace/country-packs |

A step is **done when its data exists** (company profile complete, ≥ 1 bank account, an invitation or a second member, a completed import, a connected channel, ≥ 1 lane); the MOCK endpoint only stores skips, lanes, completion and the checklist dismissal.

## Screens

### ONB-01 Company details (Step, C0)
- **Purpose:** the facts every generated document prints: legal and trade name, registered address, logo, signatories, base currency, financial year, time zone, and the pack's ids (IEC/GSTIN in India, EIN in the US, TRN in the UAE, VAT/EORI in the EU…).
- **Layout:** two columns ≥ 1024 (form left, live "how it prints" letterhead preview right); one column below. Sections: Company (legal name, trade name, trade roles chips exporter/importer/trader), Address (country first → drives the pack), Money and time (base currency, FY start month with the label "FY 2026-27", time zone with the pack default), Registrations (PackForm: one row per pack registration type with `on_trade_documents`, hint, validation), Logo (drop zone, PNG/JPEG ≤ 512 KB, `checkBrandFile`).
- **Interactions:** changing country re-fetches `useRegistrationTypes(country)` and resets currency / FY / time zone defaults only if untouched. Registration numbers validate as typed (`checkRegistrationNumber`: GSTIN mod-36 check, IEC, EIN…) and again on the server; a pack warning (`RegistrationRead.warning`) shows under the field. Save = `update_workspace` (only changed fields: `tenantPatch`) then one `create_registration` per new id; idempotency keys per row.
- **States:** loading skeleton of the form; 422 per field (`fieldErrors`, nested keys `registered_address.city`); 409 `registration_single` / `registration_duplicate` inline on the row; offline banner keeps the draft.
- **Roles:** `settings:manage` (owner, admin). Others see read-only with "Ask an owner or admin" (`missingPermissionText`).
- **Global:** no India assumptions: labels come from the pack (`RegistrationTypeRead.name`); country list from `lib/api/reference` (F0 ui). RTL: address block mirrors; numbers stay LTR.
- **AI twin:** none in C0. (Later: "Fill from my GST certificate" reads an upload; manual form is the twin.)
- **Acceptance:** a Brazilian exporter (country BR, `_global` pack) can finish with only OTHER registrations; an Indian one gets IEC + GSTIN fields with check-digit errors before submit; the letterhead preview updates live.

### ONB-02 Bank account (Step, C0)
- **Purpose:** the main receiving account printed on PI and invoices.
- **Layout:** form card + "how it prints" bank block. Fields adapt to the bank's country: IBAN-first for IBAN countries (`usesIban`), routing label from `ROUTING_TYPES` (IFSC, ABA, sort code…), SWIFT/BIC, intermediary bank (collapsed), AD code (India only), currency, kind (EEFC only for IN).
- **Interactions:** validates IBAN mod-97, BIC country, IFSC, ABA (`validateBankAccountForm`); first account per currency becomes default automatically (server rule) — say so in the helper text. "Add another currency" repeats the form.
- **States:** 403 for non-finance: the step shows "Finance or the owner adds bank accounts" and offers Skip is **not** allowed (required) → "Ask {owner name}" with a copy-link to `/onboarding?step=bank`.
- **Roles:** `finance:write` (owner, finance). Admin can't add (backend), so the wizard tells admins who can.
- **Acceptance:** Emirates NBD AED IBAN and a US ABA account both validate; wrong BIC country shows "This SWIFT/BIC is for US, but the account is in KE."

### ONB-03 Team (Step, C0)
- **Purpose:** invite colleagues with roles.
- **Layout:** paste box ("emails separated by commas or new lines") + role picker per row; role explanations from `ROLE_DESCRIPTIONS`; existing members and open invitations listed beneath.
- **Interactions:** `parseInviteList` splits valid / invalid / already members / already invited; "Send N invitations" posts each (`useInvite`, optimistic rows); owner role only offered to owners (`assignableRoles`).
- **States:** 409 `invitation_open` / `already_member` per row; `delivery_error` on failed invitations with "Resend".
- **Roles:** `members:manage`.
- **Acceptance:** pasting 5 addresses with one duplicate and one typo sends 3, flags 2.

### ONB-04 Import data (Step, C0)
- **Purpose:** bring parties and products from Excel; opens the IMX-02 wizard inline (same components, embedded variant).
- **Layout/flow:** see `P-data.md` IMX-02. Kinds offered: parties, products, contacts (others "Coming soon": `PLANNED_KINDS`). "Need help? Our team can import your data for you." link.
- **Done when:** one import completed. Optional (Skip).

### ONB-05 Connect email and WhatsApp (Step, C3)
- **Purpose:** connect where shipments live. Optional.
- **Layout:** three cards (Gmail, Outlook, WhatsApp Business) with `providerState` labels; Tally card links to `/integrations/tally` (not part of the wizard).
- **Interactions:** Connect → `connect` returns `redirect_url` → open in a new tab; on return (`?connected=` or window focus) call `sync`; `useIntegrations` polls every 5 s while pending. "Nothing is sent without your approval" copy (CLAUDE rule 4).
- **States:** `not_configured` 400 → "This connection isn't available yet"; provider error/degraded health shows "Reconnect".
- **Roles:** `integrations:manage`.

### ONB-06 Trade lanes (Step, C2)
- **Purpose:** main products × destinations → which starter rule packs and destination country packs to switch on.
- **Layout:** lane builder rows (product category, optional HS chapter, destination country, incoterm, mode) + right panel "Documents these lanes need" from `useRequiredDocumentsPreview(laneFacts(lane, home))` grouped by stage with provider; packs list shows what will be enabled (`packsForLanes`).
- **Interactions:** Save lanes (`PATCH …onboarding {trade_lanes}`), then `install_starter_rule_packs` (idempotent) and `set_workspace_country_packs` with the union of enabled + needed packs (`toggledCodes`).
- **AI twin:** "Suggested from your imported shipments" (the canvas): when AI is on, lanes come pre-filled with an AI mark and "Suggested by AI"; the manual lane builder is the twin.
- **Acceptance:** lanes IN→DE chemicals CIF and IN→US chemicals FOB show REACH, ENS, ISF, TSCA, SB, CI, PL, BL and enable EU + US packs.

### ONB-07 Ready (Step, C0)
- **Purpose:** summary and the getting-started checklist.
- **Layout:** step summary list with done/skipped marks and "Finish setting up" links for skipped ones; checklist preview; primary "Open my workspace".
- **Interactions:** `PATCH {complete: true}`; 409 `steps_left` lists the required steps (company, bank).

### ONB-08 Getting-started checklist (Panel on Home `/`, P1)
- **Purpose:** first quote, first shipment, first document, invite team; dismissible.
- **Where:** a panel on Operations Home (owned by fe/home); this module exports `useOnboarding`, `CHECKLIST`, `showChecklist`, `checklistLeft` and a `GettingStartedPanel` component (stage 2, `components/onboarding/getting-started-panel.tsx`) that Home places.
- **Interactions:** each item links to its create flow; Dismiss = `PATCH {checklist_dismissed: true}` (optimistic).

## Cross-cutting

- **States (every step):** loading skeletons; error with retry; offline banner (draft kept in memory); 403 copy names the permission; 412 on the onboarding record → reload state silently (low-stakes).
- **Phone (360–430):** one column, sticky bottom actions, inputs 44 px, the letterhead preview moves below the form behind "Show preview".
- **i18n:** all copy in `messages/en/onboarding.json`; step titles and button labels per step.
- **Tests (stage 2):** `tests/e2e/onboarding.spec.ts` — new-workspace path (mock `resetMockOnboardingToNew`), skip optional steps, phone layout, keyboard-only through Continue, axe.

## Stage 2: built (screen → file)

`/onboarding?step=company|bank|team|import|connect|lanes|ready` (`?fresh=1` restarts the progress in mock mode): `components/onboarding/onboarding-screen.tsx` (frame, rail, footer, ONB-07 Ready) and `components/onboarding/steps.tsx` (ONB-01…06). ONB-04 links to the IMX-02 wizard with `return=` back to the step. ONB-08: `components/onboarding/getting-started-panel.tsx` (`<GettingStartedPanel />` for Home to place).
