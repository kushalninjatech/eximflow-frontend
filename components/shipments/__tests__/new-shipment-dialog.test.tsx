import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetShipmentsMock } from "@/lib/api/shipments/legacy";
import { ToastProvider } from "@/components/ui/toast";
import { NewShipmentDialog } from "../new-shipment-dialog";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }) }));

function renderDialog() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <NewShipmentDialog open onClose={() => {}} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return within(screen.getByRole("dialog", { hidden: true }));
}

beforeEach(() => {
  resetShipmentsMock();
  push.mockReset();
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

describe("New shipment", () => {
  it("says what's missing and focuses the first invalid field", async () => {
    const dlg = renderDialog();
    fireEvent.click(dlg.getByRole("button", { name: "Create shipment", hidden: true }));
    expect(dlg.getByText("Pick the buyer for this shipment, or add a new one.")).toBeInTheDocument();
    expect(dlg.getByText(/Describe the cargo/)).toBeInTheDocument();
    expect(document.activeElement).toBe(dlg.getByRole("combobox", { name: "Customer", hidden: true }));
  });

  it("asks for a valid UN number and class when the cargo is dangerous goods", async () => {
    const dlg = renderDialog();
    const customer = dlg.getByRole("combobox", { name: "Customer", hidden: true });
    fireEvent.change(customer, { target: { value: "Fjord Paints AS" } });
    fireEvent.click(await dlg.findByText("+ Add new buyer “Fjord Paints AS”", undefined));
    fireEvent.change(dlg.getByLabelText("Cargo"), { target: { value: "Paint, 40 drums" } });
    fireEvent.click(dlg.getByRole("switch", { name: /Dangerous goods/, hidden: true }));
    fireEvent.change(dlg.getByLabelText("UN number"), { target: { value: "12" } });
    fireEvent.click(dlg.getByRole("button", { name: "Create shipment", hidden: true }));
    expect(dlg.getByText("A UN number is 4 digits, e.g. 1173.")).toBeInTheDocument();
    expect(dlg.getByText("Pick the IMDG class.")).toBeInTheDocument();
    expect(document.activeElement).toBe(dlg.getByLabelText("UN number"));
    expect(dlg.queryByText(/Pick the buyer/)).toBeNull();
  });

  it("shows how many documents the rule packs need, live, and creates the shipment", async () => {
    const dlg = renderDialog();
    const line = () => dlg.getByText(/Rule packs will require/).textContent;
    const before = line();
    fireEvent.click(dlg.getByRole("radio", { name: "Pharma", hidden: true }));
    expect(line()).not.toBe(before);
    expect(line()).toMatch(/Pharma → EU/);

    const customer = dlg.getByRole("combobox", { name: "Customer", hidden: true });
    fireEvent.focus(customer);
    fireEvent.change(customer, { target: { value: "Nordtex" } });
    await waitFor(() => expect(screen.getByRole("option", { name: /Nordtex GmbH/, hidden: true })).toBeInTheDocument());
    fireEvent.keyDown(customer, { key: "Enter" });
    expect(customer).toHaveValue("Nordtex GmbH");
    fireEvent.change(dlg.getByLabelText("Cargo"), { target: { value: "Ibuprofen API, 4 MT" } });
    fireEvent.change(dlg.getByLabelText(/Order value/), { target: { value: "12,500.5" } });
    fireEvent.click(dlg.getByRole("button", { name: "Create shipment", hidden: true }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/shipments/EXP-0430"));
  });
});
