// In-app bottom sheets are the platform's own (design decision, 29 Nov 2026: custom sheets didn't look
// native). <Sheet> keeps its props, but its content renders in the `sheet` route, which Expo
// Router presents as a react-native-screens form sheet: Material BottomSheetBehavior on Android,
// with the native grabber, drag, scrim, back gesture and keyboard handling.
import { router } from 'expo-router';
import { useEffect, useId, useSyncExternalStore, type ReactNode } from 'react';

type Content = { id: string; title?: string; children: ReactNode; onClose: () => void };

let current: Content | null = null;
let routeOpen = false;
let closing = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const sheetStore = {
  subscribe(l: () => void) { listeners.add(l); return () => void listeners.delete(l); },
  get: () => current,
  /** The route mounted. */
  opened() { routeOpen = true; },
  /** The route went away: a swipe, back or scrim tap counts as the sheet's onClose. */
  closed() {
    routeOpen = false;
    const was = current;
    current = null;
    if (was && !closing) was.onClose();
    closing = false;
    emit();
  },
};

export const useSheetContent = () => useSyncExternalStore(sheetStore.subscribe, sheetStore.get);

type Props = { visible: boolean; onClose: () => void; title?: string; children: ReactNode };

export function Sheet({ visible, onClose, title, children }: Props) {
  const id = useId();
  // Keep the route's copy current so the sheet re-renders with its owner's state.
  useEffect(() => {
    if (!visible) return;
    current = { id, title, children, onClose };
    emit();
  });
  useEffect(() => {
    if (!visible) return;
    if (!routeOpen) { routeOpen = true; router.push('/sheet'); }
    // One cleanup covers closing and unmounting while open (a keyed sheet swapped for a fresh one).
    return () => {
      if (current?.id !== id) return;
      // Defer: a sibling sheet opening in the same commit swaps content instead of pop-then-push.
      const mine = current;
      setTimeout(() => {
        if (current !== mine || !routeOpen) return;
        closing = true;
        router.back();
      }, 0);
    };
  }, [visible]);
  return null;
}
