import { beforeEach, describe, expect, it } from "vitest";
import { applyEvent, purserApi, resetPurserMock, type AnswerBlock, type PurserEvent } from "@/lib/api/purser/legacy";
import { findSeed, genericAnswer } from "@/lib/api/purser/legacy/fixtures";
import { frameToEvent, replayAnswer, tokenize } from "@/lib/api/purser/legacy/stream";

beforeEach(() => resetPurserMock());

async function collect(it: AsyncIterable<PurserEvent>) {
  const out: PurserEvent[] = [];
  for await (const ev of it) out.push(ev);
  return out;
}

describe("stream helpers", () => {
  it("tokenizes without losing text", () => {
    const text = "Two shipments are at risk of missing their vessel.";
    expect(tokenize(text).join("")).toBe(text);
    expect(tokenize(text).length).toBeGreaterThan(1);
  });

  it("folds tokens into the trailing text block and keeps structured blocks whole", () => {
    let b: AnswerBlock[] = [];
    b = applyEvent(b, { type: "token", text: "Hello " });
    b = applyEvent(b, { type: "token", text: "world" });
    b = applyEvent(b, { type: "block", block: { type: "note", text: "n" } });
    b = applyEvent(b, { type: "token", text: "Again" });
    expect(b).toEqual([{ type: "text", text: "Hello world" }, { type: "note", text: "n" }, { type: "text", text: "Again" }]);
  });

  it("replays an answer to exactly its blocks, and stops on abort", async () => {
    const blocks: AnswerBlock[] = [{ type: "text", text: "One two three." }, { type: "text", text: "Four." }, { type: "note", text: "x" }];
    let acc: AnswerBlock[] = [];
    for await (const ev of replayAnswer({ steps: ["a"], blocks }, { stepMs: 0, tokenMs: 0 })) acc = applyEvent(acc, ev);
    expect(acc).toEqual(blocks);

    const ac = new AbortController();
    const seen: PurserEvent[] = [];
    for await (const ev of replayAnswer({ steps: [], blocks }, { stepMs: 0, tokenMs: 0, signal: ac.signal })) {
      seen.push(ev);
      ac.abort();
    }
    expect(seen).toHaveLength(1);
  });

  it("maps SSE frames for this conversation only", () => {
    expect(frameToEvent({ type: "purser_token", conversation_id: "c1", text: "hi" } as never, "c1")).toEqual({ type: "token", text: "hi" });
    expect(frameToEvent({ type: "purser_token", conversation_id: "c2", text: "hi" } as never, "c1")).toBeNull();
    expect(frameToEvent({ type: "approvals_changed" }, "c1")).toBeNull();
  });
});

describe("seeded and generic answers", () => {
  it("matches the design's prompts", () => {
    expect(findSeed("What could miss the vessel this week?")?.key).toBe("vessel");
    expect(findSeed("Which payments are overdue?")?.key).toBe("overdue");
    expect(findSeed("Summarise today for my manager")?.key).toBe("manager");
    expect(findSeed("Draft January price list")?.key).toBe("pricelist");
    expect(findSeed("Incentives pending for Q3")?.key).toBe("incentives");
    expect(findSeed("Compare forwarder quotes")?.key).toBe("quotes");
    expect(findSeed("Why was EXP-0377 delayed?")?.key).toBe("exp0377");
    expect(findSeed("Chase the forwarder on the DG declaration for 0418 and tell the buyer the ETD is on track.")?.key).toBe("chase");
  });

  it("generic answers say where Purser would look and invent no figures", () => {
    const g = genericAnswer("What is the status of EXP-0402 documents?");
    const text = g.blocks.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join(" ");
    expect(text).toContain("EXP-0402");
    expect(text).toMatch(/documents with their check findings/);
    expect(text).not.toMatch(/\$|₹|\d+%/);
    const sources = g.blocks.find((b) => b.type === "sources");
    expect(sources && sources.type === "sources" && sources.items.map((s) => s.href)).toContain("/shipments/EXP-0402");
  });
});

describe("purser mock adapter", () => {
  it("creates a conversation, streams an answer and stores it", async () => {
    const c = await purserApi.createConversation({ title: "Which payments are overdue?" });
    const events = await collect(purserApi.send(c.id, "Which payments are overdue?"));
    expect(events[0].type).toBe("step");
    expect(events.some((e) => e.type === "token")).toBe(true);
    const done = events.at(-1);
    expect(done?.type).toBe("done");
    const stored = await purserApi.conversation(c.id);
    expect(stored.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(JSON.stringify(stored.messages[1].blocks)).toContain("INV/26-27/0355");
    expect((await purserApi.conversations())[0].id).toBe(c.id);
  });

  it("keeps the partial answer when stopped", async () => {
    const c = await purserApi.createConversation({ title: "q" });
    const ac = new AbortController();
    let tokens = 0;
    for await (const ev of purserApi.send(c.id, "Compare forwarder quotes", ac.signal)) {
      if (ev.type === "token" && ++tokens === 2) ac.abort();
    }
    const stored = await purserApi.conversation(c.id);
    expect(stored.messages[1].status).toBe("stopped");
    expect(stored.messages[1].blocks).toHaveLength(1);
  });

  it("approves drafted actions from the answer", async () => {
    const c = await purserApi.approveActions("conv-vessel", ["apr-purser-wa-0418", "apr-purser-email-0418"]);
    const block = c.messages[3].blocks?.find((b) => b.type === "actions");
    expect(block?.type === "actions" && block.items.map((i) => i.status)).toEqual(["sent", "sent", "scheduled"]);
  });
});
