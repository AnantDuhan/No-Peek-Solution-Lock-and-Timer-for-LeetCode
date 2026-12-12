import { useEffect, useState } from "react";
import { getHistory, onHistoryChanged } from "../storage/history";
import { dueProblems } from "../shared/stats";
import { openDashboard } from "./openDashboard";

/** "3 problems due for a blind re-solve" plus the way into the dashboard. */
export default function DueSummary() {
  const [due, setDue] = useState<number | null>(null);

  useEffect(() => {
    const load = () => void getHistory().then((history) => setDue(dueProblems(history, Date.now()).length));
    load();
    return onHistoryChanged(load);
  }, []);

  return (
    <div className="flex items-center justify-between gap-3 border-t border-ink-700 px-5 py-4">
      <p className="text-[15px] leading-snug">
        {due === null ? (
          " "
        ) : due > 0 ? (
          <>
            <span className="font-display text-2xl font-extrabold text-tape-hi">{due}</span>{" "}
            {due === 1 ? "problem is" : "problems are"} due for a blind re-solve
          </>
        ) : (
          <span className="text-soft">Nothing due for a re-solve</span>
        )}
      </p>
      <button
        className="shrink-0 rounded-lg border border-ink-700 px-3 py-1.5 text-sm font-semibold text-paper hover:border-muted"
        onClick={() => openDashboard()}
      >
        Open dashboard
      </button>
    </div>
  );
}
