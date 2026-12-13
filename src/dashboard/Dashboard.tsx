import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { APP_NAME } from "../shared/brand";
import {
  clearHistory,
  exportHistory,
  getHistory,
  importHistory,
  onHistoryChanged,
  setRetired,
  type History,
  type ProblemRecord,
} from "../storage/history";
import { LADDER_DAYS, OUTCOME_LABEL, outcomeOf, relativeDays, type AttemptOutcome } from "../shared/review";
import {
  difficultyStats,
  dueProblems,
  flattenAttempts,
  lastSolved,
  summarize,
  titleOf,
  topicStats,
  upcomingProblems,
  type GroupStats,
} from "../shared/stats";
import { formatRemaining } from "../shared/timing";
import SupportCard from "./SupportCard";
import Mark from "../shared/ui/Mark";
import RandomPicker from "../shared/ui/RandomPicker";
import SyncControls from "./SyncControls";
import SettingsSection from "./SettingsSection";

const problemUrl = (slug: string) => `https://leetcode.com/problems/${slug}/`;

const OUTCOME_STYLE: Record<AttemptOutcome, { icon: string; className: string }> = {
  clean: { icon: "✓", className: "text-go" },
  hinted: { icon: "✓", className: "text-tape-hi" },
  assisted: { icon: "!", className: "text-hold" },
  "gave-up": { icon: "✕", className: "text-stop" },
  unfinished: { icon: "…", className: "text-muted" },
};

const DIFFICULTY_STYLE: Record<string, string> = {
  Easy: "text-go",
  Medium: "text-hold",
  Hard: "text-stop",
};

function duration(ms: number | null | undefined): string {
  return ms ? formatRemaining(ms) : "–";
}

function percent(part: number, whole: number): string {
  return whole ? `${Math.round((part / whole) * 100)}%` : "–";
}

/** A page section: a rule, a heading and its content. No boxes. */
function Section({ title, note, children, id }: { title: string; note?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="border-t border-ink-700 pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="font-display text-[28px] leading-tight font-bold">{title}</h2>
        {note && <p className="max-w-md text-[13px] text-muted">{note}</p>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** One figure in the summary line. */
function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <p className="font-display text-5xl leading-none font-extrabold tabular-nums">{value}</p>
      <p className="mt-1.5 text-sm font-semibold text-paper">{label}</p>
      {hint && <p className="text-[13px] text-muted">{hint}</p>}
    </div>
  );
}

function Difficulty({ value }: { value?: string }) {
  if (!value) return null;
  return <span className={`text-[13px] font-semibold ${DIFFICULTY_STYLE[value] ?? "text-soft"}`}>{value}</span>;
}

function Outcome({ outcome }: { outcome: AttemptOutcome }) {
  const style = OUTCOME_STYLE[outcome];
  return (
    <span className={`inline-flex items-center gap-1.5 ${style.className}`}>
      <span aria-hidden="true" className="inline-block w-3 text-center font-bold">{style.icon}</span>
      <span>{OUTCOME_LABEL[outcome]}</span>
    </span>
  );
}

/** Topic or difficulty rows with a thin single-hue bar for median solve time. */
function GroupTable({ rows, label }: { rows: GroupStats[]; label: string }) {
  const max = Math.max(...rows.map((r) => r.medianMs ?? 0), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="text-left text-[13px] text-muted">
            <th className="pb-2 font-medium">{label}</th>
            <th className="pb-2 text-right font-medium">Solved</th>
            <th className="pb-2 text-right font-medium">Solved blind</th>
            <th className="pb-2 text-right font-medium">Peeked</th>
            <th className="w-[38%] pb-2 pl-6 font-medium">Median solve time</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-t border-ink-700/70">
              <td className="py-2 pr-3">{row.name}</td>
              <td className="py-2 text-right tabular-nums">{row.solved}</td>
              <td className="py-2 text-right tabular-nums">{percent(row.clean, row.solved)}</td>
              <td className="py-2 text-right tabular-nums">{row.peeked}</td>
              <td className="py-2 pl-6">
                <div className="flex items-center gap-3" title={`${row.name}: median ${duration(row.medianMs)}`}>
                  <div className="h-2 flex-1">
                    {row.medianMs ? (
                      <div
                        className="h-2 rounded-r bg-tape"
                        style={{ width: `${Math.max(4, (row.medianMs / max) * 100)}%` }}
                      />
                    ) : null}
                  </div>
                  <span className="w-14 text-right tabular-nums text-paper">{duration(row.medianMs)}</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReviewRow({ record, now, action }: { record: ProblemRecord; now: number; action: ReactNode }) {
  const solved = lastSolved(record);
  const last = record.attempts.at(-1);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink-700/70 py-3.5 first:border-t-0 first:pt-0">
      <div className="min-w-0 flex-1 basis-72">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <a
            href={problemUrl(record.slug)}
            target="_blank"
            rel="noreferrer"
            className="text-[17px] font-semibold hover:text-tape-hi hover:underline"
          >
            {titleOf(record)}
          </a>
          <Difficulty value={record.meta?.difficulty} />
        </div>
        <p className="mt-0.5 text-[13px] text-muted">
          {solved?.solvedAt
            ? `Last solved ${relativeDays(solved.solvedAt, now)} in ${duration(solved.solveMs)}.`
            : "Not solved yet."}
          {last && ` Last attempt: ${OUTCOME_LABEL[outcomeOf(last)].toLowerCase()}.`}
        </p>
        {record.note?.text && (
          // Closed by default: reading the trick before a blind re-solve gives it away.
          <details className="mt-1">
            <summary className="cursor-pointer text-[13px] font-semibold text-soft hover:text-paper">Your note</summary>
            <p className="mt-1 max-w-prose text-[14px] text-paper">{record.note.text}</p>
          </details>
        )}
      </div>
      {action}
    </li>
  );
}

function DataControls() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!confirmDelete) return;
    const timeout = setTimeout(() => setConfirmDelete(false), 4000);
    return () => clearTimeout(timeout);
  }, [confirmDelete]);

  const doExport = async () => {
    const json = await exportHistory();
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `no-peek-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMessage("Exported.");
  };

  const doImport = async (file: File) => {
    try {
      const count = await importHistory(JSON.parse(await file.text()));
      setMessage(`Imported ${count} problem${count === 1 ? "" : "s"}. Existing history was kept.`);
    } catch {
      setMessage(`That file isn't a ${APP_NAME} history export.`);
    }
  };

  const doDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setConfirmDelete(false);
    await clearHistory();
    setMessage("History deleted, on every computer that syncs it.");
  };

  const button = "rounded-lg border border-ink-700 px-3 py-1.5 text-sm font-semibold text-paper hover:border-muted";
  return (
    <div>
      <SyncControls />
      <p className="mt-5 max-w-prose text-[15px] text-soft">
        Export a file to keep your own backup, or to move history to a browser that doesn't share your Chrome profile.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={button} onClick={doExport}>Export</button>
        <button className={button} onClick={() => fileInput.current?.click()}>Import</button>
        <button
          className={confirmDelete ? "rounded-lg border border-stop px-3 py-1.5 text-sm font-semibold text-stop" : button}
          onClick={doDelete}
        >
          {confirmDelete ? "Click again to delete everything" : "Delete history"}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void doImport(file);
            e.target.value = "";
          }}
        />
      </div>
      {message && <p className="mt-2 text-[13px] text-muted" role="status">{message}</p>}
    </div>
  );
}

