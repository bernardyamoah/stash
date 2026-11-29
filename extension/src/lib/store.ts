// Settings and the device key, in chrome.storage.local. The key never goes to storage.sync:
// each browser pairs as its own device (API.md: one key per device, never shared).
import type { Device, Settings } from './types.ts';

export const DEFAULT_SETTINGS: Settings = {
  baseUrl: 'https://stash.bernardyamoah.com/api', // the built-in library; self-hosters change it in Options
  toolbar: 'popup',
  menus: { image: true, selection: true, link: true, page: true },
  neverSave: [],
};

export async function getSettings(): Promise<Settings> {
  const { settings } = (await chrome.storage.local.get('settings')) as { settings?: Partial<Settings> };
  return { ...DEFAULT_SETTINGS, ...settings, menus: { ...DEFAULT_SETTINGS.menus, ...settings?.menus } };
}

export async function setSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.local.set({ settings: { ...(await getSettings()), ...patch } });
}

/** The paired device, if it belongs to the library the settings point at. */
export async function getDevice(settings?: Settings): Promise<Device | null> {
  const s = settings ?? (await getSettings());
  const { device } = (await chrome.storage.local.get('device')) as { device?: Device };
  return device && device.baseUrl === s.baseUrl ? device : null;
}

export const isMac = (): boolean => /Mac/i.test(navigator.platform || navigator.userAgent);
