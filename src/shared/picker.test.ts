import { describe, expect, it } from "vitest";
import type { History } from "../storage/history";
import { chooseWeakTopic, pickerTopics, topicSlug, weakTopics } from "./picker";

describe("topicSlug", () => {
  it.each([
    ["Hash Table", "hash-table"],
    ["Heap (Priority Queue)", "heap-priority-queue"],
    ["Depth-First Search", "depth-first-search"],
    ["Two Pointers", "two-pointers"],
  ])("%s → %s", (name, slug) => expect(topicSlug(name)).toBe(slug));
});

const now = Date.UTC(2026, 11, 13);
const attempt = (i: number, opts: { peek?: boolean; ms?: number } = {}) => ({
  id: now - i * 1000,
  review: false,
  ...(opts.peek ? { peekedAt: now - i * 1000 + 10 } : {}),
  ...(opts.ms ? { solvedAt: now - i * 1000 + 20, solveMs: opts.ms } : {}),
});
const history: History = {
  graphs: {
    slug: "graphs",
    meta: { title: "G", frontendId: "1", difficulty: "Medium", topics: ["Graph"] },
    attempts: [attempt(1, { peek: true }), attempt(2, { peek: true }), attempt(3, { ms: 600_000 })],
  },
  arrays: {
    slug: "arrays",
    meta: { title: "A", frontendId: "2", difficulty: "Easy", topics: ["Array"] },
    attempts: [attempt(4, { ms: 300_000 }), attempt(5, { ms: 300_000 }), attempt(6, { ms: 300_000 })],
  },
  dp: {
    slug: "dp",
    meta: { title: "D", frontendId: "3", difficulty: "Hard", topics: ["Dynamic Programming"] },
    attempts: [attempt(7, { ms: 1_800_000 }), attempt(8, { ms: 1_800_000 }), attempt(9, { ms: 1_800_000 })],
  },
};

describe("weakTopics", () => {
  it("puts the most-peeked topic first, then the slowest", () => {
    const names = weakTopics(history).map((t) => t.name);
    expect(names[0]).toBe("Graph");
    expect(names[1]).toBe("Dynamic Programming");
    expect(names).not.toContain("Array");
  });
  it("explains why", () => {
    expect(weakTopics(history)[0].reason).toBe("you peeked on 2 of 3 attempts");
  });
});

describe("chooseWeakTopic", () => {
  it("favours the weakest topic", () => {
    expect(chooseWeakTopic(history, () => 0)?.name).toBe("Graph");
  });
  it("returns null with no history", () => {
    expect(chooseWeakTopic({})).toBeNull();
  });
});

describe("pickerTopics", () => {
  it("lists your topics first, then common ones, without repeats", () => {
    const topics = pickerTopics(history);
    expect(topics.slice(0, 3)).toEqual(["Array", "Dynamic Programming", "Graph"]);
    expect(new Set(topics).size).toBe(topics.length);
  });
});
