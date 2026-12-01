import { describe, expect, it } from "vitest";
import { approvalsFixture } from "@/lib/api/approvals/legacy/fixtures";
import { chosenOption, ctaLabel } from "../approval-detail";
import { shortDuration } from "../format";

const freight = approvalsFixture().find((a) => a.id === "apr-frt-0421")!;
const bl = approvalsFixture().find((a) => a.id === "apr-bl-0409")!;

describe("approval detail helpers", () => {
  it("defaults to the recommended quote and follows an edited choice", () => {
    expect(chosenOption(freight)).toBe(0);
    expect(ctaLabel(freight)).toBe("Book recommended");
    expect(chosenOption(freight, { option_index: 1 })).toBe(1);
    expect(ctaLabel(freight, { option_index: 1 })).toBe("Book Line A");
    expect(ctaLabel(bl, { body: "x" })).toBe("Approve & send");
  });

  it("formats expiry compactly", () => {
    expect(shortDuration(2 * 3_600_000 + 10 * 60_000)).toBe("2h 10m");
    expect(shortDuration(4 * 3_600_000)).toBe("4h");
    expect(shortDuration(24 * 3_600_000)).toBe("1d");
    expect(shortDuration(-1)).toBe("expired");
  });
});
