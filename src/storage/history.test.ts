import { beforeEach, describe, expect, it, vi } from "vitest";
import { createComputer, installFakeChrome } from "../test/fakeChrome";

const T = Date.UTC(2026, 11, 13, 10);
let history: typeof import("./history");

beforeEach(async () => {
  installFakeChrome();
  createComputer("only");
  vi.resetModules();
  history = await import("./history");
});

describe("hints", () => {
  it("records the highest hint opened and when the first was opened", async () => {
    await history.beginAttempt("p", T, false);
    await history.recordHint("p", T, 1, T + 10);
    await history.recordHint("p", T, 2, T + 20);
    const attempt = (await history.getHistory()).p.attempts[0];
    expect(attempt).toMatchObject({ hintedAt: T + 10, hintsUsed: 2 });
  });

  it("makes a later solve count as 'solved with hints' and keeps the rung", async () => {
    await history.beginAttempt("p", T, false);
    await history.recordHint("p", T, 1, T + 10);
    const { record } = await history.recordSolve("p", T, { solvedAt: T + 100, solveMs: 100, peeked: false, wrongSubmissions: 0 });
    expect(record.review?.step).toBe(1);
  });

  it("ignores hints opened after Accepted", async () => {
    await history.beginAttempt("p", T, false);
    await history.recordSolve("p", T, { solvedAt: T + 100, solveMs: 100, peeked: false, wrongSubmissions: 0 });
    await history.recordHint("p", T, 1, T + 200);
    expect((await history.getHistory()).p.attempts[0].hintedAt).toBeUndefined();
  });
});

describe("notes", () => {
  it("trims, squashes spaces and caps the length", async () => {
    await history.saveNote("p", `  two\n\n pointers ${"x".repeat(300)}`);
    const note = (await history.getHistory()).p.note!;
    expect(note.text.startsWith("two pointers x")).toBe(true);
    expect(note.text.length).toBe(history.NOTE_MAX);
  });

  it("keeps a cleared note as empty text, so clearing syncs", async () => {
    await history.saveNote("p", "trick");
    await history.saveNote("p", "   ");
    expect((await history.getHistory()).p.note?.text).toBe("");
  });

  it("imports the newer note from a file", async () => {
    await history.saveNote("p", "old");
    await history.importHistory({
      history: { p: { slug: "p", attempts: [{ id: T, review: false }], note: { text: "new", at: Date.now() + 1000 } } },
    });
    expect((await history.getHistory()).p.note?.text).toBe("new");
  });
});
