import { requireNativeModule } from 'expo-modules-core';

export type SharedMedia = {
  uri: string;
  mime: string;
  width?: number;
  height?: number;
  poster?: string; // video frame or audio cover art
  duration?: number; // ms
  title?: string | null;
  artist?: string | null;
};
export type SharePayload = {
  action: string | null; // SEND, PROCESS_TEXT, or app.stash.SAVE_CLIPBOARD from the tile
  type: string | null;
  text: string | null;
  subject: string | null;
  referrer: string | null;
  media: SharedMedia | null;
  /** A shared file over the 100 MB limit: nothing was copied (media is null). */
  tooBig?: boolean;
};
export type HapticKind = 'confirm' | 'threshold-on' | 'threshold-off' | 'long-press';

type Native = {
  readShare(): Promise<SharePayload | null>;
  waitForFocus(timeoutMs: number): Promise<boolean>;
  close(): void;
  openApp(): void;
  haptic(kind: HapticKind): void;
  /** Android 13+: asks the system to add the "Save clipboard" tile. True if it's in the panel now. */
  addTile(): Promise<boolean>;
  /** Whether the tile is in the Quick Settings panel, as far as Stash has seen. */
  tileAdded(): boolean;
};

export default requireNativeModule<Native>('StashShare');
