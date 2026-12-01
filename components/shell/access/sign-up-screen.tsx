"use client";

// ACC-02 Sign up and create workspace: account, then company name, country (sets the home country pack) and base currency.
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/i18n";
import { ShellIcon } from "../nav-icons";
import { DEMO_WORKSPACES, useSession as useAuth } from "@/lib/auth";
import { useShellSession as useSession } from "../session";
import { useT } from "../i18n";
import { ClerkWidget, clerkEnabled } from "./clerk";
import { AuthCard, AuthFrame, AuthHeading, Notice, SelectField, TextField, authPrimary, authSecondary, emailValid } from "./frame";
import { countries, currencies, homeCurrency } from "./geo";

type Role = "exporter" | "importer" | "trader";

function passwordScore(p: string): 0 | 1 | 2 | 3 {
  if (p.length < 10) return 0;
  let s = 1;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return Math.min(3, s) as 1 | 2 | 3;
}

export function SignUpScreen() {
  const t = useT("shell");
  const router = useRouter();
  const params = useSearchParams();
  const locale = useLocale();
  const client = useQueryClient();
  const session = useSession();
  const auth = useAuth();
  const adding = params.get("new") === "1" && session.signedIn;
  const [step, setStep] = useState<1 | 2>(adding ? 2 : 1);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [company, setCompany] = useState("");
  const [country, setCountry] = useState("");
  const [currency, setCurrency] = useState("");
  const [roles, setRoles] = useState<Role[]>(["exporter"]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => countries(locale === "en-XA" || locale === "ar-XB" ? "en" : locale), [locale]);
  const ccys = useMemo(() => currencies(), []);
  const score = passwordScore(password);

  const nextStep = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = t("access.signUp.nameRequired");
    if (!emailValid(email)) errs.email = t("access.signIn.emailInvalid");
    if (score === 0) errs.password = t("access.signUp.passwordShort");
    setErrors(errs);
    if (!Object.keys(errs).length) setStep(2);
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!company.trim()) errs.company = t("access.signUp.companyRequired");
    if (!country) errs.country = t("access.signUp.countryRequired");
    if (!roles.length) errs.roles = t("access.signUp.rolesRequired");
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    // MOCK: POST /workspaces not in openapi.json — in production Clerk creates the organisation, the backend's
    // Clerk webhook (POST /webhooks/clerk) provisions the tenant, then PATCH /workspace sets country and currency.
    await new Promise((r) => setTimeout(r, 600));
    client.clear();
    auth.signInDemo(adding && session.subject ? session.subject : "demo_owner", DEMO_WORKSPACES[0].org);
    router.push("/onboarding");
  };

  const toggleRole = (r: Role) => setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));

  return (
    <AuthFrame>
      <AuthHeading
        eyebrow={adding ? undefined : t("access.signUp.step", { step, total: 2 })}
        title={step === 1 ? t("access.signUp.title") : adding ? t("access.signUp.addTitle") : t("access.signUp.companyTitle")}
        sub={step === 1 ? t("access.signUp.sub") : t("access.signUp.companySub")}
      />
      {clerkEnabled && step === 1 ? (
        <AuthCard>
          <ClerkWidget kind="sign-up" redirectUrl="/sign-up?new=1" />
        </AuthCard>
      ) : step === 1 ? (
        <AuthCard>
          <form onSubmit={nextStep} noValidate className="flex flex-col gap-4">
            <TextField label={t("access.fields.name")} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
            <TextField label={t("access.fields.workEmail")} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
            <div>
              <TextField
                label={t("access.fields.password")}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
                hint={t("access.signUp.passwordHint")}
              />
              <div className="mt-2 flex items-center gap-2" aria-live="polite">
                <div className="grid flex-1 grid-cols-3 gap-1" aria-hidden="true">
                  {[1, 2, 3].map((i) => (
                    <span key={i} className={cn("h-1 rounded-full transition-colors", score >= i ? (score === 1 ? "bg-warn" : "bg-ok") : "bg-line")} />
                  ))}
                </div>
                {password && <span className="text-[12px] text-ink-4">{t(`access.signUp.strength.${score}`)}</span>}
              </div>
            </div>
            <button type="submit" className={authPrimary}>
              {t("access.signUp.continue")}
            </button>
            <p className="m-0 text-center text-[12px] leading-[18px] text-ink-4">{t("access.signUp.terms")}</p>
          </form>
        </AuthCard>
      ) : (
        <AuthCard>
          <form onSubmit={create} noValidate className="flex flex-col gap-4">
            <TextField label={t("access.fields.company")} autoComplete="organization" value={company} onChange={(e) => setCompany(e.target.value)} error={errors.company} />
            <SelectField
              label={t("access.fields.country")}
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setCurrency(homeCurrency(e.target.value));
              }}
              error={errors.country}
              hint={t("access.signUp.countryHint")}
            >
              <option value="" disabled>
                {t("access.signUp.countryPick")}
              </option>
              {list.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </SelectField>
            <SelectField label={t("access.fields.currency")} value={currency || "USD"} onChange={(e) => setCurrency(e.target.value)} hint={t("access.signUp.currencyHint")}>
              {ccys.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
              <legend className="mb-1.5 text-[13px] font-medium text-ink-2">{t("access.signUp.rolesLabel")}</legend>
              <div className="grid grid-cols-3 gap-1.5">
                {(["exporter", "importer", "trader"] as Role[]).map((r) => (
                  <label key={r} className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3 text-[13px] transition-colors", roles.includes(r) ? "border-action bg-action-tint text-ink" : "border-control text-ink-2 hover:border-ink-6")}>
                    <input type="checkbox" checked={roles.includes(r)} onChange={() => toggleRole(r)} className="size-4 accent-[var(--color-action)]" />
                    {t(`access.signUp.role.${r}`)}
                  </label>
                ))}
              </div>
              {errors.roles && <p className="m-0 text-[12.5px] text-block-ink">{errors.roles}</p>}
            </fieldset>
            {country && (
              <Notice>
                <span className="inline-flex items-start gap-2">
                  <ShellIcon name="globe" size={14} className="mt-0.5 shrink-0 text-ink-4" />
                  {t("access.signUp.packNote", { country: list.find((c) => c.code === country)?.name ?? country })}
                </span>
              </Notice>
            )}
            <div className="flex gap-2">
              {!adding && (
                <button type="button" onClick={() => setStep(1)} className={cn(authSecondary, "w-auto px-4")}>
                  {t("common.back")}
                </button>
              )}
              <button type="submit" className={authPrimary} disabled={busy}>
                {busy ? t("access.signUp.creating") : t("access.signUp.create", { company: company.trim() || t("access.signUp.workspace") })}
              </button>
            </div>
          </form>
        </AuthCard>
      )}
      {!adding && (
        <p className="mt-6 text-center text-[13px] text-ink-3">
          {t("access.signUp.have")}{" "}
          <Link href="/sign-in" className="font-medium">
            {t("access.signUp.signIn")}
          </Link>
        </p>
      )}
    </AuthFrame>
  );
}
