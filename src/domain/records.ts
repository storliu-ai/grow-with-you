export type Precision = 'hour' | 'minute' | 'day';
export type Category = 'feeding' | 'sleep' | 'care' | 'health' | 'vaccine';
export type Kind =
  | 'breast'
  | 'bottle'
  | 'formula'
  | 'solid'
  | 'water'
  | 'sleep'
  | 'wake'
  | 'diaper'
  | 'pee'
  | 'poop'
  | 'bath'
  | 'other'
  | 'temperature'
  | 'medicine'
  | 'observation'
  | 'vaccine';
export type Diaper = 'pee' | 'poop' | 'both' | 'unknown';

export const milkPresets = [90, 120, 150, 180] as const;

export const kinds: Record<Kind, { label: string; category: Category }> = {
  breast: { label: '母乳', category: 'feeding' },
  bottle: { label: '瓶装母乳', category: 'feeding' },
  formula: { label: '配方奶（奶粉）', category: 'feeding' },
  solid: { label: '辅食', category: 'feeding' },
  water: { label: '饮水', category: 'feeding' },
  sleep: { label: '睡眠', category: 'sleep' },
  wake: { label: '醒了', category: 'sleep' },
  diaper: { label: '换尿布', category: 'care' },
  pee: { label: '嘘嘘', category: 'care' },
  poop: { label: '便便', category: 'care' },
  bath: { label: '洗澡', category: 'care' },
  other: { label: '其他护理', category: 'care' },
  temperature: { label: '量体温', category: 'health' },
  medicine: { label: '记用药', category: 'health' },
  observation: { label: '健康观察', category: 'health' },
  vaccine: { label: '疫苗接种', category: 'vaccine' },
};

export const categories: Record<Category, string> = {
  feeding: '喂养',
  sleep: '睡眠',
  care: '日常护理',
  health: '健康',
  vaccine: '疫苗接种',
};
export const diapers: Record<Diaper, string> = {
  pee: '嘘嘘',
  poop: '便便',
  both: '嘘嘘 + 便便',
  unknown: '只记换尿布',
};

export type AvatarKind = 'panda' | 'kitten' | 'puppy' | 'horse';

export interface Baby {
  id: string;
  name: string;
  nickname: string;
  birth: string;
  sex: 'unknown' | 'female' | 'male';
  avatar?: AvatarKind | 'redPanda' | 'bear' | 'rabbit' | 'fox';
  avatarPhoto?: string;
  checklistAdded?: boolean;
}

export interface BabyGroup {
  id: string;
  name?: string;
  babyIds: string[];
}

export function groupMembers(group: BabyGroup, babies: Baby[]): Baby[] {
  return babies.filter(baby => group.babyIds.includes(baby.id));
}

export const groupName = (group: BabyGroup, members: Baby[]): string =>
  group.name || members.map(babyName).join(' + ');

export function canRecordTogether(kind: Kind, members: Baby[], date: string) {
  return members.every(
    member => date >= member.birth && kindAvailable(kind, member.birth, date),
  );
}

export interface Reminder {
  id: string;
  batchId?: string;
  completionMode?: 'individual' | 'shared';
  userAdded?: boolean;
  babyId: string;
  title: string;
  date?: string;
  minute?: number;
  templateKey?: string;
  note?: string;
  completed?: boolean;
  notification?: { daysBefore: number; minute: number };
  supplement?: SupplementSchedule;
}

export type SupplementMode = 'notification' | 'alarm';

export interface SupplementSchedule {
  at: number;
  token: string;
  deviceId: string;
  mode: SupplementMode;
  feedId?: string;
  expectedAmount?: number;
}

export interface CareEvent {
  id: string;
  babyId: string;
  batchId?: string;
  kind: Kind;
  date: string;
  precision: Precision;
  minute?: number;
  endDate?: string;
  endMinute?: number;
  endPrecision?: 'hour' | 'minute';
  duration?: number;
  estimatedDuration?: boolean;
  running?: boolean;
  amount?: number;
  supplement?: { feedId?: string };
  planAmount?: number;
  planId?: string;
  planDate?: string;
  source: 'actual' | 'plan';
  deleted?: boolean;
  diaper?: Diaper;
  title?: string;
  detail?: string;
  unit?: string;
  note?: string;
}

export interface Measurement {
  id: string;
  babyId: string;
  date: string;
  weight?: number;
  height?: number;
  head?: number;
}

export interface Plan {
  id: string;
  babyId: string;
  kind: Kind;
  from: string;
  until?: string;
  precision: 'hour' | 'minute';
  minute: number;
  amount?: number;
  title?: string;
  diaper?: Diaper;
}

