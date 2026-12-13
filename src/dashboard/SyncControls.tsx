import { useEffect, useState } from "react";
import type { SyncStatus } from "../background/sync";
import { loadSettings, onSettingsChanged, saveSettings, type UserSettings } from "../storage/settings";
import Toggle from "../shared/ui/Toggle";

function ago(at: number, now: number): string {
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  return new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** The "Sync history across my computers" switch and what sync last did. */
export default function SyncControls() {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    void loadSettings().then(setSettings);
    const unsubscribe = onSettingsChanged(setSettings);
    const read = () =>
      void chrome.storage.local.get("syncStatus").then((r) => setStatus((r.syncStatus as SyncStatus) ?? null));
    read();
    const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === "local" && changes.syncStatus) {
        read();
        setNow(Date.now());
      }
    };
    chrome.storage.onChanged.addListener(handler);
    return () => {
      unsubscribe();
      chrome.storage.onChanged.removeListener(handler);
    };
  }, []);

  if (!settings) return null;
  const on = settings.syncHistory;

  let line: string;
  let tone = "text-soft";
  if (!on) line = "Sync is off. Your history stays on this computer only.";
  else if (status?.error) {
    line = `Couldn't sync: ${status.error}. Your history is safe on this computer.`;
    tone = "text-stop";
  } else if (!status) line = "Syncing for the first time…";
  else if (status.synced < status.total) {
    line = `Synced ${ago(status.at, now)}. Chrome's sync space is full, so your ${status.synced} most recently practised problems (of ${status.total}) sync. All ${status.total} stay on this computer.`;
    tone = "text-hold";
  } else line = `Synced ${ago(status.at, now)}. ${status.total} problem${status.total === 1 ? "" : "s"}.`;

  return (
    <div className="max-w-xl space-y-2">
      <Toggle
        label="Sync history across my computers"
        hint="Uses Chrome sync, like your settings. Install No Peek on any computer signed in to the same Chrome profile with sync turned on, and your history appears there. Nothing goes to a server of ours."
        checked={on}
        onChange={(syncHistory) => {
          const next = { ...settings, syncHistory };
          setSettings(next);
          void saveSettings(next);
        }}
      />
      <p className={`text-[13px] leading-snug ${tone}`} role="status">
        {line}
      </p>
    </div>
  );
}
