import "@/components/ui/__tests__/helpers";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Providers } from "@/components/ui/__tests__/helpers";
import { resetLocaleContext, setLocaleContext } from "@/lib/locale-context";
import type { DeadlineRead } from "@/lib/api/shipments";
import { DeadlineList } from "../parts/deadline-list";

afterEach(() => resetLocaleContext());

const at = new Date(Date.now() + 30 * 3_600_000).toISOString();
const cutoff = { kind: "cutoff", at, label: "VGM cut-off", ref: "EXP-0425", overdue: false, track: "operations" } as unknown as DeadlineRead;
const invoice = { kind: "invoice", at, label: "Invoice due", ref: "INV-1", overdue: false, track: "money" } as unknown as DeadlineRead;

describe("DeadlineList time zones (plan §7)", () => {
  it("writes a port deadline in the port's zone and the viewer's", () => {
    setLocaleContext({ timeZone: "Europe/Berlin", formatLocale: "en-GB" });
    render(<Providers><DeadlineList deadlines={[cutoff, invoice]} placeZone="Asia/Kolkata" placeLabel="Nhava Sheva" /></Providers>);
    const zones = screen.getAllByTestId("deadline-zones");
    expect(zones).toHaveLength(1); // only the port deadline
    expect(zones[0].textContent).toMatch(/GMT\+5:30|IST/);
    expect(zones[0].textContent).toMatch(/CET|CEST|GMT\+1|GMT\+2/);
  });

  it("writes it once when the viewer is in the port's zone", () => {
    setLocaleContext({ timeZone: "Asia/Kolkata", formatLocale: "en-IN" });
    render(<Providers><DeadlineList deadlines={[cutoff]} placeZone="Asia/Kolkata" /></Providers>);
    expect(screen.getByTestId("deadline-zones").querySelectorAll("span")).toHaveLength(1);
  });
});
