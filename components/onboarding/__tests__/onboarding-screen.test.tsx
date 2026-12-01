import { cleanup, configure, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetOnboardingMock } from "@/lib/api/onboarding/legacy";
import { resetSettingsMock } from "@/lib/api/settings";
import { renderWithProviders } from "@/components/settings/__tests__/test-utils";
import { OnboardingScreen } from "../onboarding-screen";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push }),
  usePathname: () => "/onboarding",
}));

afterEach(() => cleanup());
vi.setConfig({ testTimeout: 30_000 });
// The machine is shared with parallel runs; give async queries headroom.
configure({ asyncUtilTimeout: 8_000 });

beforeEach(() => {
  resetSettingsMock();
  resetOnboardingMock();
  nav.replace.mockReset();
  vi.spyOn(window.history, "replaceState").mockImplementation((_d, _u, url) => nav.replace(String(url)));
  nav.push.mockReset();
  window.scrollTo = vi.fn();
});

describe("OnboardingScreen", () => {
  it("validates the company step from the country pack before moving on", async () => {
    nav.search = "";
    renderWithProviders(<OnboardingScreen />);
    const gstin = await screen.findByLabelText("GSTIN");
    expect(screen.getByLabelText("IEC")).toHaveValue("AABCM1234F");
    // Sidebar describes the step with the pack's own identifiers.
    expect(screen.getByText("IEC, GSTIN, PAN, AD code (bank), addresses")).toBeInTheDocument();
    await userEvent.clear(gstin);
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Enter your GSTIN")).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();
    await userEvent.type(gstin, "27AABCM1234F1Z5");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/onboarding?step=connect"));
  });

  it("deep-links to import, maps a CSV and confirms after the ambiguous column is chosen", async () => {
    nav.search = "step=import";
    renderWithProviders(<OnboardingScreen />);
    expect(screen.getByRole("heading", { level: 1, name: "Bring in your parties and products" })).toBeVisible();
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File(["Company Name,Country,Notify\nNordhavn Trading ApS,DK,Same as buyer\n"], "parties.csv", { type: "text/csv" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText("Mapped 2 of 3 columns.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Company Name maps to" })).toHaveTextContent("Legal name");
    expect(screen.getByRole("combobox", { name: "Notify maps to" })).toHaveTextContent("Needs your choice…");

    // Continue with an unresolved column is blocked.
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Pick what “Notify” maps to.")).toBeInTheDocument();
    expect(nav.replace).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("combobox", { name: "Notify maps to" }));
    await userEvent.click(screen.getByRole("option", { name: "Notify party" }));
    await userEvent.click(screen.getByRole("button", { name: /Confirm mapping & import/ }));
    expect(await screen.findByText("Imported 1 parties.")).toBeInTheDocument();
  });

  it("requires a lane and finishes on the team step", async () => {
    nav.search = "step=lanes";
    const view = renderWithProviders(<OnboardingScreen />);
    for (const n of [/DG chemicals/, /Pharma API/, /Textiles/]) await userEvent.click(await screen.findByRole("button", { name: n }));
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Pick at least one lane, or skip this step for now.")).toBeInTheDocument();

    view.unmount();
    nav.search = "step=team";
    renderWithProviders(<OnboardingScreen />);
    await userEvent.type(screen.getByLabelText("Teammate 1 email"), "bad");
    await userEvent.click(screen.getByRole("button", { name: "Open my workspace" }));
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Teammate 1 email"));
    await userEvent.type(screen.getByLabelText("Teammate 1 email"), "meera@meridian.example");
    await userEvent.click(screen.getByRole("button", { name: "Open my workspace" }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/"));
  });
});
