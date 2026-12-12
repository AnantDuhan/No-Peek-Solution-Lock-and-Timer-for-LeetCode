import { useEffect, useState } from "react";
import { parseRoute } from "../content/route";
import {
  getSession,
  isPaused,
  onSessionsChanged,
  pauseSession,
  restartSession,
  resumeSession,
  type ProblemSession,
} from "../storage/sessions";
import type { UserSettings } from "../storage/settings";
import { formatRemaining, remainingMs } from "../shared/timing";

interface ActiveProblem {
  slug: string;
  title: string;
}

/** Live countdown and controls for the problem open in the active tab. */
export default function CurrentProblem({ settings }: { settings: UserSettings }) {
  const [problem, setProblem] = useState<ActiveProblem | null | undefined>(undefined);
  const [session, setSession] = useState<ProblemSession | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [confirmRestart, setConfirmRestart] = useState(false);

  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      // tab.url is readable for leetcode.com tabs thanks to the host permission.
      const url = tab?.url ? new URL(tab.url) : null;
      const route = url?.hostname === "leetcode.com" ? parseRoute(url.pathname) : null;
      setProblem(
        route
          ? { slug: route.slug, title: tab?.title?.replace(/\s*-\s*LeetCode\s*$/, "") || route.slug }
          : null,
      );
    });
  }, []);

  useEffect(() => {
    if (!problem) return;
    const load = () => void getSession(problem.slug).then(setSession);
    load();
    const unsubscribe = onSessionsChanged(load);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [problem]);

  useEffect(() => {
    if (!confirmRestart) return;
    const timeout = setTimeout(() => setConfirmRestart(false), 4000);
    return () => clearTimeout(timeout);
  }, [confirmRestart]);

  if (problem === undefined) return null;

  const ms = session ? remainingMs(session, settings, now) : 0;
  const locked = !!session && ms > 0;
  const paused = !!session && isPaused(session);

  let status: string;
  if (!problem) status = "Open a LeetCode problem to see its timer here.";
  else if (!settings.enabled) status = "No Peek is turned off.";
  else if (!session) status = "Not started. Click “Start solving” on the problem page.";
  else if (session.solvedAt) status = `Solved in ${formatRemaining(session.elapsedMs)}. Solutions are open.`;
  else if (!locked) status = session.revealedEarly ? "Solutions revealed early" : "Solutions unlocked";
  else if (paused) status = session.pausedBy === "auto" ? "Paused while the tab was hidden" : "Paused";
  else status = "until solutions unlock";

  const togglePause = () => {
    if (!problem) return;
    void (paused ? resumeSession(problem.slug) : pauseSession(problem.slug, "user"));
  };

  const restart = () => {
    if (!problem) return;
    if (!confirmRestart) {
      setConfirmRestart(true);
      return;
    }
    setConfirmRestart(false);
    void restartSession(problem.slug);
  };

  const timing = settings.enabled && locked;
  return (
    <section aria-label="Current problem" className="px-5 pt-4 pb-5">
      {problem && <p className="truncate text-[15px] font-semibold">{problem.title}</p>}
      {timing && (
        <p
          className={`mt-1 font-display text-6xl leading-none font-extrabold tabular-nums ${
            paused ? "text-hold" : "text-tape-hi"
          }`}
        >
          {formatRemaining(ms)}
        </p>
      )}
      <p className={`text-sm ${timing ? "mt-1 text-muted" : "mt-1 text-soft"}`}>{status}</p>

      {timing && (
        <div className="mt-4 flex gap-2">
          <button
            className="flex-1 rounded-lg border border-ink-700 bg-ink-800 py-2 text-sm font-semibold hover:border-muted"
            onClick={togglePause}
          >
            <span className="inline-flex items-center gap-2">
              <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                {paused ? (
                  <path d="M4.5 2.8v10.4a.8.8 0 0 0 1.2.7l8.3-5.2a.8.8 0 0 0 0-1.4L5.7 2.1a.8.8 0 0 0-1.2.7z" fill="currentColor" />
                ) : (
                  <>
                    <rect x="3.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" />
                    <rect x="9.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" />
                  </>
                )}
              </svg>
              {paused ? "Resume" : "Pause"}
            </span>
          </button>
          <button
            className={`flex-1 rounded-lg border py-2 text-sm font-semibold ${
              confirmRestart ? "border-stop text-stop" : "border-ink-700 bg-ink-800 hover:border-muted"
            }`}
            onClick={restart}
            title="Put the full think time back. Your code is not touched."
          >
            {confirmRestart ? "Click again to restart" : "Restart timer"}
          </button>
        </div>
      )}
    </section>
  );
}
