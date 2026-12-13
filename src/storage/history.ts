import { outcomeOf, scheduleAfter, type Attempt, type ReviewState } from "../shared/review";
import { mergeHistories } from "./syncCodec";

/**
 * Practice history: every attempt per problem plus its re-solve schedule.
 *
 * Kept in chrome.storage.local. With history sync on, the background worker
 * (background/sync.ts) also mirrors it through chrome.storage.sync and keeps
 * what other computers sent under "syncRemote". Readers see both merged;
 * writers save the merged result as this computer's own history, so only the
 * background worker ever writes "syncRemote".
 */

export interface ProblemMeta {
  title: string;
  frontendId: string;
  difficulty: string;
  topics: string[];
}

export interface ProblemNote {
  /** "What was the trick?", in the user's words. */
  text: string;
  /** Epoch ms it was written; the newest wins when computers sync. */
  at: number;
}

/** Notes sync, and Chrome's sync space is small: keep them to a line. */
export const NOTE_MAX = 140;

export interface ProblemRecord {
  slug: string;
  meta?: ProblemMeta;
  attempts: Attempt[];
  review?: ReviewState;
  note?: ProblemNote;
}

export type History = Record<string, ProblemRecord>;

interface HistoryStorage {
  history?: History;
  /** History received from other computers through chrome.storage.sync. */
  syncRemote?: History;
  syncState?: SyncState;
  flags?: Flags;
}

export interface SyncState {
  /** Epoch ms history was last deleted, here or on another computer. */
  clearedAt?: number;
}

const HISTORY_KEYS: (keyof HistoryStorage)[] = ["history", "syncRemote", "syncState"];

export interface Flags {
  /** The one-time thank-you after the 10th solved problem was shown. */
  thankYouShown?: boolean;
}

/** Keep the newest attempts per problem; older ones add little. */
const MAX_ATTEMPTS_PER_PROBLEM = 50;

export async function getHistory(): Promise<History> {
  const result = await chrome.storage.local.get<HistoryStorage>(HISTORY_KEYS);
  return mergeHistories(result.history ?? {}, result.syncRemote ?? {}, result.syncState?.clearedAt ?? 0);
}

/** This computer's own history, without what other computers sent. */
export async function getLocalHistory(): Promise<History> {
  return (await chrome.storage.local.get<HistoryStorage>("history")).history ?? {};
}

export async function getSyncState(): Promise<SyncState> {
  return (await chrome.storage.local.get<HistoryStorage>("syncState")).syncState ?? {};
}

export async function setSyncState(state: SyncState): Promise<void> {
  await chrome.storage.local.set<HistoryStorage>({ syncState: state });
}

async function setHistory(history: History): Promise<void> {
  await chrome.storage.local.set<HistoryStorage>({ history });
}

let queue: Promise<unknown> = Promise.resolve();

