import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { matchesAudit, resetSettingsMock, settingsApi } from "@/lib/api/settings";
import { FindProvider } from "@/components/search/find";
import { SettingsScreen } from "../settings-screen";
import { renderWithProviders } from "./test-utils";

const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/settings",
}));

beforeEach(() => resetSettingsMock());

describe("audit search (mock of GET /audit?q=)", () => {
  it("matches actor, action, object and approver", async () => {
    const find = async (q: string) => (await settingsApi.audit({ q })).items.map((a) => a.action);
    expect(await find("bank-change")).toEqual(["Held suspicious bank-change email"]);
    expect(await find("EXP-0415 neha")).toContain("Approved packing list v3");
    const ai = (await settingsApi.audit({ q: "ai whatsapp" })).items;
    expect(ai.length).toBeGreaterThan(0);
    expect(ai.every((a) => a.actor === "ai")).toBe(true);
    expect(matchesAudit({ id: "x", at: "", actor: "system", actor_name: null, action: "Imported", shipment_ref: null, approved_by: null }, "system imported")).toBe(true);
  });
});

describe("Settings ⌘F", () => {
  it("filters the team by name, email and role", async () => {
    nav.search = "tab=team";
    renderWithProviders(<FindProvider><SettingsScreen /></FindProvider>);
    expect(await screen.findByText("Neha Shah")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search team" }), "arjun");
    await waitFor(() => expect(screen.queryByText("Neha Shah")).toBeNull());
    expect(screen.getByText("Arjun Rao")).toBeInTheDocument();
  });

  it("filters the audit log", async () => {
    nav.search = "tab=audit";
    renderWithProviders(<FindProvider><SettingsScreen /></FindProvider>);
    const table = await screen.findByRole("table");
    expect(within(table).getByText("Approved BL correction request")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search audit log" }), "bank-change");
    await waitFor(() => expect(within(screen.getByRole("table")).queryByText("Approved BL correction request")).toBeNull());
    expect(within(screen.getByRole("table")).getByText("Held suspicious bank-change email")).toBeInTheDocument();
  });

  it("has no search field on tabs without records, so ⌘F opens the find bar", async () => {
    nav.search = "tab=company";
    renderWithProviders(<FindProvider><SettingsScreen /></FindProvider>);
    await screen.findByRole("tabpanel");
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});
