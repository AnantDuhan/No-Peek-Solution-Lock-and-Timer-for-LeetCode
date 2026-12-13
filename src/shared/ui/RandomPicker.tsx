import { useEffect, useMemo, useRef, useState } from "react";
import { getHistory, onHistoryChanged, type History } from "../../storage/history";
import { loadPickerPrefs, savePickerPrefs } from "../../storage/pickerPrefs";
import { LeetCodeError, randomProblem, type ListedProblem } from "../leetcodeApi";
import {
  chooseWeakTopic,
  DEFAULT_PICKER_PREFS,
  pickerTopics,
  topicSlug,
  type Difficulty,
  type PickerPrefs,
} from "../picker";
import { lastSolved } from "../stats";
import Toggle from "./Toggle";

const DIFFICULTIES: { value: Difficulty | ""; label: string }[] = [
  { value: "", label: "Any difficulty" },
  { value: "EASY", label: "Easy" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HARD", label: "Hard" },
];

const DIFFICULTY_COLOR: Record<string, string> = {
  Easy: "text-go",
  Medium: "text-hold",
  Hard: "text-stop",
};

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "result"; problem: ListedProblem; reason: string }
  | { kind: "message"; text: string };

/**
 * "Give me something to solve": a random free LeetCode problem, from your
 * weakest topics unless you pick one. Opening it lands on the problem page,
 * where No Peek's start card takes over.
 */
export default function RandomPicker({ layout }: { layout: "popup" | "dashboard" }) {
  const [history, setHistory] = useState<History>({});
  const [prefs, setPrefs] = useState<PickerPrefs>(DEFAULT_PICKER_PREFS);
  const [state, setState] = useState<State>({ kind: "idle" });
  const lastSlug = useRef<string | null>(null);

  useEffect(() => {
    void loadPickerPrefs().then(setPrefs);
    const load = () => void getHistory().then(setHistory);
    load();
    return onHistoryChanged(load);
  }, []);

  const topics = useMemo(() => pickerTopics(history), [history]);

  const update = (patch: Partial<PickerPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    void savePickerPrefs(next);
  };

  const pick = async () => {
    setState({ kind: "loading" });
    let topic = prefs.topic;
    let reason = topic ? `From ${topic}.` : "";
    if (!topic) {
      const weak = chooseWeakTopic(history);
      if (weak) {
        topic = weak.name;
        reason = `From ${weak.name}, one of your weak topics: ${weak.reason}.`;
      } else {
        reason = "Solve a few problems first and picks will come from your weakest topics.";
      }
    }
    const exclude = new Set<string>();
    if (prefs.skipSolved) {
      for (const record of Object.values(history)) if (lastSolved(record)) exclude.add(record.slug);
    }
    if (lastSlug.current) exclude.add(lastSlug.current);
    try {
      const problem = await randomProblem({
        difficulty: prefs.difficulty,
        topicSlug: topic ? topicSlug(topic) : null,
        exclude,
        skipSolved: prefs.skipSolved,
      });
      if (!problem) {
        setState({
          kind: "message",
          text: "Nothing left to suggest with these filters. Try another topic or difficulty.",
        });
        return;
      }
      lastSlug.current = problem.slug;
      setState({ kind: "result", problem, reason });
    } catch (error) {
      setState({
        kind: "message",
        text: error instanceof LeetCodeError ? error.message : "Something went wrong picking a problem. Try again.",
      });
    }
  };

  const open = (slug: string) =>
    void chrome.tabs.create({
      url: `https://leetcode.com/problems/${slug}/description/`,
    });

  const select =
    "min-w-0 flex-1 rounded-lg border border-ink-700 bg-ink-800 px-2.5 py-2 text-sm text-paper focus:border-tape focus:outline-none";
  const loading = state.kind === "loading";

  return (
    <div className={layout === "dashboard" ? "space-y-4" : "space-y-3"}>
      <div className={`flex gap-2 ${layout === "dashboard" ? "max-w-xl" : ""}`}>
        <select
          aria-label="Difficulty"
          className={select}
          value={prefs.difficulty ?? ""}
          onChange={(e) =>
            update({
              difficulty: (e.target.value || null) as Difficulty | null,
            })
          }
        >
          {DIFFICULTIES.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Topic"
          className={select}
          value={prefs.topic ?? ""}
          onChange={(e) => update({ topic: e.target.value || null })}
        >
          <option value="">My weak topics</option>
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <div className={layout === "dashboard" ? "max-w-xl" : ""}>
        <Toggle
          label="Skip problems I've solved"
          checked={prefs.skipSolved}
          onChange={(skipSolved) => update({ skipSolved })}
        />
      </div>

      {state.kind === "result" ? (
        <div className={`rounded-xl border border-ink-700 bg-ink-800 p-4 ${layout === "dashboard" ? "max-w-xl" : ""}`}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <p className="text-[17px] font-semibold">
              {state.problem.frontendId && `${state.problem.frontendId}. `}
              {state.problem.title}
            </p>
            <span className={`text-[13px] font-semibold ${DIFFICULTY_COLOR[state.problem.difficulty] ?? "text-soft"}`}>
              {state.problem.difficulty}
            </span>
          </div>
          {state.reason && <p className="mt-1 text-[13px] leading-snug text-muted">{state.reason}</p>}
          <div className="mt-3 flex gap-2">
            <button
              className="rounded-lg bg-tape px-3.5 py-2 text-sm font-bold text-tape-ink hover:bg-tape-hi"
              onClick={() => open(state.problem.slug)}
            >
              Open problem
            </button>
            <button
              className="rounded-lg border border-ink-700 px-3.5 py-2 text-sm font-semibold text-soft hover:border-muted hover:text-paper"
              onClick={() => void pick()}
            >
              Pick another
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            className={`rounded-lg bg-tape py-2.5 text-[15px] font-bold text-tape-ink hover:bg-tape-hi disabled:opacity-60 ${
              layout === "popup" ? "w-full" : "px-5"
            }`}
            onClick={() => void pick()}
            disabled={loading}
          >
            {loading ? "Picking…" : "Pick a problem"}
          </button>
          {state.kind === "message" && (
            <p className="text-[13px] leading-snug text-soft" role="status">
              {state.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
