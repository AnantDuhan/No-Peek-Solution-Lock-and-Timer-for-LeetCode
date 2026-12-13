import type { Difficulty } from "./picker";

/**
 * Asks LeetCode's GraphQL API for problems, from the popup or dashboard.
 * These are extension pages, so the request relies on the extension's
 * leetcode.com host permission; it carries your LeetCode sign-in, which is
 * what lets "status" say whether you've already solved a problem.
 *
 * questionList is the query LeetCode's problem list has long used. If
 * LeetCode changes it, this returns an error the picker shows, and nothing
 * else in the extension is affected.
 */

const LIST_QUERY =
  "query noPeekPick($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {" +
  " questionList(categorySlug: $categorySlug, limit: $limit, skip: $skip, filters: $filters) {" +
  " totalNum data { questionFrontendId title titleSlug difficulty isPaidOnly status topicTags { name } } } }";

export interface ListedProblem {
  frontendId: string;
  title: string;
  slug: string;
  difficulty: string;
  paidOnly: boolean;
  /** "ac" when your LeetCode account has solved it. */
  status: string | null;
  topics: string[];
}

interface Page {
  total: number;
  problems: ListedProblem[];
}

export class LeetCodeError extends Error {}

async function fetchPage(filters: Record<string, unknown>, skip: number, limit: number): Promise<Page> {
  let response: Response;
  try {
    response = await fetch("https://leetcode.com/graphql/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        query: LIST_QUERY,
        variables: { categorySlug: "", skip, limit, filters },
      }),
    });
  } catch {
    throw new LeetCodeError("Couldn't reach LeetCode. Check your connection and try again.");
  }
  if (!response.ok)
    throw new LeetCodeError(`LeetCode answered with an error (${response.status}). Try again in a minute.`);
  const json = await response.json().catch(() => null);
  const list = json?.data?.questionList;
  if (!list || json?.errors?.length) throw new LeetCodeError("LeetCode's problem list didn't answer as expected.");
  return {
    total: Number(list.totalNum ?? 0),
    problems: (list.data ?? []).map((q: Record<string, unknown>) => ({
      frontendId: String(q.questionFrontendId ?? ""),
      title: String(q.title ?? ""),
      slug: String(q.titleSlug ?? ""),
      difficulty: String(q.difficulty ?? ""),
      paidOnly: !!q.isPaidOnly,
      status: (q.status as string | null) ?? null,
      topics: ((q.topicTags as { name: string }[] | null) ?? []).map((t) => t.name),
    })),
  };
}

/**
 * A random free problem matching the filters, skipping any slug in `exclude`
 * and (when skipSolved) any your LeetCode account has already solved.
 * Returns null when nothing matches.
 */
export async function randomProblem(options: {
  difficulty: Difficulty | null;
  topicSlug: string | null;
  exclude: Set<string>;
  skipSolved: boolean;
  random?: () => number;
}): Promise<ListedProblem | null> {
  const random = options.random ?? Math.random;
  const filters: Record<string, unknown> = {};
  if (options.difficulty) filters.difficulty = options.difficulty;
  if (options.topicSlug) filters.tags = [options.topicSlug];

  const { total } = await fetchPage(filters, 0, 1);
  if (total === 0) return null;
  const PAGE = 50;
  const pages = Math.ceil(total / PAGE);
  const tried = new Set<number>();
  // A few random pages; with large lists the first one almost always has a match.
  for (let round = 0; round < Math.min(pages, 4); round++) {
    let page = Math.floor(random() * pages);
    while (tried.has(page)) page = (page + 1) % pages;
    tried.add(page);
    const { problems } = await fetchPage(filters, page * PAGE, PAGE);
    const usable = problems.filter(
      (p) => p.slug && !p.paidOnly && !options.exclude.has(p.slug) && !(options.skipSolved && p.status === "ac"),
    );
    if (usable.length) return usable[Math.floor(random() * usable.length)];
  }
  return null;
}
