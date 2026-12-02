import "@/components/ui/__tests__/helpers";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { setApiMode } from "@/lib/api/core";
import { setCurrentDemo } from "@/lib/auth/demo";
import { resetShareLinksMock } from "@/lib/api/share-links";
import { Providers } from "@/components/ui/__tests__/helpers";
import { ShareLinkDialog } from "../share-link-dialog";

const SHIP_0418 = { id: "0190f0d4-2000-7000-9000-000000000002", ref: "EXP-2026-0418" };

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
beforeEach(() => {
  setApiMode("mock");
  resetShareLinksMock();
  setCurrentDemo("demo_owner");
});
afterEach(() => {
  setApiMode(null);
  setCurrentDemo(null);
});

describe("SHP-21 share link dialog", () => {
  it("checks the form before sending, then shows the link once", async () => {
    render(
      <Providers>
        <ShareLinkDialog open onClose={() => undefined} shipment={SHIP_0418} />
      </Providers>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Create link" }));
    expect(await screen.findByText("Say who the link is for.")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: /Who it's for/ }), { target: { value: "Creekside clearing desk" } });
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));
    await waitFor(() => expect(screen.getByText("Copy the link now. For security it isn't shown again.")).toBeTruthy());
    expect((screen.getByRole("textbox", { name: "Share link" }) as HTMLInputElement).value).toMatch(/\/s\/[A-Za-z0-9]{32}$/);
  });
});
