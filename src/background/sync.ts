import { getHistory, getSyncState, setSyncState, type History } from "../storage/history";
import { loadSettings, onSettingsChanged } from "../storage/settings";
import { BUCKETS, BUCKET_KEY, META_KEY, mergeHistories, packHistory, unpackHistory, type SyncMeta } from "../storage/syncCodec";

/**
 * History sync between computers, through chrome.storage.sync: Chrome carries
 * it to every browser signed in to the same Chrome profile with sync on. No
 * server of ours is involved.
 *
 * - push: after this computer's history changes, write the packed history to
 *   storage.sync (only the items that changed).
 * - pull: when storage.sync changes, merge what arrived into "syncRemote",
 *   which history.ts merges into every read.
 *
 * "syncRemote" only ever grows (apart from deletes): a problem that another
 * computer had to leave out for space is kept here once it has arrived.
 */

export interface SyncStatus {
  /** Epoch ms of the last successful push or pull. */
  at: number;
  synced: number;
  total: number;
  error?: string;
}

const PUSH_DELAY_MS = 4000;
let pushTimer: ReturnType<typeof setTimeout> | null = null;

async function enabled(): Promise<boolean> {
  return (await loadSettings()).syncHistory;
}

async function setStatus(status: SyncStatus): Promise<void> {
  await chrome.storage.local.set({ syncStatus: status });
}

async function pull(): Promise<void> {
  if (!(await enabled())) return;
  const items = await chrome.storage.sync.get(null);
  const meta = items[META_KEY] as SyncMeta | undefined;
  const state = await getSyncState();
  const clearedAt = Math.max(state.clearedAt ?? 0, meta?.clearedAt ?? 0);
  if (clearedAt !== (state.clearedAt ?? 0)) await setSyncState({ ...state, clearedAt });

  const { syncRemote } = (await chrome.storage.local.get("syncRemote")) as { syncRemote?: History };
  const next = mergeHistories(syncRemote ?? {}, unpackHistory(items), clearedAt);
  if (JSON.stringify(next) !== JSON.stringify(syncRemote ?? {})) await chrome.storage.local.set({ syncRemote: next });
}

async function push(): Promise<void> {
  if (!(await enabled())) return;
  try {
    // Take in what's in sync storage right now first, so this write can't drop
    // problems another computer pushed since our last pull.
    await pull();
    const history = await getHistory();
    const { items, synced, total } = packHistory(history);
    const meta: SyncMeta = { v: 1, clearedAt: (await getSyncState()).clearedAt ?? 0 };
    const current = await chrome.storage.sync.get([...Object.keys(items), META_KEY]);
    const changes: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(items)) {
      if (JSON.stringify(current[key] ?? []) !== JSON.stringify(value)) changes[key] = value;
    }
    if (JSON.stringify(current[META_KEY]) !== JSON.stringify(meta)) changes[META_KEY] = meta;
    // One set() call is one write operation, well inside Chrome's per-minute limit.
    if (Object.keys(changes).length) await chrome.storage.sync.set(changes);
    await setStatus({ at: Date.now(), synced, total });
  } catch (error) {
    await setStatus({ at: Date.now(), synced: 0, total: 0, error: error instanceof Error ? error.message : String(error) });
  }
}

function schedulePush(): void {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    void push();
  }, PUSH_DELAY_MS);
}

/** Removes the synced copy (sync turned off). Each computer keeps its own history. */
async function removeSyncedCopy(): Promise<void> {
  await chrome.storage.sync.remove([...Array.from({ length: BUCKETS }, (_, i) => BUCKET_KEY(i)), META_KEY]);
  await chrome.storage.local.remove("syncStatus");
}

async function syncNow(): Promise<void> {
  await pull();
  await push();
}

export function startHistorySync(): void {
  chrome.runtime.onInstalled.addListener(() => void syncNow());
  chrome.runtime.onStartup.addListener(() => void syncNow());
  chrome.storage.onChanged.addListener((changes, area) => {
    // syncRemote too: pushing after a pull writes nothing new but keeps the status line current.
    if (area === "local" && (changes.history || changes.syncState || changes.syncRemote)) schedulePush();
    if (area === "sync" && Object.keys(changes).some((key) => key === META_KEY || /^h\d+$/.test(key))) void pull();
  });
  let wasOn: boolean | null = null;
  void loadSettings().then((s) => (wasOn = s.syncHistory));
  onSettingsChanged((settings) => {
    if (wasOn === settings.syncHistory) return;
    wasOn = settings.syncHistory;
    void (settings.syncHistory ? syncNow() : removeSyncedCopy());
  });
}
