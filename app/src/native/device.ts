import type { Rest } from "../domain/workout";

export const randomUUID = () => crypto.randomUUID();
export const AndroidHaptics = { Toggle_Off: 10, Confirm: 20, Reject: 40 };
export const NotificationFeedbackType = { Success: 80 };

export function performAndroidHapticsAsync(duration: number) {
  navigator.vibrate?.(duration);

  return Promise.resolve();
}

export const notificationAsync = performAndroidHapticsAsync;

export const selectionAsync = () => performAndroidHapticsAsync(10);

export function openBrowserAsync(url: string) {
  const target = new URL(url);

  if (target.protocol !== "https:") {
    throw new Error("Expected an HTTPS link");
  }

  location.assign(target.href);
}

let timer: number | undefined;

export async function enableRestAlerts() {
  return "Notification" in window && (await Notification.requestPermission()) === "granted";
}

export function syncRestAlert(rest: Rest | null, enabled: boolean, onError: () => void) {
  window.clearTimeout(timer);

  if (enabled && rest && rest.endsAt > Date.now()) {
    timer = window.setTimeout(() => {
      try {
        const alert = new Notification("Rest complete", { body: "Ready for your next set?" });
        setTimeout(() => alert.close(), 10000);
      } catch {
        onError();
      }
    }, rest.endsAt - Date.now());
  }
}

let lock: WakeLockSentinel | undefined;
let generation = 0;

export async function activateKeepAwakeAsync() {
  const current = ++generation;
  const next = await navigator.wakeLock.request("screen");

  if (current === generation) {
    lock = next;
  } else {
    await next.release();
  }
}

export async function deactivateKeepAwake() {
  generation++;
  await lock?.release();
  lock = undefined;
}

// Only Android publishes home-screen widgets and ongoing notifications.
export function syncWidget() {}

export function syncWorkoutNotification() {}

export function listenRestControls() {
  return () => {};
}
