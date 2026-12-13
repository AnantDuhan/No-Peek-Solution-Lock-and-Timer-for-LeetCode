/**
 * Spaced-repetition rules for blind re-solves. Pure functions, no Chrome APIs.
 *
 * Each problem sits on a ladder of intervals. A clean solve (Accepted without
 * opening any solution section or hint first) moves it up one rung. Solving
 * with LeetCode's hints keeps it on the same rung. Peeking at a solution,
 * whether you then solved it or gave up, drops it to the bottom so it comes
 * back tomorrow. Solving before the problem is due (extra practice) leaves the
 * schedule unchanged.
 */

export const LADDER_DAYS = [1, 3, 7, 14, 30, 60, 120] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export type AttemptOutcome = "clean" | "hinted" | "assisted" | "gave-up" | "unfinished";

export interface Attempt {
  /** Same as the session's attemptId: epoch ms the attempt began. */
  id: number;
  /** True when the problem was due for a re-solve when this attempt began. */
  review: boolean;
  /** Epoch ms a solution section was first opened before solving. */
  peekedAt?: number;
  /** Epoch ms of the first Accepted submission. */
  solvedAt?: number;
  /** Active solving time until Accepted, pauses excluded. */
  solveMs?: number;
  /** Non-accepted submissions made during the attempt. */
  wrongSubmissions?: number;
  /** Epoch ms the first of LeetCode's hints was opened. */
  hintedAt?: number;
  /** How many of LeetCode's hints were opened (the highest hint number). */
  hintsUsed?: number;
}

export interface ReviewState {
  /** Index into LADDER_DAYS of the interval last scheduled. */
  step: number;
  /** Epoch ms the problem is due again; null when not scheduled. */
  dueAt: number | null;
  /** True when the user chose "Stop reviewing". */
  retired?: boolean;
  /** Epoch ms this state was last decided; the newest wins when computers sync. */
  changedAt?: number;
}

export function outcomeOf(attempt: Attempt): AttemptOutcome {
  if (attempt.solvedAt !== undefined) {
    if (attempt.peekedAt !== undefined && attempt.peekedAt <= attempt.solvedAt) return "assisted";
    if (attempt.hintedAt !== undefined && attempt.hintedAt <= attempt.solvedAt) return "hinted";
    return "clean";
  }
  return attempt.peekedAt !== undefined ? "gave-up" : "unfinished";
}

export const OUTCOME_LABEL: Record<AttemptOutcome, string> = {
  clean: "Solved blind",
  hinted: "Solved with hints",
  assisted: "Solved after peeking",
  "gave-up": "Peeked, not solved",
  unfinished: "Not finished",
};

/** The review state after an attempt reaches an outcome. */
export function scheduleAfter(
  review: ReviewState | undefined,
  outcome: AttemptOutcome,
  now: number,
): ReviewState {
  const current = review ?? { step: -1, dueAt: null };
  if (outcome === "unfinished") return { ...current, step: Math.max(0, current.step), dueAt: current.dueAt };

  // Extra practice before the re-solve date: a clean solve so soon after the
  // last one says little about long-term recall, so the schedule stays as it
  // is. (Peeking still brings it back tomorrow, below.)
  const solvedUnaided = outcome === "clean" || outcome === "hinted";
  if (solvedUnaided && current.step >= 0 && current.dueAt !== null && current.dueAt > now) return current;

  let effective: number;
  if (outcome === "clean") {
    // A first-ever clean solve skips the 1-day rung: you already did it blind.
    effective = current.step < 0 ? 1 : Math.min(current.step + 1, LADDER_DAYS.length - 1);
  } else if (outcome === "hinted") {
    // Hints: you got there, but not alone. Same gap again (3 days the first time).
    effective = Math.max(1, current.step);
  } else {
    // Peeking always brings it back tomorrow.
    effective = 0;
  }
  return {
    step: effective,
    dueAt: now + LADDER_DAYS[effective] * DAY_MS,
    changedAt: now,
    ...(current.retired ? { retired: true } : {}),
  };
}

export function isDue(review: ReviewState | undefined, now: number): boolean {
  return !!review && !review.retired && review.dueAt !== null && review.dueAt <= now;
}

/** "today", "tomorrow", "in 3 days", "2 days ago". */
export function relativeDays(at: number, now: number): string {
  const startOfDay = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const days = Math.round((startOfDay(at) - startOfDay(now)) / DAY_MS);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}
