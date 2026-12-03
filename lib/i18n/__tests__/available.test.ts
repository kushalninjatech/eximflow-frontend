import { join } from "node:path";
import { createElement, type ComponentProps, type FunctionComponent, type ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }), usePathname: () => "/settings/profile", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/shell/session", () => ({
  useShellSession: () => ({
    user: { name: "Asha Rao", email: "asha@example.test", initials: "AR", role: "owner", timeZone: "Asia/Kolkata" },
    workspace: { name: "Demo Exports" },
    workspaces: [],
  }),
  useSignOut: () => () => {},
}));
// A locale still being translated: Japanese with two of the 28 namespaces.
vi.mock("@/messages/ja", () => ({ default: { common: { actions: { save: "変更を保存" } }, shell: { userMenu: { language: "言語" } } } }));

import { AVAILABLE_LOCALES } from "@/lib/i18n/available.gen";
import { LOCALES, LOCALE_NAMES, PICKER_LOCALES, cookieLocale, isMachineTranslated } from "@/lib/i18n/config";
import { enMessages, loadMessages, type Messages } from "@/lib/i18n/messages";
import { makeTranslator } from "@/lib/i18n/translator";
import { I18nProvider } from "@/lib/i18n/provider";
import { UserMenuBody } from "@/components/shell/user-menu";
import { ProfileScreen } from "@/components/shell/profile-screen";
import { Providers } from "@/components/ui/__tests__/helpers";
import { completeLocales, generate } from "@/scripts/gen-locales.mjs";

const NOTE = "Machine-translated — review in progress";

// createElement takes children as arguments; these views of the wrappers make `children` optional in props.
const Wrap = Providers as unknown as FunctionComponent<{ children?: ReactNode }>;
const Provide = I18nProvider as unknown as FunctionComponent<Omit<ComponentProps<typeof I18nProvider>, "children"> & { children?: ReactNode }>;

function inLocale(locale: (typeof LOCALES)[number], messages: Messages, children: ReactNode) {
  return createElement(Wrap, null, createElement(Provide, { locale, messages }, children));
}

function optionNames(select: HTMLElement) {
  return within(select)
    .getAllByRole("option")
    .map((o) => o.textContent);
}

describe("AC3 the picker offers English and complete locales only", () => {
  it("computes complete locales from the file system: today es, fr and ar", () => {
    expect(completeLocales(join(process.cwd(), "messages"))).toEqual(["ar", "es", "fr"]);
    expect([...AVAILABLE_LOCALES]).toEqual(["ar", "es", "fr"]);
    expect(PICKER_LOCALES).toEqual(["en", "es", "fr", "ar"]);
    // available.gen.ts is what the generator would write now.
    const fresh = [...generate(process.cwd())].find(([path]) => path.endsWith("lib/i18n/available.gen.ts"))?.[1];
    expect(fresh).toContain('AVAILABLE_LOCALES: readonly Locale[] = ["ar", "es", "fr"];');
  });

  it("leaves out a locale with only some namespace files", () => {
    // fixture: en has common/shell/print; es has all three; ja only common and shell
    expect(completeLocales(join(process.cwd(), "lib/i18n/__tests__/fixtures/partial/messages"))).toEqual(["es"]);
  });

  it("lists English · Español · Français · العربية in the user menu", async () => {
    render(inLocale("en", enMessages, createElement(UserMenuBody, { onDone: () => {} })));
    expect(optionNames(screen.getByRole("combobox", { name: /Language/ }))).toEqual(["English", "Español", "Français", "العربية"]);
  });

  it("lists the same in Settings › Profile", () => {
    render(inLocale("en", enMessages, createElement(ProfileScreen)));
    expect(optionNames(screen.getByRole("combobox", { name: /^Language/ }))).toEqual(["English", "Español", "Français", "العربية"]);
  });

  it("still loads an unlisted, incomplete locale forced by cookie, with English filling the gaps", async () => {
    expect(cookieLocale("ja")).toBe("ja");
    const ja = await loadMessages("ja");
    expect(ja.common.actions.save).toBe("変更を保存");
    expect(ja.common.actions.cancel).toBe(enMessages.common.actions.cancel);
    expect(ja.shipments).toEqual(enMessages.shipments);
    const t = makeTranslator("common", "ja", ja);
    expect(t("actions.save")).toBe("変更を保存");
    expect(t("actions.cancel")).toBe("Cancel");

    render(inLocale("ja", ja, createElement(UserMenuBody, { onDone: () => {} })));
    const picker = screen.getByRole("combobox", { name: /言語/ });
    expect(optionNames(picker)).not.toContain(LOCALE_NAMES.ja);
  });
});

describe("AC4 machine-translated locales say so", () => {
  it("marks every non-English locale machine-translated (messages/<locale>/_meta.json)", () => {
    expect(isMachineTranslated("en")).toBe(false);
    for (const l of ["es", "fr", "ar", "de", "zh-Hans", "zh-Hant", "pt-BR", "ja", "ko", "vi", "th", "id", "ms", "tr"] as const) expect(isMachineTranslated(l)).toBe(true);
  });

  it("shows the note under the language in the user menu", async () => {
    const { unmount } = render(inLocale("en", enMessages, createElement(UserMenuBody, { onDone: () => {} })));
    expect(screen.queryByText(NOTE)).toBeNull();
    unmount();

    const es = await loadMessages("es");
    render(inLocale("es", es, createElement(UserMenuBody, { onDone: () => {} })));
    expect(screen.getByText(es.shell.language.machineTranslated)).toBeInTheDocument();
    expect(es.shell.language.machineTranslated).not.toBe(NOTE); // translated, English in en
  });

  it("shows the note under Language in Settings › Profile", async () => {
    const { unmount } = render(inLocale("en", enMessages, createElement(ProfileScreen)));
    expect(screen.queryByText(NOTE)).toBeNull();
    unmount();

    const ja = await loadMessages("ja");
    render(inLocale("ja", ja, createElement(ProfileScreen)));
    // ja has no settings namespace yet: the English note shows.
    expect(await screen.findByText(NOTE)).toBeInTheDocument();
  });
});
