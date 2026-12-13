import { useEffect, useState } from "react";
import {
  DEFAULT_SETTINGS,
  MAX_THINK_TIME,
  MIN_THINK_TIME,
  clampThinkTime,
  loadSettings,
  saveSettings,
  type UserSettings,
} from "../storage/settings";
import CurrentProblem from "./CurrentProblem";
import DueSummary from "./DueSummary";
import { openDashboard } from "./openDashboard";
import { hasSupportLinks } from "../shared/support";
import Mark from "../shared/ui/Mark";
import Toggle from "../shared/ui/Toggle";
import RandomPicker from "../shared/ui/RandomPicker";

type SaveState = "idle" | "saving" | "saved" | "error";

export default function Popup() {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  // What's actually stored; drives the live timer, unlike unsaved edits.
  const [savedSettings, setSavedSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  // Kept as text so the field can be cleared while typing.
  const [thinkTimeInput, setThinkTimeInput] = useState(String(DEFAULT_SETTINGS.thinkTime));
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  useEffect(() => {
    loadSettings().then((stored) => {
      setSettings(stored);
      setSavedSettings(stored);
      setThinkTimeInput(String(stored.thinkTime));
      setLoaded(true);
    });
  }, []);

  const update = (patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    setSaveState("idle");
  };

  const handleSave = async () => {
    const thinkTime = clampThinkTime(thinkTimeInput);
    const next = { ...settings, thinkTime };
    setThinkTimeInput(String(thinkTime));
    setSettings(next);
    setSaveState("saving");
    try {
      await saveSettings(next);
      setSavedSettings(next);
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  };

  return (
    <div className="w-[360px] bg-ink-900 text-paper">
      <header className="px-5 pt-5">
        <Mark />
      </header>

      {loaded && <CurrentProblem settings={savedSettings} />}
      <DueSummary />

      <section aria-label="Random problem" className="border-t border-ink-700 px-5 py-5">
        <h2 className="mb-3 text-[15px] font-semibold">Random problem</h2>
        <RandomPicker layout="popup" />
      </section>

      <section aria-label="Settings" className="space-y-4 border-t border-ink-700 px-5 py-5">
        <Toggle
          label="Lock solutions on LeetCode"
          checked={settings.enabled}
          disabled={!loaded}
          onChange={(enabled) => update({ enabled })}
        />
        <Toggle
          label="Strict mode"
          hint={
            settings.strictMode
              ? "No way to reveal solutions before the timer ends."
              : "A “Reveal anyway” button appears on locked sections."
          }
          checked={settings.strictMode}
          disabled={!loaded || !settings.enabled}
          onChange={(strictMode) => update({ strictMode })}
        />
        <Toggle
          label="Reset code on start"
          hint="A fresh attempt starts from the default template, like the editor’s Reset button. If the editor already has code, you’re asked first. Your LeetCode submissions aren’t affected."
          checked={settings.resetCode}
          disabled={!loaded || !settings.enabled}
          onChange={(resetCode) => update({ resetCode })}
        />

        <div className={!loaded || !settings.enabled ? "opacity-50" : ""}>
          <label className="flex items-center justify-between gap-4">
            <span className="text-[15px] font-semibold">Think time</span>
            <span className="flex items-center gap-2 text-sm text-soft">
              <input
                className="w-16 rounded-md border border-ink-700 bg-ink-800 px-2 py-1.5 text-right font-display text-xl font-bold text-paper tabular-nums focus:border-tape focus:outline-none"
                type="number"
                inputMode="numeric"
                min={MIN_THINK_TIME}
                max={MAX_THINK_TIME}
                value={thinkTimeInput}
                disabled={!loaded || !settings.enabled}
                onChange={(e) => {
                  setThinkTimeInput(e.target.value);
                  setSaveState("idle");
                }}
              />
              minutes
            </span>
          </label>
          <p className="mt-1 text-[13px] leading-snug text-muted">
            Between {MIN_THINK_TIME} and {MAX_THINK_TIME}. Changes reach open tabs right away.
          </p>
        </div>

        <button
          className="w-full rounded-lg bg-tape py-2.5 text-[15px] font-bold text-tape-ink hover:bg-tape-hi disabled:opacity-50"
          onClick={handleSave}
          disabled={!loaded || saveState === "saving"}
        >
          {saveState === "saved" ? "Settings saved" : saveState === "saving" ? "Saving…" : "Save settings"}
        </button>
        {saveState === "error" && (
          <p className="text-[13px] text-stop" role="alert">Couldn’t save your settings. Try again.</p>
        )}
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
