import { beforeEach, describe, expect, it } from "vitest";
import { integrationsApi, resetIntegrationsMock } from "@/lib/api/integrations/legacy";
import { integrationsFixture } from "@/lib/api/integrations/legacy/fixtures";
import { ago, connectedCount, cta, footerMeta, visibleIntegrations } from "@/components/integrations/view";

const find = async (provider: string) => (await integrationsApi.list()).items.find((i) => i.provider === provider)!;

describe("integrations mock adapter", () => {
  beforeEach(() => resetIntegrationsMock());

  it("connects a provider and persists it", async () => {
    const res = await integrationsApi.connect("outlook");
    expect(res.redirect_url).toBeNull();
    expect(res.integration?.status).toBe("connected");
    expect((await find("outlook")).status).toBe("connected");
  });

  it("reconnect clears the error", async () => {
    expect((await find("icegate")).error).not.toBeNull();
    await integrationsApi.connect("icegate");
    const i = await find("icegate");
    expect(i.status).toBe("connected");
    expect(i.error).toBeNull();
  });

  it("disconnects, but never a built-in import", async () => {
    await integrationsApi.disconnect("gmail");
    expect((await find("gmail")).status).toBe("not_connected");
    await expect(integrationsApi.disconnect("excel")).rejects.toMatchObject({ status: 409 });
  });

  it("refuses to connect a planned integration; waitlist instead", async () => {
    await expect(integrationsApi.connect("bank_feeds")).rejects.toMatchObject({ status: 409 });
    await integrationsApi.joinWaitlist("bank_feeds");
    expect((await find("bank_feeds")).waitlisted).toBe(true);
  });

  it("sync updates last sync for connected providers only", async () => {
    const before = Date.now();
    const i = await integrationsApi.sync("gmail");
    expect(Date.parse(i.last_sync!)).toBeGreaterThanOrEqual(before - 5);
    await expect(integrationsApi.sync("slack")).rejects.toMatchObject({ status: 409 });
  });
});

describe("view helpers", () => {
  const items = integrationsFixture();

  it("counts connected including the featured connector", () => {
    expect(connectedCount(items)).toBe(5);
  });

  it("filters by tab and keeps the featured connector out of the grid", () => {
    expect(visibleIntegrations(items, "all")).toHaveLength(9);
    expect(visibleIntegrations(items, "messaging").map((i) => i.provider)).toEqual(["gmail", "outlook", "whatsapp", "slack"]);
    expect(visibleIntegrations(items, "data").map((i) => i.provider)).toEqual(["excel", "google_drive", "bank_feeds"]);
    expect(visibleIntegrations(items, "logistics").map((i) => i.provider)).toEqual(["container_tracking", "icegate"]);
  });

  it("picks the right call to action", () => {
    const by = (p: string) => items.find((i) => i.provider === p)!;
    expect(cta(by("gmail")).label).toBe("Manage");
    expect(cta(by("outlook")).label).toBe("Connect");
    expect(cta(by("icegate")).label).toBe("Reconnect");
    expect(cta(by("bank_feeds")).label).toBe("Join waitlist");
    expect(cta({ ...by("bank_feeds"), waitlisted: true }).kind).toBe("none");
    expect(cta(by("outlook"), true).label).toBe("Connecting…");
  });

  it("formats footer health", () => {
    const now = Date.now();
    const gmail = items.find((i) => i.provider === "gmail")!;
    expect(footerMeta(gmail, now)).toBe("3 inboxes");
    expect(footerMeta({ ...gmail, last_sync: new Date(now - 10_000).toISOString() }, now)).toBe("just now");
    expect(footerMeta(items.find((i) => i.provider === "icegate")!, now)).toMatch(/^failed \d\d:\d\d$/);
    expect(footerMeta(items.find((i) => i.provider === "outlook")!, now)).toBe("—");
    expect(ago(new Date(now - 4 * 60_000).toISOString(), now)).toBe("4 min ago");
  });
});
