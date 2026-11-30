// Android notifications for shared boards (DESIGN.md Notifications). No push service: a sync round finds new
// saves, people and invites (sync/shared.ts Activity), and this posts them while Stash isn't on screen. A
// background task syncs shared boards about every 15 minutes (WorkManager's floor) while the app is closed.
// Imported once from app/_layout.tsx, so the task is defined before Android can wake it.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import * as TaskManager from 'expo-task-manager';
import { AppState, Platform } from 'react-native';
import { type Activity, notifyText, onActivity, syncShared } from './sync/shared';

const TASK = 'stash.shared-sync';
const CHANNEL = 'shared';
// Set while the app's own listener posts, so a background run in the same process doesn't post again.
let listening = false;

/** Where tapping it goes: an invite to Activity (Join is there), anything else to its board. */
const target = (a: Activity) => (a.kind === 'invite' || !a.board ? '/activity' : `/shared/${a.board}`);

async function post(list: Activity[]) {
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  for (const a of list) {
    await Notifications.scheduleNotificationAsync({
      // One per person and board: a later round replaces it with the folded count instead of stacking.
      identifier: `${a.kind}:${a.board}:${a.who}`,
      content: { ...notifyText(a), data: { url: target(a) } },
      trigger: { channelId: CHANNEL },
    });
  }
}

TaskManager.defineTask(TASK, async () => {
  // Headless: no screen registered a listener, so this run posts what it finds itself.
  const off = listening ? () => {} : onActivity((a) => void post(a));
  try {
    await syncShared();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  } finally {
    off();
  }
});

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Android 13+ asks once; called when you share or join a board, where it's clearly wanted. */
export async function askToNotify() {
  if (Platform.OS !== 'android') return;
  const now = await Notifications.getPermissionsAsync();
  if (!now.granted && now.canAskAgain) await Notifications.requestPermissionsAsync();
}

/** Starts it all: the channel, the background task, posting while in the background, and opening a tapped one. */
export function startNotifications(): () => void {
  if (Platform.OS !== 'android') return () => {};
  void Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Shared boards', importance: Notifications.AndroidImportance.DEFAULT });
  void BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }).catch(() => {});
  listening = true;
  const off = onActivity((a) => { if (AppState.currentState !== 'active') void post(a); });
  const open = (r: Notifications.NotificationResponse | null) => {
    const url = r?.notification.request.content.data?.url;
    if (typeof url === 'string') router.push(url as never);
  };
  void Notifications.getLastNotificationResponseAsync().then(open);
  const tap = Notifications.addNotificationResponseReceivedListener(open);
  return () => { listening = false; off(); tap.remove(); };
}
