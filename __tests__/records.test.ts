import { eventInDateRange, eventsByDate } from '../src/domain/date-range';
import {
  ageLabel,
  daysSinceBirth,
  formatClockDuration,
  formatElapsed,
  kindAvailable,
  lastCareStatus,
  mergeEstimate,
  planEntries,
  summarize,
  timeLabel,
  type CareEvent,
  type Plan,
} from '../src/domain/records';
import { timelineTime } from '../src/features/timeline';

const first: CareEvent = {
  id: 'once',
  babyId: 'baby',
  date: '2026-11-29',
  minute: 480,
  precision: 'hour',
  kind: 'formula',
  source: 'actual',
};
const plan: Plan = {
  id: 'plan',
  babyId: 'baby',
  from: '2026-11-28',
  kind: 'formula',
  minute: 480,
  precision: 'hour',
  amount: 150,
};

test('keeps hour precision and age on a month boundary', () => {
  expect(timeLabel(480, 'hour')).toBe('08:00–09:00');
  expect(timeLabel(503, 'minute')).toBe('08:23');
  expect(ageLabel('2026-01-31', '2026-02-28')).toBe('1 个月');
  expect(ageLabel('2026-01-31', '2026-02-28', 'short')).toBe('1月');
  expect(ageLabel('2026-08-18', '2026-12-01', 'short')).toBe('3月13天');
  expect(ageLabel('2026-11-27', '2026-12-01', 'short')).toBe('4天');
  expect(ageLabel('2026-12-01', '2026-12-01', 'short')).toBe('出生');
  expect(ageLabel('2026-12-01', '2026-12-02', 'short')).toBe('1天');
  expect(ageLabel('2025-12-01', '2026-12-01', 'short')).toBe('1岁');
  expect(ageLabel('2025-09-16', '2026-12-01', 'short')).toBe('1岁2月');
});

test('generates a daily estimate once, skips tombstones, and keeps actual totals separate', () => {
  const date = first.date;
  expect(planEntries([plan], [], date, new Date(2026, 10, 29, 8, 59))).toEqual(
    [],
  );
  const [estimate] = planEntries([plan], [], date, new Date(2026, 10, 29, 9));
  expect(estimate).toMatchObject({
    id: 'plan@2026-11-29',
    planAmount: 150,
    source: 'plan',
  });
  expect(planEntries([plan], [{ ...estimate, deleted: true }], date)).toEqual(
    [],
  );
  expect(planEntries([plan], [first], date)).toEqual([]);
  expect(summarize([estimate, first], date)).toMatchObject({
    milk: 0,
    milkFeeds: 1,
    unknownMilk: 1,
    plannedMilk: 150,
  });
  expect(
    mergeEstimate({ ...first, minute: 510, precision: 'minute' }, [estimate]),
  ).toBe(estimate);
  expect(
    mergeEstimate(first, [estimate, { ...estimate, id: 'other' }]),
  ).toBeUndefined();
  expect(
    mergeEstimate({ ...first, babyId: 'other-baby' }, [estimate]),
  ).toBeUndefined();
});

test('counts a combined diaper once and splits exact sleep at midnight', () => {
  const entries: CareEvent[] = [
    { ...first, id: 'diaper', kind: 'diaper', diaper: 'both' },
    { ...first, id: 'pee', kind: 'pee' },
    {
      ...first,
      id: 'sleep',
      kind: 'sleep',
      date: '2026-11-28',
      minute: 1410,
      endDate: '2026-11-29',
      endMinute: 60,
      precision: 'minute',
      endPrecision: 'minute',
    },
  ];
  expect(summarize(entries, '2026-11-28').sleep).toBe(30);
  expect(summarize(entries, '2026-11-29')).toMatchObject({
    sleep: 60,
    diapers: 1,
    pee: 2,
    poop: 1,
  });
  const range = { start: '2026-11-29', end: '2026-11-30' };
  const byDate = eventsByDate(entries, range);
  expect(summarize(byDate.get(range.start)!, range.start).sleep).toBe(60);
  expect(byDate.has(range.end)).toBe(false);
  expect(eventInDateRange(entries[2], range)).toBe(true);
});

test('preserves a reported rough duration without supplying clock times', () => {
  const event: CareEvent = {
    ...first,
    kind: 'sleep',
    minute: undefined,
    duration: 30,
    estimatedDuration: true,
  };
  expect(summarize([event], first.date)).toMatchObject({
    sleep: 30,
    uncertainSleep: true,
  });
});

test('limits the two breast milk options to dates before eighteen months', () => {
  expect(kindAvailable('breast', '2025-05-31', '2026-11-29')).toBe(true);
  expect(kindAvailable('bottle', '2025-05-31', '2026-11-30')).toBe(false);
  expect(kindAvailable('formula', '2025-05-31', '2026-11-30')).toBe(true);
  expect(kindAvailable('breast', '2025-05-31', '2025-05-30')).toBe(false);
});

test('labels the sleep span on each day of a cross-midnight event', () => {
  const event: CareEvent = {
    ...first,
    kind: 'sleep',
    minute: 1410,
    precision: 'minute',
    endDate: '2026-11-30',
    endMinute: 60,
    endPrecision: 'minute',
  };
  expect(timelineTime(event, first.date)).toBe('23:30–24:00');
  expect(timelineTime(event, '2026-11-30')).toBe('00:00–01:00');
  expect(timelineTime({ ...event, endPrecision: 'hour' }, '2026-11-30')).toBe(
    '约 00:00–01:00',
  );
});

test('computes days since birth, elapsed labels, and last care status', () => {
  expect(daysSinceBirth('2026-11-30', '2026-11-30')).toBe(0);
  expect(daysSinceBirth('2026-11-01', '2026-11-30')).toBe(29);
  expect(formatElapsed(0)).toBe('刚刚');
  expect(formatElapsed(48)).toBe('48 分钟前');
  expect(formatElapsed(135)).toBe('2h 15m');
  expect(formatClockDuration(42)).toBe('00:42');
  expect(formatClockDuration(312)).toBe('05:12');

  const now = new Date(2026, 10, 30, 15, 0);
  const events: CareEvent[] = [
    {
      ...first,
      id: 'diaper-recent',
      kind: 'diaper',
      diaper: 'pee',
      date: '2026-11-30',
      minute: 14 * 60 + 12,
      precision: 'minute',
    },
    {
      ...first,
      id: 'feed-recent',
      kind: 'formula',
      amount: 150,
      date: '2026-11-30',
      minute: 12 * 60 + 45,
      precision: 'minute',
    },
    {
      ...first,
      id: 'sleep-ended',
      kind: 'sleep',
      date: '2026-11-30',
      minute: 11 * 60,
      endDate: '2026-11-30',
      endMinute: 12 * 60 + 30,
      precision: 'minute',
      endPrecision: 'minute',
    },
  ];
  const status = lastCareStatus(events, now);
  expect(status.lastFeedMinutes).toBe(135);
  expect(status.lastDiaperMinutes).toBe(48);
  expect(status.awakeMinutes).toBe(150);
  expect(status.running).toBeUndefined();
});
