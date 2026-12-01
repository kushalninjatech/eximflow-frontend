import { cleanup, configure, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSettingsMock } from "@/lib/api/settings";
import { SettingsScreen } from "../settings-screen";
import { renderWithProviders } from "./test-utils";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  usePathname: () => "/settings",
}));

afterEach(() => cleanup());
vi.setConfig({ testTimeout: 30_000 });
// The machine is shared with parallel runs; give async queries headroom.
configure({ asyncUtilTimeout: 8_000 });

beforeEach(() => {
  resetSettingsMock();
  nav.replace.mockReset();
  vi.spyOn(window.history, "replaceState").mockImplementation((_d, _u, url) => nav.replace(String(url)));
  // jsdom has no <dialog> modal API
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
});

describe("SettingsScreen", () => {
  it("remembers the tab in the URL", async () => {
    nav.search = "tab=team";
    renderWithProviders(<SettingsScreen />);
    expect(await screen.findByText("Neha Shah")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Numbering" }));
    expect(nav.replace).toHaveBeenCalledWith("/settings?tab=numbering");
  });

  it("company tab swaps tax ids with the country pack and saves", async () => {
    nav.search = "";
    renderWithProviders(<SettingsScreen />);
    const gstin = await screen.findByLabelText("GSTIN");
    await userEvent.clear(gstin);
    await userEvent.type(gstin, "123");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("GSTIN should look like 27AABCM1234F1Z5")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: "Country" }));
    await userEvent.click(screen.getByRole("option", { name: /United States/ }));
    expect(screen.queryByLabelText("GSTIN")).toBeNull();
    await userEvent.type(screen.getByLabelText("EIN"), "12-3456789");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Company details saved")).toBeInTheDocument();
  });

  it("invites a teammate through the dialog and changes a role", async () => {
    nav.search = "tab=team";
    renderWithProviders(<SettingsScreen />);
    await screen.findByText("Neha Shah");
    await userEvent.click(screen.getByRole("button", { name: "Invite teammate" }));
    const dialog = screen.getByRole("dialog", { hidden: true });
    await userEvent.click(within(dialog).getByRole("button", { name: "Send invite", hidden: true }));
    expect(within(dialog).getByText("Enter a valid email address")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Work email"), "kiran@meridian.example");
    await userEvent.click(within(dialog).getByRole("button", { name: "Send invite", hidden: true }));
    expect(await screen.findByText("Invite sent to kiran@meridian.example")).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText("kiran@meridian.example").length).toBeGreaterThan(0));

    await userEvent.click(screen.getByRole("combobox", { name: "Role for Rohan Gupta" }));
    await userEvent.click(screen.getByRole("option", { name: "Accounts" }));
    expect(await screen.findByText("Rohan Gupta is now Accounts")).toBeInTheDocument();
  });

  it("approval limits validate Money input and save", async () => {
    nav.search = "tab=limits";
    renderWithProviders(<SettingsScreen />);
    const ops = await screen.findByLabelText("Logistics lead limit (USD)");
    await userEvent.clear(ops);
    await userEvent.type(ops, "12.345");
    await userEvent.click(screen.getByRole("button", { name: "Save limits" }));
    expect(await screen.findByText("Enter an amount like 25000 or 25000.50")).toBeInTheDocument();
    await userEvent.clear(ops);
    await userEvent.type(ops, "120000");
    expect(screen.getByText("Up to $120,000.00")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save limits" }));
    expect(await screen.findByText("Approval limits saved")).toBeInTheDocument();
  });

  it("numbering previews the next number and blocks going backwards", async () => {
    nav.search = "tab=numbering";
    renderWithProviders(<SettingsScreen />);
    const preview = await screen.findByLabelText("Next Proforma invoice number");
    expect(preview.textContent).toMatch(/^PI\/\d{2}-\d{2}\/089$/);
    const next = screen.getByLabelText(/Proforma invoice next number/i);
    await userEvent.clear(next);
    await userEvent.type(next, "12");
    expect(preview.textContent).toMatch(/\/012$/);
    await userEvent.click(screen.getByRole("button", { name: "Save series" }));
    expect(await screen.findByText("Next number must be above the last number issued")).toBeInTheDocument();
    await userEvent.clear(next);
    await userEvent.type(next, "120");
    await userEvent.click(screen.getByRole("button", { name: "Save series" }));
    expect(await screen.findByText("Numbering series saved")).toBeInTheDocument();
  });

  it("audit log loads more with the cursor; export is requested", async () => {
    nav.search = "tab=audit";
    renderWithProviders(<SettingsScreen />);
    expect(await screen.findByText("Showing 8 entries")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Showing 16 entries")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(await screen.findByText("Export requested — we'll email a link")).toBeInTheDocument();
  });

  it("security tab requests a data export", async () => {
    nav.search = "tab=security";
    renderWithProviders(<SettingsScreen />);
    await userEvent.click(await screen.findByRole("radio", { name: /Documents/ }));
    await userEvent.click(screen.getByRole("button", { name: "Request export" }));
    expect(await screen.findByText("Export requested — we'll email a link")).toBeInTheDocument();
    expect(await screen.findByText(/The link goes to priya@meridian.example and works for 7 days/)).toBeInTheDocument();
  });

  it("billing tab renders the plan", async () => {
    nav.search = "tab=billing";
    renderWithProviders(<SettingsScreen />);
    expect(await screen.findByText("Fleet")).toBeInTheDocument();
    expect(screen.getByText("INV-2026-11")).toBeInTheDocument();
  });
});
