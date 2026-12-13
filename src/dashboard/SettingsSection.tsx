import { useEffect, useState } from "react";
import {
  MAX_THINK_TIME,
  MIN_THINK_TIME,
  clampThinkTime,
  loadSettings,
  onSettingsChanged,
  saveSettings,
  type UserSettings,
} from "../storage/settings";
import Toggle from "../shared/ui/Toggle";

/**
 * Settings, saved as you change them. They live here rather than in the
 * popup, which keeps only the timer, the due count and the picker.
 */
export default function SettingsSection() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  // Text, so the field can be cleared while typing.
  const [thinkTimeInput, setThinkTimeInput] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    void loadSettings().then((stored) => {
      setSettings(stored);
      setThinkTimeInput(String(stored.thinkTime));
    });
    return onSettingsChanged((next) => {
      setSettings(next);
      setThinkTimeInput(String(next.thinkTime));
    });
  }, []);

  if (!settings) return null;

  const save = async (patch: Partial<UserSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      await saveSettings(next);
      setStatus("Saved. Open LeetCode tabs use it right away.");
    } catch {
      setStatus("Couldn’t save that change. Try again.");
    }
  };

  const commitThinkTime = () => {
    const thinkTime = clampThinkTime(thinkTimeInput);
    setThinkTimeInput(String(thinkTime));
    if (thinkTime !== settings.thinkTime) void save({ thinkTime });
  };

  const off = !settings.enabled;
  return (
    <div className="max-w-xl space-y-5">
      <Toggle label="Lock solutions on LeetCode" checked={settings.enabled} onChange={(enabled) => void save({ enabled })} />

      <div className={off ? "opacity-50" : ""}>
        <label className="flex items-center justify-between gap-4">
          <span className="text-[15px] font-semibold">Think time</span>
          <span className="flex items-center gap-2 text-sm text-soft">
            <input
              className="w-20 rounded-md border border-ink-700 bg-ink-800 px-2 py-1.5 text-right font-display text-xl font-bold text-paper tabular-nums focus:border-tape focus:outline-none"
              type="number"
              inputMode="numeric"
              min={MIN_THINK_TIME}
              max={MAX_THINK_TIME}
              value={thinkTimeInput}
              disabled={off}
              onChange={(e) => setThinkTimeInput(e.target.value)}
              onBlur={commitThinkTime}
              onKeyDown={(e) => e.key === "Enter" && commitThinkTime()}
            />
            minutes
          </span>
        </label>
        <p className="mt-1 text-[13px] leading-snug text-muted">
          How long solutions stay locked after you start. Between {MIN_THINK_TIME} and {MAX_THINK_TIME} minutes.
        </p>
      </div>

      <Toggle
        label="Hide topics and hints until halfway"
        hint="Topic tags give away the approach. They stay closed until half the think time has passed, and LeetCode's hints then open one at a time. A solve after opening a hint counts as “solved with hints” and comes back on the same schedule instead of moving up."
        checked={settings.gateHints}
        disabled={off}
        onChange={(gateHints) => void save({ gateHints })}
      />
      <Toggle
        label="Strict mode"
        hint={
          settings.strictMode
            ? "No way to reveal solutions before the timer ends."
            : "A “Reveal anyway” button appears on locked sections."
        }
        checked={settings.strictMode}
        disabled={off}
        onChange={(strictMode) => void save({ strictMode })}
      />
      <Toggle
        label="Reset code on start"
        hint="A fresh attempt starts from the default template, like the editor’s Reset button. If the editor already has code, you’re asked first. Your LeetCode submissions aren’t affected."
        checked={settings.resetCode}
        disabled={off}
        onChange={(resetCode) => void save({ resetCode })}
      />

      {status && (
        <p className="text-[13px] text-muted" role="status">
          {status}
        </p>
      )}
    </div>
  );
}
