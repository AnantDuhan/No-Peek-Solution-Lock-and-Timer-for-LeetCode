import { describe, expect, it } from "vitest";
import type { History, ProblemRecord } from "./history";
import { BUCKET_KEY, mergeHistories, packHistory, unpackHistory } from "./syncCodec";

const DAY = 864e5;
const now = Date.UTC(2026, 11, 13);

function record(slug: string, i: number, attempts = 3): ProblemRecord {
  return {
    slug,
    meta: { title: `Problem ${slug}`, frontendId: String(i), difficulty: ["Easy", "Medium", "Hard"][i % 3], topics: ["Array", "Hash Table"] },
    attempts: Array.from({ length: attempts }, (_, k) => {
      const id = now - (i * 5 + k) * DAY + 123 + k;
      return k % 2
        ? { id, review: true, peekedAt: id + 61_000, solvedAt: id + 900_500, solveMs: 830_250, wrongSubmissions: 2 }
        : { id, review: false, hintedAt: id + 30_000, hintsUsed: 2, solvedAt: id + 600_000, solveMs: 600_000, wrongSubmissions: 0 };
    }),
    review: { step: 2, dueAt: now + 3 * DAY, changedAt: now - DAY },
    note: { text: "Sort, then sweep with two pointers", at: now - DAY },
  };
}

const sizeOf = (key: string, value: unknown) => key.length + new TextEncoder().encode(JSON.stringify(value)).length;

describe("pack and unpack", () => {
  const history: History = { "two-sum": record("two-sum", 1), "lru-cache": record("lru-cache", 2) };
  const back = unpackHistory(packHistory(history).items);

  it("keeps attempt ids exact", () => {
    expect(back["two-sum"].attempts.map((a) => a.id)).toEqual(history["two-sum"].attempts.map((a) => a.id));
  });
  it("keeps solve details to the second", () => {
    expect(back["lru-cache"].attempts[1]).toMatchObject({ solveMs: 830_000, wrongSubmissions: 2, review: true });
  });
  it("keeps hints", () => {
    expect(back["lru-cache"].attempts[0]).toMatchObject({ hintsUsed: 2 });
    expect(back["lru-cache"].attempts[0].hintedAt).toBeDefined();
  });
  it("keeps the note and the problem details", () => {
    expect(back["two-sum"].note?.text).toBe("Sort, then sweep with two pointers");
    expect(back["two-sum"].meta).toMatchObject({ difficulty: "Medium", topics: ["Array", "Hash Table"] });
  });
  it("doesn't duplicate attempts when merged with the original", () => {
    expect(mergeHistories(history, back)["two-sum"].attempts).toHaveLength(3);
  });
  it("reads attempts written before hints existed", () => {
    const old = { [BUCKET_KEY(0)]: [["two-sum", 0, [[(now).toString(36), 0, -1, 600, 600, 0]], 0]] };
    expect(unpackHistory(old)["two-sum"].attempts[0]).toMatchObject({ id: now, solveMs: 600_000 });
    expect(unpackHistory(old)["two-sum"].attempts[0].hintedAt).toBeUndefined();
  });
});

describe("mergeHistories", () => {
  it("combines problems from two computers", () => {
    const merged = mergeHistories({ a: record("a", 1) }, { b: record("b", 2) });
    expect(Object.keys(merged).sort()).toEqual(["a", "b"]);
  });

  it("lets the newest review decision win", () => {
    const older = record("a", 1);
    const newer = { ...record("a", 1), review: { step: 0, dueAt: now + DAY, changedAt: now } };
    expect(mergeHistories({ a: older }, { a: newer }).a.review?.dueAt).toBe(now + DAY);
    expect(mergeHistories({ a: newer }, { a: older }).a.review?.dueAt).toBe(now + DAY);
  });

  it("lets the newest note win, including a cleared one", () => {
    const cleared = { ...record("a", 1), note: { text: "", at: now } };
    expect(mergeHistories({ a: record("a", 1) }, { a: cleared }).a.note?.text).toBe("");
  });

  it("joins what each computer knew about one attempt", () => {
    const id = now - DAY;
    const a: History = { x: { slug: "x", attempts: [{ id, review: false, hintedAt: id + 5, hintsUsed: 1 }] } };
    const b: History = { x: { slug: "x", attempts: [{ id, review: false, hintsUsed: 3, solvedAt: id + 9, solveMs: 9 }] } };
    expect(mergeHistories(a, b).x.attempts[0]).toMatchObject({ hintedAt: id + 5, hintsUsed: 3, solvedAt: id + 9 });
  });

  it("drops attempts from before a delete", () => {
    const merged = mergeHistories({ a: record("a", 1) }, {}, now + 1);
    expect(merged).toEqual({});
  });
});

describe("fitting Chrome's sync quota", () => {
  const big: History = {};
  for (let i = 0; i < 2000; i++) big[`problem-number-${i}`] = record(`problem-number-${i}`, i, 2 + (i % 4));
  const packed = packHistory(big);
  const sizes = Object.entries(packed.items).map(([k, v]) => sizeOf(k, v));

  it("keeps every item under 8 KB and the total under 100 KB", () => {
    expect(Math.max(...sizes)).toBeLessThan(8192);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(100_000);
  });
  it("keeps the most recently practised problems", () => {
    const kept = new Set(Object.values(packed.items).flat().map((p) => p[0]));
    expect(kept.has("problem-number-0")).toBe(true);
    expect(packed.synced).toBeGreaterThan(250);
    expect(packed.total).toBe(2000);
  });
});
