import { describe, expect, it } from "vitest";
import { partiesFixture } from "@/lib/api/parties/legacy/fixtures";
import { groupParties } from "../party-groups";

describe("groupParties", () => {
  const rows = partiesFixture().parties;

  it("groups by type in directory order and marks the selection", () => {
    const groups = groupParties(rows, "type", false, "maersk");
    expect(groups.map((g) => [g.label, g.count])).toEqual([
      ["Customers", 9],
      ["Suppliers", 2],
      ["Forwarders", 1],
      ["CHAs", 1],
      ["Banks", 1],
      ["Carriers", 2],
    ]);
    expect(groups.at(-1)!.items.find((i) => i.id === "maersk")?.selected).toBe(true);
  });

  it("groups by channel, with empty groups on request", () => {
    const onlyCustomers = rows.filter((r) => r.type === "customer");
    expect(groupParties(onlyCustomers, "channel", false, null).map((g) => g.key)).toEqual(["email", "whatsapp"]);
    expect(groupParties(onlyCustomers, "channel", true, null).map((g) => g.key)).toEqual(["email", "whatsapp", "portal", "phone"]);
  });

  it("formats money stats compactly", () => {
    const g = groupParties(rows, "type", false, null);
    expect(g[0].items[0].sub).toBe("Shipped, 12 mo $1.26M · Jonas Albrecht");
  });
});
