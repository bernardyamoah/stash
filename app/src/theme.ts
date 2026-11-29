// Stash design tokens. Source of truth: copy/DESIGN.md (names kept, camelCased).
// This is the app's one theme file: no parallel token set anywhere else.
import { Storage } from 'expo-sqlite/kv-store';
import { Appearance, useColorScheme } from 'react-native';
import { Easing, cubicBezier } from 'react-native-reanimated';

const light = {
  accent: '#2B3FFF',
  accentSoft: '#EEF0FF',
  accentInk: '#2232D9',
  accentOnInk: '#9CA7FF',
  ink: '#221E27',
  onInk: '#FFFFFF',
  onInkMuted: '#FFFFFFA6',
  textPrimary: '#2A2630',
  textSecondary: '#67646B',
  textTertiary: '#9B999E',
  bg: '#FAFAFC',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  sunken: '#F1F1F5',
  border: '#E4E4EA',
  mediaOutline: '#0000001A',
  success: '#16A34A',
  danger: '#DC2626',
  scrim: '#0D0D1266',
};

export type Colors = typeof light;

const dark: Colors = {
  accent: '#7383FF',
  accentSoft: '#191C3A',
  accentInk: '#A3ADFF',
  accentOnInk: '#2232D9', // not in DESIGN.md yet; settle when the snackbar ships
  ink: '#F4F3F8',
  onInk: '#0D0D12',
  onInkMuted: '#0D0D12A6', // same: derived, not from DESIGN.md
  textPrimary: '#E6E5EA',
  textSecondary: '#A1A0A5',
  textTertiary: '#69696E',
  bg: '#0D0D12',
  surface: '#16161C',
  surfaceRaised: '#1E1E26',
  sunken: '#1B1B23',
  border: '#2A2A34',
  mediaOutline: '#FFFFFF1A',
  success: '#22C55E',
  danger: '#EF4444',
  scrim: '#0D0D1266',
};

// Settings > Theme (A14). Goes through the platform override, so useColorScheme(), the status
// bar and native dialogs all follow, and useColors() needs no store of its own.
export type ThemeChoice = 'light' | 'dark' | 'auto';
export const themeChoice = (): ThemeChoice => (Storage.getItemSync('theme') as ThemeChoice | null) ?? 'auto';
export function setThemeChoice(choice: ThemeChoice) {
  Storage.setItemSync('theme', choice);
  Appearance.setColorScheme(choice);
}
Appearance.setColorScheme(themeChoice());

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

// Schibsted Grotesk, cut to static files at the four weights DESIGN.md uses
// (Android can't pick 450/550 from the variable font). fontFamily = file name.
export const font = {
  w400: 'SchibstedGrotesk-400',
  w400i: 'SchibstedGrotesk-400Italic',
  w450: 'SchibstedGrotesk-450',
  w550: 'SchibstedGrotesk-550',
  w600: 'SchibstedGrotesk-600',
  mono: 'JetBrainsMono-400',
};

export const type = {
  wordmark: { fontFamily: font.w600, fontSize: 28, lineHeight: 34, letterSpacing: -0.98 },
  display: { fontFamily: font.w550, fontSize: 28, lineHeight: 34, letterSpacing: -0.98 },
  title: { fontFamily: font.w550, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  body: { fontFamily: font.w400, fontSize: 15, lineHeight: 22, letterSpacing: -0.15 },
  cardTitle: { fontFamily: font.w450, fontSize: 14, lineHeight: 19 },
  label: { fontFamily: font.w400, fontSize: 12, lineHeight: 16 },
  labelStrong: { fontFamily: font.w450, fontSize: 12, lineHeight: 16 },
  chip: { fontFamily: font.w450, fontSize: 11, lineHeight: 14, letterSpacing: 0.22 },
  code: { fontFamily: font.mono, fontSize: 12, lineHeight: 18 },
  // Mobile pass (stash.pen "02 Components"), not in DESIGN.md's hierarchy yet: list supporting
  // text, list subheaders, and button labels (the ink button, FAB and bottom app bar).
  supporting: { fontFamily: font.w400, fontSize: 14, lineHeight: 19 },
  subheader: { fontFamily: font.w550, fontSize: 14, lineHeight: 19 },
  button: { fontFamily: font.w450, fontSize: 15, lineHeight: 20 },
} as const;

export const radius = { menuRow: 6, button: 10, input: 12, card: 14, sheet: 24, pill: 999 };

// motion-spec.md section 1. Springs are written as the tokens' duration + dampingRatio
// (1 - bounce). Reanimated treats `duration` as perceptual and settles in about 1.5x,
// so these run stiffer than section 6's table; tune on the phone (spec section 6 says so).
export const ease = {
  out: Easing.bezier(0.23, 1, 0.32, 1),
  inOut: Easing.bezier(0.77, 0, 0.175, 1),
  drawer: Easing.bezier(0.32, 0.72, 0, 1),
};
export const cssEase = { out: cubicBezier(0.23, 1, 0.32, 1) };
export const spring = {
  snap: { duration: 300, dampingRatio: 1 },
  layout: { duration: 350, dampingRatio: 1 },
  release: { duration: 450, dampingRatio: 0.85 },
  lift: { duration: 250, dampingRatio: 0.8 },
};
export const t = { pressDown: 120, pressUp: 160, micro: 150, pop: 180, sheetIn: 500, sheetOut: 400 };