export default function Dashboard() {
  const [history, setHistory] = useState<History | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [highlightSupport, setHighlightSupport] = useState(() => location.hash === "#support");

  useEffect(() => {
    const load = () => void getHistory().then(setHistory);
    load();
    const unsubscribe = onHistoryChanged(load);
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (history && location.hash === "#settings") {
      document.getElementById("settings")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if (!history || location.hash !== "#support") return;
    document.getElementById("support")?.scrollIntoView({ behavior: "smooth", block: "center" });
    const timeout = setTimeout(() => setHighlightSupport(false), 2500);
    return () => clearTimeout(timeout);
  }, [history]);

  const view = useMemo(() => {
    if (!history) return null;
    return {
      summary: summarize(history, now),
      due: dueProblems(history, now),
      upcoming: upcomingProblems(history, now),
      retired: Object.values(history).filter((r) => r.review?.retired),
      topics: topicStats(history),
      difficulties: difficultyStats(history),
      recent: flattenAttempts(history).slice(0, 25),
    };
  }, [history, now]);

  if (!view) return <div className="p-8 text-muted">Loading your history…</div>;
  const empty = view.recent.length === 0;
  const { summary } = view;

  const btnQuiet =
    "whitespace-nowrap rounded-lg border border-ink-700 px-3 py-1.5 text-sm font-semibold text-soft hover:border-muted hover:text-paper";
  return (
    <div className="mx-auto max-w-5xl space-y-10 px-5 pt-8 pb-16 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Mark size="lg" />
          <h1 className="mt-4 font-display text-6xl leading-none font-extrabold">Your practice</h1>
        </div>
        {!empty && (
          <p className="max-w-xs text-[15px] text-soft">
            {summary.dueNow > 0
              ? `${summary.dueNow} problem${summary.dueNow === 1 ? " is" : "s are"} waiting for a blind re-solve.`
              : "You're caught up. Nothing is due right now."}
          </p>
        )}
      </header>

      {empty ? (
        <>
          <Section title="Nothing here yet">
            <p className="max-w-prose text-[15px] text-soft">
              Open a problem on LeetCode and click <strong className="text-paper">Start solving</strong>. Every attempt
              is recorded here: how long you took, whether you peeked at a solution first, and when to solve it again
              blind.
            </p>
          </Section>
          <Section title="Random problem" note="Not sure where to start? Get a random free problem. Premium problems are skipped.">
            <RandomPicker layout="dashboard" />
          </Section>
        </>
      ) : (
        <>
          <Section
            title="Due for a blind re-solve"
            note={`Blind solves come back after ${LADDER_DAYS.slice(1).join(", ")} days. Peeking brings a problem back tomorrow.`}
          >
            {view.due.length === 0 ? (
              <p className="text-[15px] text-soft">Nothing due right now.</p>
            ) : (
              <ul>
                {view.due.map((record) => (
                  <ReviewRow
                    key={record.slug}
                    record={record}
                    now={now}
                    action={
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-1 whitespace-nowrap text-[13px] font-semibold text-hold">
                          Due {relativeDays(record.review!.dueAt!, now)}
                        </span>
                        <a
                          href={problemUrl(record.slug)}
                          target="_blank"
                          rel="noreferrer"
                          className="whitespace-nowrap rounded-lg bg-tape px-3.5 py-1.5 text-sm font-bold text-tape-ink hover:bg-tape-hi"
                        >
                          Solve now
                        </a>
                        <button
                          className={btnQuiet}
                          onClick={() => void setRetired(record.slug, true)}
                          title="Don't schedule this problem again"
                        >
                          Stop reviewing
                        </button>
                      </div>
                    }
                  />
                ))}
              </ul>
            )}
            {view.upcoming.length > 0 && (
              <details className="mt-5">
                <summary className="cursor-pointer text-sm font-semibold text-soft hover:text-paper">
                  Coming up this week ({view.upcoming.length})
                </summary>
                <ul className="mt-3">
                  {view.upcoming.map((record) => (
                    <ReviewRow
                      key={record.slug}
                      record={record}
                      now={now}
                      action={<span className="text-[13px] text-muted">Due {relativeDays(record.review!.dueAt!, now)}</span>}
                    />
                  ))}
                </ul>
              </details>
            )}
            {view.retired.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-soft hover:text-paper">
                  Not reviewing ({view.retired.length})
                </summary>
                <ul className="mt-3">
                  {view.retired.map((record) => (
                    <ReviewRow
                      key={record.slug}
                      record={record}
                      now={now}
                      action={
                        <button className={btnQuiet} onClick={() => void setRetired(record.slug, false)}>
                          Review again
                        </button>
                      }
                    />
                  ))}
                </ul>
              </details>
            )}
          </Section>

          <Section
            title="Random problem"
            note="Picks from your weakest topics unless you choose one. Premium problems are skipped."
          >
            <RandomPicker layout="dashboard" />
          </Section>

          <section aria-label="Summary" className="grid grid-cols-2 gap-x-8 gap-y-6 border-t border-ink-700 pt-6 md:grid-cols-4">
            <Figure label="Problems solved" value={String(summary.problemsSolved)} hint={`${summary.attemptsSolved} solves in total`} />
            <Figure
              label="Solved blind"
              value={summary.cleanRate === null ? "–" : `${Math.round(summary.cleanRate * 100)}%`}
              hint="without opening a solution first"
            />
            <Figure label="Median solve time" value={duration(summary.medianSolveMs)} hint="active time, pauses excluded" />
            <Figure label="Coming up this week" value={String(view.upcoming.length)} hint="re-solves due in the next 7 days" />
          </section>

          {view.topics.length > 0 && (
            <Section title="Topics" note="Slowest first, by median time to Accepted.">
              <GroupTable rows={view.topics} label="Topic" />
            </Section>
          )}

          {view.difficulties.length > 0 && (
            <Section title="By difficulty">
              <GroupTable rows={view.difficulties} label="Difficulty" />
            </Section>
          )}

          <Section title="Recent attempts" note="↻ marks a scheduled re-solve.">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-[13px] text-muted">
                    <th className="pb-2 font-medium">Started</th>
                    <th className="pb-2 font-medium">Problem</th>
                    <th className="pb-2 font-medium">Result</th>
                    <th className="pb-2 text-right font-medium">Time</th>
                    <th className="pb-2 text-right font-medium">Wrong submissions</th>
                  </tr>
                </thead>
                <tbody>
                  {view.recent.map((attempt) => (
                    <tr key={`${attempt.slug}-${attempt.id}`} className="border-t border-ink-700/70">
                      <td className="py-2.5 pr-3 whitespace-nowrap text-muted">
                        {new Date(attempt.id).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        {attempt.review && <span className="ml-1.5 text-tape-hi" title="Scheduled re-solve">↻</span>}
                      </td>
                      <td className="py-2.5 pr-3">
                        <a href={problemUrl(attempt.slug)} target="_blank" rel="noreferrer" className="hover:text-tape-hi hover:underline">
                          {attempt.title}
                        </a>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Outcome outcome={attempt.outcome} />
                      </td>
                      <td className="py-2.5 text-right tabular-nums">{duration(attempt.solveMs)}</td>
                      <td className="py-2.5 text-right tabular-nums">{attempt.wrongSubmissions ?? "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}

      <Section id="settings" title="Settings">
        <SettingsSection />
      </Section>

      <SupportCard highlight={highlightSupport} />

      <Section title="Your data">
        <DataControls />
      </Section>
    </div>
  );
}
