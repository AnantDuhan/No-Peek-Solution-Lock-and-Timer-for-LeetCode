import { describe, expect, it } from "vitest";
import { LADDER_DAYS, isDue, outcomeOf, scheduleAfter, type Attempt } from "./review";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 13, 12);

describe("outcomeOf", () => {
  const base: Attempt = { id: now, review: false };
  it("is clean when solved with no peek or hint", () => {
    expect(outcomeOf({ ...base, solvedAt: now + 1 })).toBe("clean");
  });
  it("is hinted when a hint was opened before solving", () => {
    expect(outcomeOf({ ...base, hintedAt: now + 1, solvedAt: now + 2 })).toBe("hinted");
  });
  it("ignores hints opened after solving", () => {
    expect(outcomeOf({ ...base, solvedAt: now + 1, hintedAt: now + 2 })).toBe("clean");
  });
  it("treats a peek as stronger than a hint", () => {
    expect(outcomeOf({ ...base, hintedAt: now + 1, peekedAt: now + 2, solvedAt: now + 3 })).toBe("assisted");
  });
  it("is gave-up when peeked and never solved", () => {
    expect(outcomeOf({ ...base, peekedAt: now + 1 })).toBe("gave-up");
  });
  it("is unfinished with neither", () => {
    expect(outcomeOf({ ...base, hintedAt: now + 1 })).toBe("unfinished");
  });
});

describe("scheduleAfter", () => {
  it("skips the 1-day rung on a first clean solve", () => {
    const r = scheduleAfter(undefined, "clean", now);
    expect(r.step).toBe(1);
    expect(r.dueAt).toBe(now + LADDER_DAYS[1] * DAY);
    expect(r.changedAt).toBe(now);
  });

  it("climbs one rung per clean solve when due", () => {
    const r = scheduleAfter({ step: 2, dueAt: now - 1 }, "clean", now);
    expect(r.step).toBe(3);
  });

  it("stops at the top rung", () => {
    const top = LADDER_DAYS.length - 1;
    expect(scheduleAfter({ step: top, dueAt: now - 1 }, "clean", now).step).toBe(top);
  });

  it("keeps the rung after a hinted solve", () => {
    const r = scheduleAfter({ step: 3, dueAt: now - 1 }, "hinted", now);
    expect(r.step).toBe(3);
    expect(r.dueAt).toBe(now + LADDER_DAYS[3] * DAY);
  });

  it("schedules a first hinted solve in 3 days", () => {
    expect(scheduleAfter(undefined, "hinted", now).dueAt).toBe(now + 3 * DAY);
  });

  it("brings a peeked problem back tomorrow", () => {
    expect(scheduleAfter({ step: 4, dueAt: now - 1 }, "assisted", now)).toMatchObject({ step: 0, dueAt: now + DAY });
    expect(scheduleAfter({ step: 4, dueAt: now - 1 }, "gave-up", now).step).toBe(0);
  });

  it("leaves the schedule alone for extra practice before the due date", () => {
    const current = { step: 2, dueAt: now + 5 * DAY };
    expect(scheduleAfter(current, "clean", now)).toBe(current);
    expect(scheduleAfter(current, "hinted", now)).toBe(current);
  });

  it("still drops to tomorrow when peeking during extra practice", () => {
    expect(scheduleAfter({ step: 2, dueAt: now + 5 * DAY }, "assisted", now).dueAt).toBe(now + DAY);
  });

  it("keeps a retired problem retired", () => {
    expect(scheduleAfter({ step: 1, dueAt: now - 1, retired: true }, "clean", now).retired).toBe(true);
  });
});

describe("isDue", () => {
  it("is false for retired or unscheduled problems", () => {
    expect(isDue({ step: 1, dueAt: now - 1, retired: true }, now)).toBe(false);
    expect(isDue({ step: 1, dueAt: null }, now)).toBe(false);
    expect(isDue({ step: 1, dueAt: now - 1 }, now)).toBe(true);
  });
});
