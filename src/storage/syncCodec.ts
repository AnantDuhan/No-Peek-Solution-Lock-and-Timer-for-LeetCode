import type { Attempt, ReviewState } from "../shared/review";
import type { History, ProblemMeta, ProblemRecord } from "./history";

/**
 * Merging histories from several computers, and packing a history into
 * chrome.storage.sync, which allows about 100 KB in total and 8 KB per item.
 *
 * Pure functions: the background worker (sync.ts) does the reading and writing.
 */

// ---- Merging ----------------------------------------------------------------

function earliest(a: number | undefined, b: number | undefined): number | undefined {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return Math.min(a, b);
}

/** One attempt seen on two computers: keep whatever either one recorded. */
function mergeAttempt(a: Attempt, b: Attempt): Attempt {
  const solvedBy = a.solvedAt === undefined ? b : b.solvedAt === undefined ? a : a.solvedAt <= b.solvedAt ? a : b;
  const merged: Attempt = { id: a.id, review: a.review || b.review };
  const peekedAt = earliest(a.peekedAt, b.peekedAt);
  if (peekedAt !== undefined) merged.peekedAt = peekedAt;
  const hintedAt = earliest(a.hintedAt, b.hintedAt);
  if (hintedAt !== undefined) merged.hintedAt = hintedAt;
  const hintsUsed = Math.max(a.hintsUsed ?? 0, b.hintsUsed ?? 0);
  if (hintsUsed > 0) merged.hintsUsed = hintsUsed;
  if (solvedBy.solvedAt !== undefined) {
    merged.solvedAt = solvedBy.solvedAt;
    if (solvedBy.solveMs !== undefined) merged.solveMs = solvedBy.solveMs;
    if (solvedBy.wrongSubmissions !== undefined) merged.wrongSubmissions = solvedBy.wrongSubmissions;
  }
  return merged;
}

/** The most recent decision wins; older data without a time falls back to the later due date. */
function mergeReview(a: ReviewState | undefined, b: ReviewState | undefined): ReviewState | undefined {
  if (!a) return b;
  if (!b) return a;
  const at = a.changedAt ?? 0;
  const bt = b.changedAt ?? 0;
  if (at !== bt) return at > bt ? a : b;
  return (b.dueAt ?? 0) > (a.dueAt ?? 0) ? b : a;
}

export function mergeRecord(a: ProblemRecord | undefined, b: ProblemRecord | undefined): ProblemRecord {
  if (!a) return structuredClone(b!);
  if (!b) return structuredClone(a);
  const byId = new Map<number, Attempt>();
  for (const attempt of [...a.attempts, ...b.attempts]) {
    const seen = byId.get(attempt.id);
    byId.set(attempt.id, seen ? mergeAttempt(seen, attempt) : { ...attempt });
  }
  const record: ProblemRecord = { slug: a.slug, attempts: [...byId.values()].sort((x, y) => x.id - y.id) };
  const meta = a.meta ?? b.meta;
  if (meta) record.meta = structuredClone(meta);
  const review = mergeReview(a.review, b.review);
  if (review) record.review = { ...review };
  const note = !a.note ? b.note : !b.note ? a.note : b.note.at > a.note.at ? b.note : a.note;
  if (note) record.note = { ...note };
  return record;
}

/**
 * Everything both histories know. Attempts started before `clearedAt` (when
 * history was last deleted, on any computer) are dropped, along with problems
 * left with none.
 */
export function mergeHistories(a: History, b: History, clearedAt = 0): History {
  const out: History = {};
  for (const slug of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const record = mergeRecord(a[slug], b[slug]);
    if (clearedAt) {
      record.attempts = record.attempts.filter((attempt) => attempt.id >= clearedAt);
      if (record.attempts.length === 0) continue;
    }
    out[slug] = record;
  }
  return out;
}

// ---- Packing for chrome.storage.sync ------------------------------------------

export const BUCKETS = 12;
export const BUCKET_KEY = (i: number) => `h${i}`;
export const META_KEY = "hm";
/** chrome.storage.sync allows 8192 bytes per item, key included; leave room. */
const BUCKET_BYTES = 7900;
/** Only the newest attempts per problem travel; the dashboard rarely needs more. */
const SYNCED_ATTEMPTS = 8;
/** Timestamps other than attempt ids are stored as seconds since 2026-01-01. */
const EPOCH_S = 1_767_225_600;
const DIFFICULTIES = ["Easy", "Medium", "Hard"];

export interface SyncMeta {
  v: 1;
  /** Epoch ms history was last deleted, on any computer. */
  clearedAt: number;
}

type Packed = [string, PackedMeta | 0, PackedAttempt[], PackedReview | 0, PackedNote?];
type PackedMeta = [string, string, number, string];
// [id base36, review, peek s, solve s, solve time s, wrong, hint s?, hints used?]; the last two are optional so
// items written before hints existed still read.
type PackedAttempt = [string, number, number, number, number, number, number?, number?];
type PackedNote = [string, number];
type PackedReview = [number, number, number, number];

const sec = (ms: number) => Math.round(ms / 1000) - EPOCH_S;
const ms = (s: number) => (s + EPOCH_S) * 1000;

