import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, onSettingsChanged, type UserSettings } from "../storage/settings";
import CurrentProblem from "./CurrentProblem";
import DueSummary from "./DueSummary";
import { openDashboard } from "./openDashboard";
import { hasSupportLinks } from "../shared/support";
import Mark from "../shared/ui/Mark";
import RandomPicker from "../shared/ui/RandomPicker";

export default function Popup() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void loadSettings().then((stored) => {
      setSettings(stored);
      setLoaded(true);
    });
    return onSettingsChanged(setSettings);
  }, []);

  return (
    <div className="w-[360px] bg-ink-900 text-paper">
      <header className="flex items-center justify-between px-5 pt-5">
        <Mark />
        <button
          className="rounded-lg px-2 py-1 text-sm font-semibold text-soft hover:text-paper"
          onClick={() => openDashboard("#settings")}
        >
          Settings
        </button>
      </header>

      {loaded && <CurrentProblem settings={settings} />}
      <DueSummary />

      <section aria-label="Random problem" className="border-t border-ink-700 px-5 py-5">
        <h2 className="mb-3 text-[15px] font-semibold">Random problem</h2>
        <RandomPicker layout="popup" />
      </section>

      {hasSupportLinks() && (
        <p className="border-t border-ink-700 px-5 py-3 text-[13px] text-muted">
          Free and ad-free.{" "}
          <button className="font-semibold text-tape-hi hover:underline" onClick={() => openDashboard("#support")}>
            Support this project
          </button>
        </p>
      )}
    </div>
  );
}