export type Appearance = 'system' | 'light' | 'dark' | 'pandaBamboo';

export interface FamilyGroup {
  name: string;
  caregiverName?: string;
  babyIds: string[];
}

export interface Settings {
  id: 'preferences';
  precision: 'hour' | 'minute';
  perKind: Partial<Record<Kind, 'hour' | 'minute'>>;
  active?: string;
  activeGroup?: string;
  babyGroups?: BabyGroup[];
  familyGroup?: FamilyGroup;
  familyHost?: FamilyHost;
  familyDepartures?: FamilyDeparture[];
  familyGuest?: FamilyGuest;
  appearance?: Appearance;
  lastFeedKind?: Kind;
  supplementMode?: SupplementMode;
}

export interface Data {
  babies: Baby[];
  events: CareEvent[];
  plans: Plan[];
  measurements: Measurement[];
  reminders: Reminder[];
  settings: Settings[];
}

export const emptyData: Data = {
  babies: [],
  events: [],
  plans: [],
  measurements: [],
  reminders: [],
  settings: [],
};
export const defaultSettings: Settings = {
  id: 'preferences',
  precision: 'hour',
  perKind: {},
};

let nextId = 0;
export function newId(): string {
  return `${Date.now().toString(36)}-${(++nextId).toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 12)}`;
}

const pad = (n: number) => String(n).padStart(2, '0');
export function dateKey(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

export function parseDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return dateKey(date) === value ? date : undefined;
}

export function atMinute(date: string, minute: number): number {
  const value = parseDate(date)!;
  value.setMinutes(minute);
  return value.getTime() / 60000;
}

