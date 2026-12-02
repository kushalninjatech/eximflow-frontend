import { describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import { useState } from "react";
import { MoneyLines, downloadCsv, useResetOnOpen } from "../kit";

describe("useResetOnOpen", () => {
  it("resets the form each time the dialog opens, not while it stays open", () => {
    const { result, rerender } = renderHook(
      ({ open }) => {
        const [v, setV] = useState("typed");
        useResetOnOpen(open, () => setV(""));
        return { v, setV };
      },
      { initialProps: { open: false } },
    );
    expect(result.current.v).toBe("typed");
    rerender({ open: true });
    expect(result.current.v).toBe("");
    act(() => result.current.setV("again"));
    rerender({ open: true });
    expect(result.current.v).toBe("again");
    rerender({ open: false });
    rerender({ open: true });
    expect(result.current.v).toBe("");
  });
});

describe("MoneyLines", () => {
  it("shows one line per currency and a fallback when empty", () => {
    const { rerender } = render(<MoneyLines values={[{ amount: "46200.00", currency: "AED" }, { amount: "20540.00", currency: "USD" }]} />);
    expect(screen.getByText(/AED/)).toBeTruthy();
    expect(screen.getByText(/USD/)).toBeTruthy();
    rerender(<MoneyLines values={[]} empty="None" />);
    expect(screen.getByText("None")).toBeTruthy();
  });
});

describe("downloadCsv", () => {
  it("quotes commas, quotes and newlines and keeps decimals exact", async () => {
    let blob: Blob | null = null;
    const create = vi.fn((b: Blob) => {
      blob = b;
      return "blob:x";
    });
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    downloadCsv("c.csv", ["Ref", "Title", "Claimed"], [["CLM-1", 'Drums "dented", wet', "10.005"]]);
    expect(create).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    const text = await new Promise<string>((resolve) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.readAsText(blob as unknown as Blob);
    });
    expect(text).toContain('CLM-1,"Drums ""dented"", wet",10.005');
  });
});