function packRecord(record: ProblemRecord): Packed {
  const meta: PackedMeta | 0 = record.meta
    ? [
        record.meta.title,
        record.meta.frontendId,
        DIFFICULTIES.indexOf(record.meta.difficulty),
        record.meta.topics.join("|"),
      ]
    : 0;
  const attempts = record.attempts.slice(-SYNCED_ATTEMPTS).map((a): PackedAttempt => {
    const start = sec(a.id);
    return [
      // Attempt ids must survive exactly: they identify the same attempt on every computer.
      a.id.toString(36),
      a.review ? 1 : 0,
      a.peekedAt === undefined ? -1 : Math.max(0, sec(a.peekedAt) - start),
      a.solvedAt === undefined ? -1 : Math.max(0, sec(a.solvedAt) - start),
      a.solveMs === undefined ? -1 : Math.round(a.solveMs / 1000),
      a.wrongSubmissions ?? -1,
      ...(a.hintedAt === undefined ? [] : [Math.max(0, sec(a.hintedAt) - start), a.hintsUsed ?? 1]),
    ] as PackedAttempt;
  });
  const review: PackedReview | 0 = record.review
    ? [
        record.review.step,
        record.review.dueAt === null ? -1 : sec(record.review.dueAt),
        record.review.retired ? 1 : 0,
        record.review.changedAt === undefined ? -1 : sec(record.review.changedAt),
      ]
    : 0;
  const packed: Packed = [record.slug, meta, attempts, review];
  if (record.note) packed.push([record.note.text, sec(record.note.at)]);
  return packed;
}

function unpackRecord(packed: unknown): ProblemRecord | null {
  if (!Array.isArray(packed) || typeof packed[0] !== "string" || !Array.isArray(packed[2])) return null;
  const [slug, m, attempts, r, n] = packed as Packed;
  const record: ProblemRecord = { slug, attempts: [] };
  if (Array.isArray(m)) {
    const meta: ProblemMeta = {
      title: String(m[0]),
      frontendId: String(m[1]),
      difficulty: DIFFICULTIES[m[2]] ?? "Unknown",
      topics: m[3] ? String(m[3]).split("|") : [],
    };
    record.meta = meta;
  }
  for (const p of attempts) {
    if (!Array.isArray(p)) continue;
    const id = parseInt(String(p[0]), 36);
    if (!Number.isFinite(id)) continue;
    const start = sec(id);
    const attempt: Attempt = { id, review: p[1] === 1 };
    if (p[2] >= 0) attempt.peekedAt = ms(start + p[2]);
    if (p[3] >= 0) attempt.solvedAt = ms(start + p[3]);
    if (p[4] >= 0) attempt.solveMs = p[4] * 1000;
    if (p[5] >= 0) attempt.wrongSubmissions = p[5];
    if (typeof p[6] === "number" && p[6] >= 0) {
      attempt.hintedAt = ms(start + p[6]);
      attempt.hintsUsed = typeof p[7] === "number" && p[7] > 0 ? p[7] : 1;
    }
    record.attempts.push(attempt);
  }
  if (Array.isArray(r)) {
    record.review = { step: r[0], dueAt: r[1] < 0 ? null : ms(r[1]) };
    if (r[2] === 1) record.review.retired = true;
    if (r[3] >= 0) record.review.changedAt = ms(r[3]);
  }
  if (Array.isArray(n) && typeof n[0] === "string" && typeof n[1] === "number") {
    record.note = { text: n[0], at: ms(n[1]) };
  }
  return record;
}

function bucketOf(slug: string): number {
  let h = 5381;
  for (let i = 0; i < slug.length; i++) h = ((h << 5) + h + slug.charCodeAt(i)) | 0;
  return Math.abs(h) % BUCKETS;
}

function lastActivity(record: ProblemRecord): number {
  const last = record.attempts[record.attempts.length - 1];
  return Math.max(last?.solvedAt ?? last?.id ?? 0, record.review?.changedAt ?? 0, record.note?.at ?? 0);
}

export interface PackResult {
  items: Record<string, Packed[]>;
  synced: number;
  total: number;
}

/**
 * Splits a history into BUCKETS items by problem. A problem always lands in
 * the same item, so one new attempt rewrites one item. When an item is full,
 * the problems practised longest ago stay on this computer only.
 */
export function packHistory(history: History): PackResult {
  const buckets: ProblemRecord[][] = Array.from({ length: BUCKETS }, () => []);
  for (const record of Object.values(history)) buckets[bucketOf(record.slug)].push(record);
  const items: Record<string, Packed[]> = {};
  let synced = 0;
  buckets.forEach((records, i) => {
    const key = BUCKET_KEY(i);
    const packed: Packed[] = [];
    let size = key.length + 2;
    for (const record of records.sort((a, b) => lastActivity(b) - lastActivity(a))) {
      const one = packRecord(record);
      const bytes = new TextEncoder().encode(JSON.stringify(one)).length + 1;
      if (size + bytes > BUCKET_BYTES) break;
      packed.push(one);
      size += bytes;
    }
    items[key] = packed.sort((a, b) => a[0].localeCompare(b[0]));
    synced += packed.length;
  });
  return { items, synced, total: Object.keys(history).length };
}

/** The history held in chrome.storage.sync items (as returned by storage.sync.get(null)). */
export function unpackHistory(items: Record<string, unknown>): History {
  const history: History = {};
  for (let i = 0; i < BUCKETS; i++) {
    const bucket = items[BUCKET_KEY(i)];
    if (!Array.isArray(bucket)) continue;
    for (const packed of bucket) {
      const record = unpackRecord(packed);
      if (record) history[record.slug] = record;
    }
  }
  return history;
}
