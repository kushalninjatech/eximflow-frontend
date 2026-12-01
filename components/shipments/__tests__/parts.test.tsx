import "@/components/ui/__tests__/helpers";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Providers } from "@/components/ui/__tests__/helpers";
import { mockShipmentsApi, resetShipmentsMock, type ShipmentDetail } from "@/lib/api/shipments";
import { shipmentId } from "@/lib/api/shipments/mock/ids";
import { inlandPaperwork, portTimeZone } from "@/lib/api/shipments/logic";
import { TrackLanes, PhasePill } from "../parts/track-lanes";
import { RequirementChips } from "../parts/requirement-chips";
import { StatusDialog } from "../dialogs/status-dialog";
import type { ShipmentRecordCtx } from "../record/context";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/shipments/EXP-0431", useSearchParams: () => new URLSearchParams() }));

let exp0418: ShipmentDetail;
let exp0431: ShipmentDetail;
beforeAll(async () => {
  exp0418 = await mockShipmentsApi.get(shipmentId(1));
  exp0431 = await mockShipmentsApi.get(shipmentId(2));
});
afterEach(() => resetShipmentsMock());

const ctxOf = (detail: ShipmentDetail): ShipmentRecordCtx => ({ routeKey: detail.ref, id: detail.id, detail, summary: undefined, canWrite: true, canFinance: true, readOnly: false, railVisible: false, href: (tab) => `/shipments/${detail.ref}/${tab}`, open: vi.fn() });

describe("TrackLanes", () => {
  it("names each lane with its state and step, and opens Change status on that track", () => {
    const onOpen = vi.fn();
    render(<Providers><TrackLanes tracks={exp0418.tracks} size="header" onOpen={onOpen} /></Providers>);
    const ops = screen.getByRole("button", { name: /^Operations: Sailed, step 5 of 7/ });
    fireEvent.click(ops);
    expect(onOpen).toHaveBeenCalledWith("ops");
    expect(screen.getAllByRole("button")).toHaveLength(4);
  });

  it("reads 'not applicable' for a regulatory track that doesn't apply", () => {
    const tracks = { ...exp0418.tracks, regulatory: { ...exp0418.tracks.regulatory, state: "not_applicable" as const, label: "Not applicable" } };
    render(<Providers><TrackLanes tracks={tracks} size="row" /></Providers>);
    expect(screen.getByRole("img", { name: "Regulatory: not applicable" })).toBeTruthy();
  });

  it("the phase pill says the phase", () => {
    render(<Providers><PhasePill phase="on_hold" /></Providers>);
    expect(screen.getByText("On hold")).toBeTruthy();
  });
});

describe("RequirementChips", () => {
  it("links a document to the Documents tab and a milestone to the Milestone dialog", () => {
    const onMilestone = vi.fn();
    render(
      <Providers>
        <RequirementChips missing={["document:CI", "milestone:SAILED", "cargo_lines"]} labels={["the commercial invoice approved", "the milestone Sailed", "at least one cargo line"]} actions={{ shipmentKey: "EXP-0418", onMilestone }} />
      </Providers>,
    );
    expect(screen.getByRole("link", { name: /commercial invoice/ }).getAttribute("href")).toBe("/shipments/EXP-0418/documents#doc-CI");
    expect(screen.getByRole("link", { name: /cargo line/ }).getAttribute("href")).toBe("/shipments/EXP-0418/cargo");
    fireEvent.click(screen.getByRole("button", { name: /milestone Sailed/ }));
    expect(onMilestone).toHaveBeenCalledWith("SAILED");
  });
});

describe("SHP-16 Change status", () => {
  it("needs a reason to put a shipment on hold, then moves it", async () => {
    const onClose = vi.fn();
    render(<Providers><StatusDialog ctx={ctxOf(exp0431)} open onClose={onClose} initialTrack="shipment" initialTo="on_hold" onMilestone={vi.fn()} /></Providers>);
    const submit = screen.getByRole("button", { name: "Put on hold" });
    fireEvent.click(submit);
    expect(await screen.findByText("Give a reason of a few words.")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Why is it on hold/), { target: { value: "Buyer asked to wait for the LC amendment" } });
    fireEvent.click(submit);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await mockShipmentsApi.get(exp0431.id)).status).toBe("on_hold");
  });
});

describe("pure helpers", () => {
  it("knows ports' time zones, including multi-zone countries", () => {
    expect(portTimeZone("INNSA")).toBe("Asia/Kolkata");
    expect(portTimeZone("DEHAM")).toBe("Europe/Berlin");
    expect(portTimeZone("USLAX")).toBe("America/Los_Angeles");
    expect(portTimeZone("USSAV")).toBe("America/New_York");
    expect(portTimeZone("XXABC")).toBeNull();
  });

  it("names inland paperwork by country and asks for a permit only where required", () => {
    expect(inlandPaperwork("IN")).toEqual({ noteKey: "IN", permitKey: "IN", permitRequired: true });
    expect(inlandPaperwork("DE")).toEqual({ noteKey: "CMR", permitKey: null, permitRequired: false });
    expect(inlandPaperwork("US").noteKey).toBe("default");
  });

  it("resolves a reference to its shipment id in the mock", async () => {
    expect(await mockShipmentsApi.resolveRef("exp-0418")).toBe(shipmentId(1));
    expect(await mockShipmentsApi.resolveRef("EXP-9999")).toBeNull();
  });
});
