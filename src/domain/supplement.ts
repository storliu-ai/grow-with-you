import {
  dateKey,
  formatMinute,
  minuteOf,
  offsetDate,
  type Reminder,
  type SupplementMode,
  type SupplementSchedule,
} from './records';

export type SupplementReminder = Reminder & { supplement: SupplementSchedule };

export type SupplementDevice = {
  deviceId: string;
  enabled?: boolean;
  notifications: boolean;
  exactAlarms: boolean;
  fullScreenAlarms?: boolean;
  snoozes?: { id: string; token: string; at: number }[];
};

export const supplementTitle = '补奶提醒';

export function pendingSupplement(item: Reminder): item is SupplementReminder {
  return !!item.supplement && !item.completed;
}

export function supplementRingsOnDevice(
  device: SupplementDevice | undefined,
  reminder?: SupplementReminder,
) {
  return (
    !!device &&
    (device.enabled ??
      (!reminder || reminder.supplement.deviceId === device.deviceId))
  );
}

export function supplementTime(at: number, now = Date.now()) {
  const date = new Date(at);
  const time = formatMinute(minuteOf(date));
  const key = dateKey(date);
  const today = dateKey(new Date(now));
  if (key === today) return time;
  if (key === offsetDate(today, 1)) return `明天 ${time}`;
  if (key === offsetDate(today, -1)) return `昨天 ${time}`;
  return `${key.slice(5)} ${time}`;
}

export function supplementModeLabel(mode: SupplementMode) {
  return mode === 'alarm' ? '闹钟' : '通知提醒';
}

export function readSupplementLink(url: string | null) {
  const match = url?.match(
    /^growwithyou:\/\/supplement\/([^/]+)\/([A-Za-z0-9_-]+)\/(open|alarm|details|complete)$/,
  );
  if (!match) return;
  try {
    return {
      id: decodeURIComponent(match[1]),
      token: match[2],
      action: match[3],
    };
  } catch {
    return undefined;
  }
}