export function offsetDate(value: string, days: number): string {
  const date = parseDate(value)!;
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export function minuteOf(date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function normalizeMinute(minute: number, precision: Precision): number {
  return precision === 'hour' ? Math.floor(minute / 60) * 60 : minute;
}

export function dateTimeValid(
  date: string,
  minute: number | undefined,
  now = new Date(),
): boolean {
  return (
    !!parseDate(date) &&
    date <= dateKey(now) &&
    (minute === undefined ||
      (minute >= 0 &&
        minute < 1440 &&
        (date < dateKey(now) || minute <= minuteOf(now))))
  );
}

export function formatMinute(minute: number): string {
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

export function timeLabel(
  minute: number | undefined,
  precision: Precision,
): string {
  if (minute === undefined || precision === 'day') {
    return '时间未记录';
  }
  return precision === 'hour'
    ? `${formatMinute(minute)}–${formatMinute(minute + 60)}`
    : formatMinute(minute);
}

export function readMinute(text: string): number | undefined {
  const match = /^(\d{1,2})(?::(\d{2}))?$/.exec(text.trim());
  if (!match || +match[1] >= 24 || +(match[2] ?? 0) >= 60) {
    return;
  }
  return +match[1] * 60 + +(match[2] ?? 0);
}

export function selectedPrecision(settings: Settings, kind: Kind): Precision {
  return kind === 'vaccine'
    ? 'day'
    : settings.perKind[kind] ?? settings.precision;
}

export function babyName(baby: Baby): string {
  return baby.nickname || baby.name;
}

function monthAnniversary(birth: Date, months: number): Date {
  const year = birth.getFullYear();
  const month = birth.getMonth() + months;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(birth.getDate(), lastDay));
}

export function ageInMonths(birth: string, date: string): number | undefined {
  const since = parseDate(birth);
  const to = parseDate(date);
  if (!since || !to || date < birth) {
    return undefined;
  }
  let month =
    (to.getFullYear() - since.getFullYear()) * 12 +
    to.getMonth() -
    since.getMonth();
  if (dateKey(monthAnniversary(since, month)) > date) {
    month--;
  }
  const start = dateKey(monthAnniversary(since, month));
  const end = dateKey(monthAnniversary(since, month + 1));
  return month + daysSinceBirth(start, date) / daysSinceBirth(start, end);
}

export function kindAvailable(
  kind: Kind,
  birth: string,
  date: string,
): boolean {
  if (kind !== 'breast' && kind !== 'bottle') {
    return true;
  }
  const birthday = parseDate(birth);
  return (
    !!birthday &&
    date >= birth &&
    date < dateKey(monthAnniversary(birthday, 18))
  );
}

export function ageLabel(
  birth: string,
  today = dateKey(),
  format: 'full' | 'short' = 'full',
): string {
  const since = parseDate(birth);
  const to = parseDate(today);
  if (!since || !to || birth >= today) {
    return format === 'short' ? '出生' : '今天出生';
  }
  const year = to.getFullYear() - since.getFullYear();
  let months = year * 12 + to.getMonth() - since.getMonth();
  if (monthAnniversary(since, months) > to) {
    months--;
  }
  const anchor = monthAnniversary(since, months);
  const days =
    (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
      Date.UTC(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())) /
    86400000;
  if (months === 0) {
    return format === 'short' ? `${days}天` : `出生 ${days} 天`;
  }
  if (format === 'short') {
    const remainingMonths = months % 12;
    return months < 12
      ? `${months}月${days ? `${days}天` : ''}`
      : `${Math.floor(months / 12)}岁${
          remainingMonths ? `${remainingMonths}月` : ''
        }`;
  }
  if (months < 12) {
    return `${months} 个月${days ? ` ${days} 天` : ''}`;
  }
  return `${Math.floor(months / 12)} 岁${
    months % 12 ? ` ${months % 12} 个月` : ''
  }`;
}

export function eventTitle(event: CareEvent): string {
  if (event.kind === 'diaper') {
    return diapers[event.diaper ?? 'unknown'];
  }
  return event.title || (event.running ? '睡眠中' : kinds[event.kind].label);
}

export function eventsOnDate(event: CareEvent, date: string): boolean {
  return (
    !event.deleted &&
    (event.date === date ||
      (event.kind === 'sleep' &&
        event.date < date &&
        !!event.endDate &&
        (event.endDate > date ||
          (event.endDate === date &&
            (!!event.endMinute || event.endPrecision === 'hour')))))
  );
}

export function newest<T extends { date: string; minute?: number }>(
  entries: T[],
): T[] {
  return [...entries].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || (b.minute ?? -1) - (a.minute ?? -1),
  );
}

export function summarize(events: CareEvent[], date: string) {
  const result = {
    milk: 0,
    milkFeeds: 0,
    measuredMilk: 0,
    unknownMilk: 0,
    sleep: 0,
    uncertainSleep: false,
    diapers: 0,
    pee: 0,
    poop: 0,
    plannedMilk: 0,
  };
  for (const event of events) {
    if (!eventsOnDate(event, date)) {
      continue;
    }
    if (event.kind === 'formula' || event.kind === 'bottle') {
      if (event.source === 'plan') {
        result.plannedMilk += event.planAmount ?? 0;
      } else {
        result.milkFeeds++;
        result.milk += event.amount ?? 0;
        result.measuredMilk += Number(event.amount !== undefined);
        result.unknownMilk += Number(event.amount === undefined);
      }
    }
    if (event.source !== 'actual') {
      continue;
    }
    if (event.kind === 'breast') {
      result.milkFeeds++;
    } else if (event.kind === 'diaper') {
      result.diapers++;
      result.pee += Number(event.diaper === 'pee' || event.diaper === 'both');
      result.poop += Number(event.diaper === 'poop' || event.diaper === 'both');
    } else if (event.kind === 'pee' || event.kind === 'poop') {
      result[event.kind]++;
    } else if (event.kind === 'sleep' && !event.running) {
      if (
        event.minute !== undefined &&
        event.endDate &&
        event.endMinute !== undefined &&
        event.precision === 'minute' &&
        event.endPrecision === 'minute'
      ) {
        result.sleep += Math.max(
          0,
          Math.min(
            atMinute(offsetDate(date, 1), 0),
            atMinute(event.endDate, event.endMinute),
          ) - Math.max(atMinute(date, 0), atMinute(event.date, event.minute)),
        );
      } else if (
        event.date === date &&
        event.duration !== undefined &&
        (!event.endDate || event.endDate === date)
      ) {
        result.sleep += event.duration;
        result.uncertainSleep ||=
          !!event.estimatedDuration || event.precision !== 'minute';
      } else {
        result.uncertainSleep = true;
      }
    }
  }
  return result;
}

export function planEligible(kind: Kind): boolean {
  const category = kinds[kind].category;
  return (
    (category === 'feeding' || category === 'sleep' || category === 'care') &&
    kind !== 'wake'
  );
}

function matchesPlan(event: CareEvent, planned: CareEvent): boolean {
  return (
    event.babyId === planned.babyId &&
    event.date === planned.date &&
    event.kind === planned.kind &&
    event.minute !== undefined &&
    planned.minute !== undefined &&
    (event.kind !== 'other' || event.title === planned.title) &&
    Math.floor(event.minute / 60) === Math.floor(planned.minute / 60)
  );
}

export function planEntries(
  plans: Plan[],
  events: CareEvent[],
  date: string,
  now?: Date,
): CareEvent[] {
  return plans.flatMap(plan => {
    if (
      plan.from > date ||
      (plan.until && plan.until < date) ||
      (now &&
        plan.minute + (plan.precision === 'hour' ? 60 : 1) > minuteOf(now))
    ) {
      return [];
    }
    const id = `${plan.id}@${date}`;
    const entry: CareEvent = {
      id,
      babyId: plan.babyId,
      kind: plan.kind,
      date,
      precision: plan.precision,
      minute: plan.minute,
      source: 'plan',
      planAmount: plan.amount,
      planId: plan.id,
      planDate: date,
      title: plan.title,
      diaper: plan.diaper,
    };
    return events.some(
      existing =>
        existing.id === id ||
        (!existing.deleted &&
          existing.source === 'actual' &&
          matchesPlan(existing, entry)),
    )
      ? []
      : [entry];
  });
}

export function mergeEstimate(
  actual: CareEvent,
  events: CareEvent[],
): CareEvent | undefined {
  const matches = events.filter(
    event =>
      !event.deleted && event.source === 'plan' && matchesPlan(actual, event),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function daysSinceBirth(birth: string, today = dateKey()): number {
  const since = parseDate(birth);
  const to = parseDate(today);
  if (!since || !to || birth >= today) {
    return 0;
  }
  return Math.max(
    0,
    Math.round(
      (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
        Date.UTC(since.getFullYear(), since.getMonth(), since.getDate())) /
        86400000,
    ),
  );
}

function eventTimestampMinutes(
  date: string,
  minute: number | undefined,
): number | undefined {
  if (minute === undefined || !parseDate(date)) {
    return undefined;
  }
  return atMinute(date, minute);
}

export function elapsedMinutesSince(
  date: string,
  minute: number | undefined,
  now = new Date(),
): number | undefined {
  const then = eventTimestampMinutes(date, minute);
  if (then === undefined) {
    return undefined;
  }
  const current = atMinute(dateKey(now), minuteOf(now));
  const diff = Math.floor(current - then);
  return diff >= 0 ? diff : undefined;
}

export function formatElapsed(minutes: number): string {
  const rounded = Math.max(0, Math.floor(minutes));
  if (rounded < 1) {
    return '刚刚';
  }
  if (rounded < 60) {
    return `${rounded} 分钟前`;
  }
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours < 24) {
    return mins ? `${hours}h ${mins}m` : `${hours} 小时`;
  }
  const days = Math.floor(hours / 24);
  return `${days} 天前`;
}

export function formatClockDuration(minutes: number): string {
  const rounded = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return `${pad(hours)}:${pad(mins)}`;
}

export function lastCareStatus(events: CareEvent[], now = new Date()) {
  const actuals = events.filter(
    item => !item.deleted && item.source === 'actual',
  );
  const lastFeed = actuals.find(
    item =>
      item.kind === 'formula' ||
      item.kind === 'bottle' ||
      item.kind === 'breast',
  );
  const lastDiaper = actuals.find(item => item.kind === 'diaper');
  const running = actuals.find(item => item.kind === 'sleep' && item.running);
  const lastEndedSleep = actuals.find(
    item =>
      (item.kind === 'sleep' &&
        !item.running &&
        item.endMinute !== undefined) ||
      item.kind === 'wake',
  );
  const wakeDate =
    lastEndedSleep?.kind === 'sleep'
      ? lastEndedSleep.endDate ?? lastEndedSleep.date
      : lastEndedSleep?.date;
  const wakeMinute =
    lastEndedSleep?.kind === 'sleep'
      ? lastEndedSleep.endMinute
      : lastEndedSleep?.minute;

  return {
    lastFeed,
    lastFeedMinutes: lastFeed
      ? elapsedMinutesSince(lastFeed.date, lastFeed.minute, now)
      : undefined,
    lastDiaper,
    lastDiaperMinutes: lastDiaper
      ? elapsedMinutesSince(lastDiaper.date, lastDiaper.minute, now)
      : undefined,
    lastEndedSleep,
    wakeMinute,
    awakeMinutes:
      !running && wakeDate
        ? elapsedMinutesSince(wakeDate, wakeMinute, now)
        : undefined,
    running,
    runningMinutes: running
      ? elapsedMinutesSince(running.date, running.minute, now) ?? 0
      : undefined,
  };
}
import type { FamilyDeparture, FamilyGuest, FamilyHost } from './family-sync';
