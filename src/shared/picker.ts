import type { History } from "../storage/history";
import { flattenAttempts, median } from "./stats";

/**
 * Random problem picker: which topic to draw from, and how to ask LeetCode
 * for a problem in it. The fetching lives in leetcodeApi.ts.
 */

export type Difficulty = "EASY" | "MEDIUM" | "HARD";

export interface PickerPrefs {
  difficulty: Difficulty | null;
  /** A topic name, or null for "my weak topics". */
  topic: string | null;
  skipSolved: boolean;
}

export const DEFAULT_PICKER_PREFS: PickerPrefs = {
  difficulty: null,
  topic: null,
  skipSolved: true,
};

/** LeetCode's most-used topic tags, offered even before you've practised them. */
export const COMMON_TOPICS = [
  "Array",
  "String",
  "Hash Table",
  "Two Pointers",
  "Sliding Window",
  "Binary Search",
  "Stack",
  "Monotonic Stack",
  "Queue",
  "Linked List",
  "Tree",
  "Binary Tree",
  "Binary Search Tree",
  "Depth-First Search",
  "Breadth-First Search",
  "Graph",
  "Topological Sort",
  "Union Find",
  "Heap (Priority Queue)",
  "Greedy",
  "Sorting",
  "Backtracking",
  "Dynamic Programming",
  "Bit Manipulation",
  "Math",
  "Matrix",
  "Prefix Sum",
  "Trie",
  "Design",
  "Intervals",
];

/** "Heap (Priority Queue)" → "heap-priority-queue", the slug LeetCode filters on. */
export function topicSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface WeakTopic {
  name: string;
  attempts: number;
  peeked: number;
  medianMs: number | null;
  /** Why it counts as weak, in words. */
  reason: string;
}

function clock(ms: number): string {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * Your weakest topics, weakest first: the share of attempts where you peeked
 * matters most, then how slow your solves are compared with your overall
 * median. Topics you've only touched once count for less.
 */
export function weakTopics(history: History): WeakTopic[] {
  const attempts = flattenAttempts(history);
  const overall = median(attempts.filter((a) => a.solveMs != null).map((a) => a.solveMs!));
  const byTopic = new Map<string, typeof attempts>();
  for (const attempt of attempts) {
    for (const topic of attempt.topics) {
      if (!byTopic.has(topic)) byTopic.set(topic, []);
      byTopic.get(topic)!.push(attempt);
    }
  }
  const scored = [...byTopic.entries()].map(([name, list]) => {
    const peeked = list.filter((a) => a.peekedAt != null).length;
    const medianMs = median(list.filter((a) => a.solveMs != null).map((a) => a.solveMs!));
    const peekShare = peeked / list.length;
    const slowness = overall && medianMs ? Math.min(medianMs / overall, 3) - 1 : 0;
    const confidence = Math.min(list.length, 3) / 3;
    // Slowness adds at most 0.5, so peeking on most attempts always outranks it.
    const score = (peekShare + 0.25 * Math.max(slowness, 0)) * confidence;
    const reason =
      peeked > 0
        ? `you peeked on ${peeked} of ${list.length} attempt${list.length === 1 ? "" : "s"}`
        : medianMs
          ? `your median solve is ${clock(medianMs)}`
          : `you haven't solved one yet`;
    return { name, attempts: list.length, peeked, medianMs, reason, score };
  });
  return scored
    .filter((t) => t.score > 0 || t.medianMs === null)
    .sort((a, b) => b.score - a.score)
    .map((t) => ({
      name: t.name,
      attempts: t.attempts,
      peeked: t.peeked,
      medianMs: t.medianMs,
      reason: t.reason,
    }));
}

/** Picks one of your three weakest topics, weaker ones more often. */
export function chooseWeakTopic(history: History, random = Math.random): WeakTopic | null {
  const top = weakTopics(history).slice(0, 3);
  if (top.length === 0) return null;
  const weights = top.map((_, i) => top.length - i);
  let roll = random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < top.length; i++) {
    roll -= weights[i];
    if (roll < 0) return top[i];
  }
  return top[0];
}

/** Topics to list in the picker: yours first (by name), then the common ones. */
export function pickerTopics(history: History): string[] {
  const mine = new Set(flattenAttempts(history).flatMap((a) => a.topics));
  return [...[...mine].sort(), ...COMMON_TOPICS.filter((t) => !mine.has(t))];
}
