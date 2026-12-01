import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { keyParts, useShortcut, useShortcutListener, useShortcuts } from "@/components/shell/shortcuts";

function Harness({ onK, onSeq, onHelp }: { onK: () => void; onSeq: () => void; onHelp: () => void }) {
  useShortcutListener();
  useShortcut({ id: "k", keys: "mod+k", group: "general", label: "Palette", run: onK, allowInInput: true });
  useShortcut({ id: "seq", keys: "g s", group: "navigation", label: "Go to Shipments", run: onSeq });
  useShortcut({ id: "help", keys: "?", group: "general", label: "Help", run: onHelp });
  useShortcut({ id: "listed", keys: "j", group: "lists", label: "Next row" });
  const all = useShortcuts();
  return (
    <div>
      <input aria-label="field" />
      <ul>
        {all.map((s) => (
          <li key={s.id}>{s.label}</li>
        ))}
      </ul>
    </div>
  );
}

describe("shortcut registry", () => {
  it("formats keys for Apple and other keyboards", () => {
    expect(keyParts("mod+shift+k", true)).toEqual([["⌘", "⇧", "K"]]);
    expect(keyParts("mod+k", false)).toEqual([["Ctrl", "K"]]);
    expect(keyParts("g s", true)).toEqual([["G"], ["S"]]);
  });

  it("registers, runs and lists shortcuts", () => {
    const onK = vi.fn();
    const onSeq = vi.fn();
    const onHelp = vi.fn();
    const { getByText, getByLabelText, unmount } = render(<Harness onK={onK} onSeq={onSeq} onHelp={onHelp} />);
    expect(getByText("Next row")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(onK).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document.body, { key: "g" });
    fireEvent.keyDown(document.body, { key: "s" });
    expect(onSeq).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document.body, { key: "?", shiftKey: true });
    expect(onHelp).toHaveBeenCalledTimes(1);

    // Typing in a field: plain keys stay text, mod-combos with allowInInput still work.
    const field = getByLabelText("field");
    fireEvent.keyDown(field, { key: "?", shiftKey: true });
    expect(onHelp).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(field, { key: "k", ctrlKey: true });
    expect(onK).toHaveBeenCalledTimes(2);

    act(() => unmount());
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(onK).toHaveBeenCalledTimes(2);
  });
});
