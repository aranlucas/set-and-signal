import { z } from "zod";
import * as Notifications from "expo-notifications";
import { NAMES, type Rest } from "../domain/workout";

Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
});

const channel = "rest";

export async function enableRestAlerts(): Promise<boolean> {
  if (process.env.EXPO_OS !== "ios") {
    await Notifications.setNotificationChannelAsync(channel, {
      name: "Rest timer",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 200, 100, 200],
    });
  }

  const status = await Notifications.requestPermissionsAsync();

  return status.granted;
}

let queue: Promise<unknown> = Promise.resolve();

export function syncRestAlert(rest: Rest | null, enabled: boolean, onError: () => void) {
  // Serialize cancellation/scheduling so a quick second tap cannot leave a stale alert.
  queue = queue
    .then(async () => {
      await Notifications.cancelScheduledNotificationAsync("fivefold-rest");

      if (!enabled || !rest || rest.endsAt <= Date.now()) {
        return false;
      }

      await Notifications.setNotificationCategoryAsync("rest-controls", [
        {
          identifier: "rest-extend",
          buttonTitle: "+30 seconds",
          options: { opensAppToForeground: true },
        },
        {
          identifier: "rest-dismiss",
          buttonTitle: "End rest",
          options: { opensAppToForeground: true },
        },
      ]);
      await Notifications.scheduleNotificationAsync({
        identifier: "fivefold-rest",
        content: {
          title: "Ready for your next set",
          body: NAMES[rest.lift],
          categoryIdentifier: "rest-controls",
          data: { deadline: rest.endsAt },
          sound: "default",
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: rest.endsAt,
          channelId: channel,
          // setAlarmClock() is not deferred by Doze or OEM battery savers, so the
          // alert lands when the in-app countdown hits zero. Falls back to best
          // effort if the exact-alarm permission is unavailable.
          delivery: "alarmClock",
        },
      });

      return true;
    })
    .catch(() => {
      onError();

      return false;
    });
}

export function listenRestControls(act: (deadline: number, extend: boolean) => void) {
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response) {
      return;
    }

    const { actionIdentifier, notification } = response;

    if (actionIdentifier !== "rest-extend" && actionIdentifier !== "rest-dismiss") {
      return;
    }

    const deadline = z.number().safeParse(notification.request.content.data?.deadline);

    if (deadline.success) {
      act(deadline.data, actionIdentifier === "rest-extend");
    }

    Notifications.clearLastNotificationResponse();
  };

  const listener = Notifications.addNotificationResponseReceivedListener(handle);
  handle(Notifications.getLastNotificationResponse());

  return () => listener.remove();
}
