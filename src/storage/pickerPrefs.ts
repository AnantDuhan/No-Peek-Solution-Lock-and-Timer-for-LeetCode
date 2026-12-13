import { DEFAULT_PICKER_PREFS, type PickerPrefs } from "../shared/picker";

/** The picker's last-used filters, kept on this device only. */
const KEY = "pickerPrefs";

export async function loadPickerPrefs(): Promise<PickerPrefs> {
  const stored = (await chrome.storage.local.get(KEY))[KEY] as Partial<PickerPrefs> | undefined;
  return { ...DEFAULT_PICKER_PREFS, ...(stored ?? {}) };
}

export async function savePickerPrefs(prefs: PickerPrefs): Promise<void> {
  await chrome.storage.local.set({ [KEY]: prefs });
}
