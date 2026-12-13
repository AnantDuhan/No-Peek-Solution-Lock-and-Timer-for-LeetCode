import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bindTimersToComputers,
  createComputer,
  installFakeChrome,
  on,
  settle,
  sharedSync,
  type FakeComputer,
} from "../test/fakeChrome";

type HistoryModule = typeof import("../storage/history");
type SettingsModule = typeof import("../storage/settings");

interface Laptop {
  computer: FakeComputer;
  history: HistoryModule;
  settings: SettingsModule;
}

/** Each laptop gets its own copy of the modules, as each browser would. */
async function laptop(name: string): Promise<Laptop> {
  const computer = createComputer(name);
  vi.resetModules();
  return on(computer, async () => {
    const history = await import("../storage/history");
    const settings = await import("../storage/settings");
    const sync = await import("./sync");
    sync.startHistorySync();
    computer.install?.();
    return { computer, history, settings };
  });
}

async function flush(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await settle();
    await vi.advanceTimersByTimeAsync(5000);
  }
  await settle();
}

const T = Date.UTC(2026, 11, 13, 10);
const meta = { title: "Two Sum", frontendId: "1", difficulty: "Easy", topics: ["Array"] };

describe("history sync between two computers", () => {
  let a: Laptop;
  let b: Laptop;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"], now: T });
    bindTimersToComputers();
    installFakeChrome();
    a = await laptop("A");
    b = await laptop("B");
    await flush();
  });
  afterEach(() => vi.useRealTimers());

  it("shows a solve from one computer on the other", async () => {
    await on(a.computer, async () => {
      await a.history.saveMeta("two-sum", meta);
      await a.history.beginAttempt("two-sum", T - 600_000, false);
      await a.history.recordSolve("two-sum", T - 600_000, { solvedAt: T, solveMs: 600_000, peeked: false, wrongSubmissions: 1 });
    });
    await flush();
    const onB = await on(b.computer, () => b.history.getHistory());
    expect(onB["two-sum"].attempts[0]).toMatchObject({ id: T - 600_000, solveMs: 600_000 });
    expect(onB["two-sum"].meta?.title).toBe("Two Sum");
  });

  it("keeps attempts made on both computers", async () => {
    await on(a.computer, () => a.history.beginAttempt("two-sum", T - 2000, false));
    await on(b.computer, () => b.history.beginAttempt("lru-cache", T - 1000, false));
    await flush();
    for (const l of [a, b]) {
      const h = await on(l.computer, () => l.history.getHistory());
      expect(Object.keys(h).sort()).toEqual(["lru-cache", "two-sum"]);
    }
  });

  it("syncs notes and hints", async () => {
    await on(a.computer, async () => {
      await a.history.beginAttempt("two-sum", T - 5000, false);
      await a.history.recordHint("two-sum", T - 5000, 1, T - 4000);
      await a.history.saveNote("two-sum", "  Map each value to its index  ");
    });
    await flush();
    const rec = (await on(b.computer, () => b.history.getHistory()))["two-sum"];
    expect(rec.note?.text).toBe("Map each value to its index");
    expect(rec.attempts[0].hintsUsed).toBe(1);
  });

  it("deletes on every computer when history is deleted on one", async () => {
    await on(b.computer, () => b.history.beginAttempt("two-sum", T - 5000, false));
    await flush();
    await on(a.computer, () => a.history.clearHistory());
    await flush();
    expect(await on(b.computer, () => b.history.getHistory())).toEqual({});
    // New practice after the delete syncs again.
    vi.setSystemTime(T + 60_000);
    await on(b.computer, () => b.history.beginAttempt("valid-parentheses", T + 60_000, false));
    await flush();
    expect(Object.keys(await on(a.computer, () => a.history.getHistory()))).toEqual(["valid-parentheses"]);
  });

  it("removes the synced copy when sync is turned off, and each computer keeps its history", async () => {
    await on(a.computer, () => a.history.beginAttempt("two-sum", T - 5000, false));
    await flush();
    await on(a.computer, async () => a.settings.saveSettings({ ...(await a.settings.loadSettings()), syncHistory: false }));
    await flush();
    expect(Object.keys(sharedSync()).filter((k) => /^h/.test(k))).toEqual([]);
    expect(Object.keys(await on(b.computer, () => b.history.getHistory()))).toEqual(["two-sum"]);
    expect(Object.keys(await on(a.computer, () => a.history.getHistory()))).toEqual(["two-sum"]);
  });

  it("reports what it synced", async () => {
    await on(a.computer, () => a.history.beginAttempt("two-sum", T - 5000, false));
    await flush();
    const { syncStatus } = await on(a.computer, () => chrome.storage.local.get("syncStatus"));
    expect(syncStatus).toMatchObject({ synced: 1, total: 1 });
  });
});
