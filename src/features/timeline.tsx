import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { eventsByDate, type DateRange } from '../domain/date-range';
import {
  eventsOnDate,
  formatMinute,
  kinds,
  offsetDate,
  parseDate,
  timeLabel,
  type CareEvent,
  type Category,
} from '../domain/records';
import { Button, Card, layout, useTheme, Words } from '../ui/components';
import { GlassTint, glassStyles } from '../ui/daylight-glass';
import { CategoryIcon } from '../ui/icons';
import { dateHeading, hourLabel } from './overview';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function WeekStrip({
  today,
  selectedDate,
  isSingleDay,
  range,
  events,
  onSelectDay,
}: {
  today: string;
  selectedDate: string;
  isSingleDay: boolean;
  range?: DateRange;
  events: CareEvent[];
  onSelectDay: (day: string) => void;
}) {
  const theme = useTheme();
  const anchor =
    range?.end ??
    (isSingleDay && selectedDate < offsetDate(today, -6)
      ? selectedDate
      : today);
  const days = Array.from({ length: 7 }, (_, idx) =>
    offsetDate(anchor, idx - 6),
  );

  return (
    <View
      style={[
        styles.weekStrip,
        { backgroundColor: theme.card, borderColor: theme.line },
        theme.glass && glassStyles.raised,
      ]}
    >
      {theme.glass && <GlassTint tone="mint" radius={17} />}
      {days.map(day => {
        const parsed = parseDate(day);
        const weekday =
          day === today ? '今' : WEEKDAYS[parsed?.getDay() ?? 0] ?? '';
        const dayNum = Number(day.split('-')[2]);
        const active =
          (isSingleDay && day === selectedDate) || day === range?.end;
        const inRange = !!range && day >= range.start && day <= range.end;
        const dayEvents = events.filter(e => eventsOnDate(e, day));
        const hasFeed = dayEvents.some(
          e => kinds[e.kind].category === 'feeding',
        );
        const hasSleep = dayEvents.some(
          e => kinds[e.kind].category === 'sleep',
        );
        const hasCare = dayEvents.some(e => kinds[e.kind].category === 'care');

        return (
          <Pressable
            key={day}
            accessibilityRole="button"
            accessibilityLabel={`${dateHeading(day)}${
              active ? '，已选中' : ''
            }`}
            accessibilityState={{ selected: active || inRange }}
            onPress={() => onSelectDay(day)}
            style={({ pressed }) => [
              styles.dayCell,
              {
                backgroundColor: active
                  ? theme.green
                  : inRange
                  ? theme.greenSoft
                  : 'transparent',
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Words
              size={10.5}
              color={active ? theme.onGreen : theme.muted}
              strong={active}
            >
              {weekday}
            </Words>
            <Words size={14} strong color={active ? theme.onGreen : theme.ink}>
              {dayNum}
            </Words>
            <View style={styles.dotsRow}>
              {hasFeed && (
                <View
                  style={[
                    styles.dotMini,
                    active
                      ? styles.dotFeedActive
                      : { backgroundColor: theme.barMilkToday },
                  ]}
                />
              )}
              {hasSleep && (
                <View
                  style={[
                    styles.dotMini,
                    active
                      ? styles.dotSleepActive
                      : { backgroundColor: theme.barSleepToday },
                  ]}
                />
              )}
              {hasCare && (
                <View
                  style={[
                    styles.dotMini,
                    active
                      ? styles.dotCareActive
                      : { backgroundColor: theme.mintInk },
                  ]}
                />
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function timelineTime(event: CareEvent, date: string): string {
  if (
    event.kind !== 'sleep' ||
    event.minute === undefined ||
    event.endMinute === undefined ||
    !event.endDate
  ) {
    return event.precision === 'day'
      ? '全天'
      : timeLabel(event.minute, event.precision);
  }
  const start = event.date < date ? 0 : event.minute;
  const end = event.endDate > date ? 1440 : event.endMinute;
  const approx =
    (event.date === date && event.precision === 'hour') ||
    (event.endDate === date && event.endPrecision === 'hour');
  return `${approx ? '约 ' : ''}${formatMinute(start)}–${formatMinute(end)}`;
}

function nodeTone(category: Category, theme: ReturnType<typeof useTheme>) {
  switch (category) {
    case 'feeding':
      return theme.cream;
    case 'sleep':
      return theme.lilac;
    case 'care':
      return theme.mint;
    case 'health':
      return theme.dangerTint;
    case 'vaccine':
      return theme.tinted;
  }
}

function TimelineRow({
  event,
  isLast,
  children,
}: {
  event: CareEvent;
  isLast: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  const category = kinds[event.kind].category;
  return (
    <View style={styles.row}>
      <View style={styles.railCol}>
        <View
          style={[
            styles.nodeCircle,
            { backgroundColor: nodeTone(category, theme) },
          ]}
        >
          <CategoryIcon category={category} size={13} />
        </View>
        {!isLast && (
          <View
            style={[
              styles.stem,
              {
                backgroundColor: theme.isPanda
                  ? theme.summaryBorder
                  : theme.line,
              },
            ]}
          />
        )}
      </View>
      <View style={styles.entry}>{children}</View>
    </View>
  );
}

function TimeGroup({
  label,
  rangeLabel = label,
  entries,
  date,
  continues = false,
  renderRecord,
  supplements,
}: {
  label: string;
  rangeLabel?: string;
  entries: CareEvent[];
  date: string;
  continues?: boolean;
  renderRecord: (event: CareEvent, timeText?: string) => ReactNode;
  supplements: ReadonlyMap<string, CareEvent[]>;
}) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(true);
  const multiple = entries.length > 1;
  const count = entries.reduce((total, event) =>
    total + 1 + (supplements.get(event.id)?.length ?? 0), 0);
  const marker = (
    <Words strong size={13}>
      {label}
    </Words>
  );
  return (
    <View style={styles.row}>
      <View style={styles.timeCol}>
        {multiple ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${rangeLabel}，${count} 条记录`}
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(value => !value)}
            style={styles.hourButton}
          >
            {marker}
            <Words size={11.5} color={theme.green}>
              {expanded ? '收起' : '展开'}
            </Words>
          </Pressable>
        ) : (
          marker
        )}
      </View>
      <View style={layout.grow}>
        {expanded || !multiple ? (
          entries.map((event, index) => (
            <TimelineRow
              key={event.id}
              event={event}
              isLast={!continues && index === entries.length - 1}
            >
              {supplements.has(event.id) ? (
                <Card tone="cream" style={styles.feedGroup}>
                  <Words size={12} strong color={theme.amber}>同一顿喂养</Words>
                  {[event, ...supplements.get(event.id)!].map(item => (
                    <View key={item.id}>
                      {renderRecord(item, timelineTime(item, date))}
                    </View>
                  ))}
                </Card>
              ) : renderRecord(
                event,
                event.minute === undefined ? undefined : timelineTime(event, date),
              )}
            </TimelineRow>
          ))
        ) : (
          <View style={[styles.folded, { backgroundColor: theme.surfaceSoft }]}>
            <Words muted size={13}>
              {count} 条记录
            </Words>
          </View>
        )}
      </View>
    </View>
  );
}

export function Timeline({
  range,
  events,
  today,
  nowHour,
  onGap,
  onEmptyRecord,
  renderRecord,
}: {
  range: DateRange;
  events: CareEvent[];
  today: string;
  nowHour: number;
  onGap: (date: string, start: number, end: number) => void;
  onEmptyRecord: () => void;
  renderRecord: (event: CareEvent, timeText?: string) => ReactNode;
}) {
  const [visibleDayCount, setVisibleDayCount] = useState(30);
  const singleDay = range.start === range.end;
  const entriesByDay = eventsByDate(events, range);
  const dates = [...entriesByDay.keys()].sort();

  if (!dates.length) {
    return (
      <Card>
        <Words muted>所选时段暂无记录</Words>
        <Button label="补记这个时段" onPress={onEmptyRecord} />
      </Card>
    );
  }

  return (
    <View style={layout.stack}>
      {dates.slice(0, visibleDayCount).map(date => {
        const entries = entriesByDay
          .get(date)!
          .sort(
            (first, second) =>
              (first.date < date ? 0 : first.minute ?? 1440) -
              (second.date < date ? 0 : second.minute ?? 1440),
          );
        const hours = new Map<number, CareEvent[]>();
        const feeds = new Map(entries.map(event => [event.id, event]));
        const supplements = new Map<string, CareEvent[]>();
        const attached = new Set<string>();
        for (const entry of entries) {
          const feedId = entry.supplement?.feedId;
          const feed = feedId ? feeds.get(feedId) : undefined;
          if (!feed || feed.supplement || feed.babyId !== entry.babyId ||
            feed.date !== entry.date || feed.id === entry.id) continue;
          const linked = supplements.get(feed.id) ?? [];
          linked.push(entry);
          supplements.set(feed.id, linked);
          attached.add(entry.id);
        }
        for (const entry of entries) {
          const hour =
            entry.date < date
              ? 0
              : entry.minute === undefined
              ? -1
              : Math.floor(entry.minute / 60);
          if (hour >= 0) {
            const matching = hours.get(hour);
            if (matching) {
              matching.push(entry);
            } else {
              hours.set(hour, [entry]);
            }
          }
        }
        const blocks: ReactNode[] = [];
        const canAdd = singleDay;
        let gapStart = 0;
        const addGap = (end: number) => {
          if (canAdd && end > gapStart) {
            const start = gapStart;
            blocks.push(
              <Gap
                key={`gap-${start}`}
                start={start}
                end={end}
                onPress={() => onGap(date, start, end)}
              />,
            );
          }
        };
        const groups = [...hours];
        groups.forEach(([hour, matching], index) => {
          addGap(hour);
          gapStart = Math.max(gapStart, hour + 1);
          for (const event of matching) {
            if (
              event.kind === 'sleep' &&
              event.endDate &&
              event.endMinute !== undefined
            ) {
              const end =
                event.endDate > date ? 24 : Math.ceil(event.endMinute / 60);
              gapStart = Math.max(gapStart, end);
            }
          }
          const shown = matching.filter(event => !attached.has(event.id));
          if (!shown.length) return;
          const nextHour = groups[index + 1]?.[0];
          blocks.push(
            <TimeGroup
              key={hour}
              label={formatMinute(hour * 60)}
              rangeLabel={hourLabel(hour)}
              date={date}
              entries={shown}
              supplements={supplements}
              continues={
                nextHour !== undefined && (!canAdd || nextHour <= gapStart)
              }
              renderRecord={renderRecord}
            />,
          );
        });
        addGap(date === today ? nowHour + 1 : 24);
        return (
          <View key={date}>
            {!singleDay && (
              <View style={styles.date}>
                <Words heading strong size={16}>
                  {dateHeading(date)}
                </Words>
              </View>
            )}
            {blocks}
            {['全天', '时间未记录'].map(label => {
              const matching = entries.filter(
                item =>
                  item.date === date &&
                  item.minute === undefined &&
                  !attached.has(item.id) &&
                  timelineTime(item, date) === label,
              );
              return matching.length ? (
                <TimeGroup
                  key={label}
                  label={label}
                  date={date}
                  entries={matching}
                  supplements={supplements}
                  renderRecord={renderRecord}
                />
              ) : null;
            })}
          </View>
        );
      })}
      {dates.length > visibleDayCount && (
        <Button
          label="显示更多日期"
          pill
          onPress={() => setVisibleDayCount(count => count + 30)}
        />
      )}
    </View>
  );
}

function Gap({
  start,
  end,
  onPress,
}: {
  start: number;
  end: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const label = `${formatMinute(start * 60)}–${formatMinute(end * 60)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}，空白时段，补记`}
      onPress={onPress}
      hitSlop={{ top: 5, bottom: 5 }}
      style={({ pressed }) => [
        styles.gap,
        {
          backgroundColor: theme.surfaceSoft,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <Words muted size={11} strong>
        {label} 空白
      </Words>
      <View style={[styles.gapLine, { borderColor: theme.line }]} />
      <Words strong size={11.5} color={theme.green}>
        ＋ 补记
      </Words>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  weekStrip: {
    flexDirection: 'row',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 5,
    gap: 3,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 13,
    gap: 2,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    height: 5,
    marginTop: 1,
  },
  dotMini: { width: 4, height: 4, borderRadius: 2 },
  dotFeedActive: { backgroundColor: '#FFE4A8' },
  dotSleepActive: { backgroundColor: '#E0D4FA' },
  dotCareActive: { backgroundColor: '#A6E8C1' },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  timeCol: {
    width: 62,
    alignItems: 'flex-end',
    paddingTop: 12,
    minHeight: 46,
  },
  railCol: { width: 28, alignItems: 'center' },
  nodeCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  stem: { width: 2, flex: 1, marginVertical: 3, borderRadius: 1 },
  entry: { flex: 1, paddingBottom: 9 },
  gap: {
    minHeight: 34,
    paddingHorizontal: 10,
    marginVertical: 4,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  gapLine: { flex: 1, borderTopWidth: 1, borderStyle: 'dashed' },
  date: { paddingVertical: 10 },
  feedGroup: { gap: 6, padding: 8 },
  hourButton: { minHeight: 44, alignItems: 'flex-end', gap: 3 },
  folded: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 11,
    marginBottom: 9,
  },
});