/** Serialized read-modify-write so concurrent updates can't overwrite each other. */
function update<T>(change: (history: History, now: number) => T): Promise<T> {
  const run = queue.then(async () => {
    const history = await getHistory();
    const result = change(history, Date.now());
    await setHistory(history);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

function recordFor(history: History, slug: string): ProblemRecord {
  history[slug] ??= { slug, attempts: [] };
  return history[slug];
}

function attemptFor(record: ProblemRecord, attemptId: number, review = false): Attempt {
  let attempt = record.attempts.find((a) => a.id === attemptId);
  if (!attempt) {
    attempt = { id: attemptId, review };
    record.attempts.push(attempt);
    record.attempts.sort((a, b) => a.id - b.id);
    if (record.attempts.length > MAX_ATTEMPTS_PER_PROBLEM) {
      record.attempts.splice(0, record.attempts.length - MAX_ATTEMPTS_PER_PROBLEM);
    }
  }
  return attempt;
}

export function saveMeta(slug: string, meta: ProblemMeta): Promise<void> {
  return update((history) => {
    recordFor(history, slug).meta = meta;
  });
}

export function beginAttempt(slug: string, attemptId: number, review: boolean): Promise<void> {
  return update((history) => {
    attemptFor(recordFor(history, slug), attemptId, review);
  });
}

/** A solution section was opened before solving: the problem comes back tomorrow. */
export function recordPeek(slug: string, attemptId: number, at: number): Promise<void> {
  return update((history) => {
    const record = recordFor(history, slug);
    const attempt = attemptFor(record, attemptId);
    if (attempt.peekedAt !== undefined || attempt.solvedAt !== undefined) return;
    attempt.peekedAt = at;
    record.review = scheduleAfter(record.review, "gave-up", at);
  });
}

/**
 * One of LeetCode's hints was opened during the attempt. A solve after it
 * counts as "solved with hints" rather than blind.
 */
export function recordHint(slug: string, attemptId: number, hint: number, at: number): Promise<void> {
  return update((history) => {
    const record = recordFor(history, slug);
    const attempt = attemptFor(record, attemptId);
    if (attempt.solvedAt !== undefined) return;
    attempt.hintedAt ??= at;
    attempt.hintsUsed = Math.max(attempt.hintsUsed ?? 0, hint);
  });
}

/**
 * Saves the problem's "what was the trick?" note. Empty text clears it; the
 * empty note is kept (with its time) so the clearing syncs to other computers.
 */
export function saveNote(slug: string, text: string): Promise<void> {
  const trimmed = text.replace(/\s+/g, " ").trim().slice(0, NOTE_MAX);
  return update((history) => {
    const record = recordFor(history, slug);
    record.note = { text: trimmed, at: Date.now() };
  });
}

export interface SolveResult {
  record: ProblemRecord;
  attempt: Attempt;
  /** How many problems have at least one solved attempt, after this one. */
  solvedProblems: number;
}

export function recordSolve(
  slug: string,
  attemptId: number,
  details: { solvedAt: number; solveMs: number; peeked: boolean; wrongSubmissions: number },
): Promise<SolveResult> {
  return update((history) => {
    const record = recordFor(history, slug);
    const attempt = attemptFor(record, attemptId);
    if (attempt.solvedAt === undefined) {
      attempt.solvedAt = details.solvedAt;
      attempt.solveMs = Math.round(details.solveMs);
      attempt.wrongSubmissions = details.wrongSubmissions;
      if (details.peeked && attempt.peekedAt === undefined) attempt.peekedAt = details.solvedAt - 1;
      record.review = scheduleAfter(record.review, outcomeOf(attempt), details.solvedAt);
    }
    const solvedProblems = Object.values(history).filter((r) => r.attempts.some((a) => a.solvedAt !== undefined)).length;
    return { record: structuredClone(record), attempt: { ...attempt }, solvedProblems };
  });
}

export function setRetired(slug: string, retired: boolean): Promise<void> {
  return update((history) => {
    const record = history[slug];
    if (!record) return;
    record.review = { ...(record.review ?? { step: 0, dueAt: null }), retired, changedAt: Date.now() };
    if (!retired && record.review.dueAt === null) record.review.dueAt = Date.now();
  });
}

/** Deletes all history. With sync on, other computers delete it too. */
export async function clearHistory(): Promise<void> {
  await setSyncState({ ...(await getSyncState()), clearedAt: Date.now() });
  return update((history) => {
    for (const slug of Object.keys(history)) delete history[slug];
  });
}

/** Merges an exported file into the current history. Returns problems added or updated. */
export function importHistory(incoming: unknown): Promise<number> {
  if (!incoming || typeof incoming !== "object") return Promise.reject(new Error("Not a history file"));
  const data = (incoming as { history?: unknown }).history ?? incoming;
  if (!data || typeof data !== "object") return Promise.reject(new Error("Not a history file"));

  return update((history) => {
    let changed = 0;
    for (const [slug, raw] of Object.entries(data as Record<string, unknown>)) {
      const record = raw as Partial<ProblemRecord>;
      if (!Array.isArray(record?.attempts)) continue;
      const target = recordFor(history, slug);
      target.meta ??= record.meta;
      if (record.note && typeof record.note.text === "string" && (!target.note || record.note.at > target.note.at)) {
        target.note = { text: record.note.text.slice(0, NOTE_MAX), at: record.note.at };
      }
      for (const attempt of record.attempts) {
        if (typeof attempt?.id !== "number") continue;
        if (!target.attempts.some((a) => a.id === attempt.id)) target.attempts.push(attempt);
      }
      target.attempts.sort((a, b) => a.id - b.id);
      if (record.review && (!target.review || (record.review.dueAt ?? 0) > (target.review.dueAt ?? 0))) {
        target.review = record.review;
      }
      changed++;
    }
    return changed;
  });
}

export async function exportHistory(): Promise<string> {
  const history = await getHistory();
  return JSON.stringify({ format: "no-peek-history", version: 1, exportedAt: new Date().toISOString(), history }, null, 2);
}

export function onHistoryChanged(listener: () => void): () => void {
  const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === "local" && (changes.history || changes.syncRemote || changes.syncState)) listener();
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}

export async function getFlags(): Promise<Flags> {
  const result = await chrome.storage.local.get<HistoryStorage>("flags");
  return result.flags ?? {};
}

export async function setFlag(flag: keyof Flags, value: boolean): Promise<void> {
  const flags = await getFlags();
  await chrome.storage.local.set<HistoryStorage>({ flags: { ...flags, [flag]: value } });
}
