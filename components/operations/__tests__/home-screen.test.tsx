import { cleanup, configure, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/components/patterns/__tests__/utils";
import { mockSession, resetOperationsMock } from "@/lib/api/operations";
import { HomeScreen } from "../home-screen";

const perms = vi.hoisted(() => ({ granted: new Set<string>() }));
vi.mock("@/lib/permissions", async (orig) => {
  const real = await orig<typeof import("@/lib/permissions")>();
  return { ...real, usePermission: (p: string | readonly string[]) => (Array.isArray(p) ? p.every((x) => perms.granted.has(x)) : perms.granted.has(p as string)) };
});
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/",
}));

afterEach(() => {
  cleanup();
  mockSession.reset();
});
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 8_000 });

beforeEach(() => resetOperationsMock());

describe("HomeScreen (HOM-01)", () => {
  it("someone who can create shipments gets New shipment, Import and the tasks tile's New task", async () => {
    perms.granted = new Set(["trade:read", "trade:write", "finance:read"]);
    renderWithProviders(<HomeScreen />);
    expect(await screen.findByRole("link", { name: "New shipment" })).toHaveAttribute("href", "/shipments?new=1");
    expect(screen.getByRole("link", { name: "Import from Excel" })).toBeInTheDocument();
    const tile = (await screen.findByRole("heading", { name: "My tasks due" })).closest("section") as HTMLElement;
    expect(await within(tile).findByRole("link", { name: "New task" })).toHaveAttribute("href", "/tasks?new=1");
  });

  it("a read-only role sees the day but no create actions and no complete boxes", async () => {
    perms.granted = new Set(["trade:read"]);
    renderWithProviders(<HomeScreen />);
    await screen.findByRole("heading", { name: "At risk" });
    expect(screen.queryByRole("link", { name: "New shipment" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Import from Excel" })).toBeNull();
    const tile = (await screen.findByRole("heading", { name: "My tasks due" })).closest("section") as HTMLElement;
    expect(within(tile).queryByRole("link", { name: "New task" })).toBeNull();
    for (const box of within(tile).queryAllByRole("checkbox")) expect(box).toBeDisabled();
  });
});
