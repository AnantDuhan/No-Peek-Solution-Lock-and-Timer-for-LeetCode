/// <reference types="node" />
import { AsyncLocalStorage, AsyncResource } from "node:async_hooks";

/**
 * A stand-in for the chrome.* APIs the extension's storage and background
 * code use, for tests. Several "computers" can share one chrome.storage.sync,
 * to test history sync end to end.
 */

type Listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;

export interface FakeComputer {
  name: string;
  local: Record<string, unknown>;
  listeners: Listener[];
  install?: () => void;
  chrome: unknown;
}

const context = new AsyncLocalStorage<FakeComputer>();
const pending: (() => void)[] = [];
let shared: Record<string, unknown> = {};
let computers: FakeComputer[] = [];
let fallback: FakeComputer | null = null;

function area(store: () => Record<string, unknown>, name: string, owner: () => FakeComputer) {
  const fire = (changes: Record<string, chrome.storage.StorageChange>) => {
    const targets = name === "sync" ? computers : [owner()];
    for (const computer of targets) {
      for (const listener of computer.listeners) {
        pending.push(() => context.run(computer, () => listener(changes, name)));
      }
    }
  };
  return {
    get: async (keys?: string | string[] | null) => {
      const data = store();
      if (keys === null || keys === undefined) return structuredClone(data);
      const out: Record<string, unknown> = {};
      for (const key of Array.isArray(keys) ? keys : [keys]) if (key in data) out[key] = structuredClone(data[key]);
      return out;
    },
    set: async (items: Record<string, unknown>) => {
      const data = store();
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const [key, value] of Object.entries(items)) {
        changes[key] = { oldValue: data[key], newValue: structuredClone(value) };
        data[key] = structuredClone(value);
      }
      fire(changes);
    },
    remove: async (keys: string | string[]) => {
      const data = store();
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        changes[key] = { oldValue: data[key] };
        delete data[key];
      }
      fire(changes);
    },
  };
}

export function createComputer(name: string): FakeComputer {
  const computer: FakeComputer = { name, local: {}, listeners: [], chrome: null };
  const self = () => computer;
  computer.chrome = {
    storage: {
      local: area(() => computer.local, "local", self),
      sync: area(() => shared, "sync", self),
      onChanged: {
        addListener: (l: Listener) => computer.listeners.push(l),
        removeListener: (l: Listener) => (computer.listeners = computer.listeners.filter((x) => x !== l)),
      },
    },
    runtime: {
      onInstalled: { addListener: (f: () => void) => (computer.install = f) },
      onStartup: { addListener: () => undefined },
      onMessage: { addListener: () => undefined },
      getURL: (p: string) => `/${p}`,
    },
    action: {
      setBadgeText: async () => undefined,
      setBadgeBackgroundColor: async () => undefined,
      setBadgeTextColor: async () => undefined,
      setTitle: async () => undefined,
    },
    tabs: { create: async () => undefined },
  };
  computers.push(computer);
  fallback ??= computer;
  return computer;
}

/** Installs the global `chrome`, routed to whichever computer is running the code. */
export function installFakeChrome(): void {
  shared = {};
  computers = [];
  fallback = null;
  pending.length = 0;
  (globalThis as { chrome?: unknown }).chrome = new Proxy(
    {},
    { get: (_t, key) => ((context.getStore() ?? fallback)!.chrome as Record<string | symbol, unknown>)[key] },
  );
}

/** Runs code as if on this computer (its storage, its listeners). */
export function on<T>(computer: FakeComputer, run: () => T): T {
  return context.run(computer, run);
}

export function sharedSync(): Record<string, unknown> {
  return shared;
}

/** Lets storage events, debounced pushes and pulls run until things are quiet. */
export async function settle(rounds = 40): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    while (pending.length) pending.shift()!();
  }
}

/**
 * Fake timers run callbacks from the test's own context, which would run a
 * computer's debounced push as the wrong computer. Call after
 * vi.useFakeTimers() so each callback runs on the computer that set it.
 */
export function bindTimersToComputers(): void {
  const set = globalThis.setTimeout;
  globalThis.setTimeout = ((fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) =>
    set(AsyncResource.bind(fn), ms, ...args)) as typeof setTimeout;
}
