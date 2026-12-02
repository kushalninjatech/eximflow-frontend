# F8 Global from day one (plan §7, non-translation work)

How the web app stays country-neutral. Screens don't own any of this; they call the helpers below.

## Country packs

| Need | Use |
|---|---|
| A label that varies by country ("Shipping bill", "EEI", "DU-E") | `packTerm(country, "exportDeclaration", pack?)` from `lib/packs` |
| Registrations / tax-id fields | `<PackForm country section="registrations" \| "tax_ids" />`, or `useRegistrationFields(country)` for parties |
| Incentive schemes | `packIncentives(useCountryPack(code).data)` |
| Documents a pack requires | `packRequiredDocuments(country, "export" \| "import")` (`lib/pack-documents.ts`) |
| Customs declaration types | `useDeclarationTypes({ country })` (customs module) |

Mock packs (`lib/api/me/packs-fixtures.ts`) describe ten markets in full: IN, US, EU (DE and every member), GB, AE,
BR, CN, VN, KE, TR, plus MX, JP, ZA with less detail. Party tax ids with check digits live in
`lib/api/parties/logic/tax-ids.ts` (GB VAT and EORI, BR CNPJ and CPF, TR VKN added here). The home pack follows the
signed-in workspace: Meridian Exports is IN, Nordhafen Handel is EU.

**MOCK:** `CountryPackDetail` has no required-documents list. `lib/pack-documents.ts` holds that data for both
adapters until the API sends it.

Adding a country: add a seed to `packs-fixtures.ts`, a row to `pack-documents.ts`, its tax ids to `tax-ids.ts`, and,
if it has its own declarations, an entry in `lib/api/customs/packs.ts`. No screen changes.

## Formats

`lib/locale-context.ts` holds the UI locale, the workspace's format locale, the user's and workspace's zones, the
base currency, the **fiscal year start month**, and the **first day of the week**. `MeSync` fills them from `/me`.

- Week start: the person's own choice (Settings › Profile, cookie `ef_week_start`) wins over the workspace locale's
  convention (`localeFirstDayOfWeek`). Calendars, date pickers, `weekStart`, `monthGrid` and the approvals "this week"
  bucket all follow `getFirstDayOfWeek()`. Use `weekdayNames()` for column headers.
- Fiscal year: `fiscalYearOf(date)` gives `{ from, to, label: "FY 2026–27" }`.
- Calendar days (`lib/dates.dayKey`) are in the **workspace's** zone.
- Money groups in lakhs and crores only for INR (`moneyFormatLocale(currency)`). Other currencies use thousands, also
  in an Indian workspace. Table cells and `MoneyText` use it.
- Month and weekday names inside sentences use the UI language (`monthName`, `uiLanguage()`). The pseudo-locales
  en-XA and ar-XB read English names.

## Time zones on deadlines

Port deadlines show the port's time and the viewer's time, written out and not only on hover (`DeadlineList`,
`ZonedTime` in shipment-ops, `formatInZones`). The operations home cut-off tile shows the viewer's zone. `CutoffClock`
has no port zone, so the port's time can't be shown there yet.

## Tests

- Unit: `tests/unit/global/packs.test.ts` (ten markets), `tests/unit/format.test.ts` (week start, fiscal year,
  workspace days), `lib/api/parties/__tests__/tax-ids.test.ts`, `components/shipments/__tests__/deadline-zones.test.tsx`.
- e2e: `tests/e2e/global.spec.ts`: en-XA and ar-XB sweeps across ten screens with screenshots attached (and saved to
  `$E2E_SHOTS`), PackForm in ten markets, the pack drawer, workspace switch to and from a German workspace, week
  start, and grouping of table totals.
