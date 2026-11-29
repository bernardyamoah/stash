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
};
export type HapticKind = 'confirm' | 'threshold-on' | 'threshold-off' | 'long-press';

type Native = {
  readShare(): Promise<SharePayload | null>;
  waitForFocus(timeoutMs: number): Promise<boolean>;
  close(): void;
  openApp(): void;
  haptic(kind: HapticKind): void;
};

export default requireNativeModule<Native>('StashShare');
