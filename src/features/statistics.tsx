import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import {
  dateRangeLabel,
  eventsByDate,
  type DateRange,
} from '../domain/date-range';
import {
  daysSinceBirth,
  kinds,
  offsetDate,
  summarize,
  type CareEvent,
} from '../domain/records';
import { Button, Card, layout, useTheme, Words } from '../ui/components';
import { dateHeading, durationLabel, Totals } from './overview';

export type StatisticsSelection = {
  days: 7 | 30;
  picked?: string;
  range?: DateRange;
  metric: 'milk' | 'sleep';
};

export function Statistics({
  events,
  today,
  selection,
  setSelection,
  onOpenCalendar,
}: {
  events: CareEvent[];
  today: string;
  selection: StatisticsSelection;
  setSelection: Dispatch<SetStateAction<StatisticsSelection>>;
  onOpenCalendar: () => void;
}) {
  const theme = useTheme();
  const { days, picked, range, metric } = selection;
  const setPicked = (date: string) =>
    setSelection(value => ({ ...value, picked: date }));
  const selected = picked ?? today;
  const stats = summarize(events, selected);
  const rangeStart = range?.start ?? offsetDate(today, 1 - days);
  const rangeEnd = range?.end ?? today;
  const dayCount = range ? daysSinceBirth(rangeStart, rangeEnd) + 1 : days;
  const rangeKey = `${rangeStart}:${rangeEnd}`;
  const [details, setDetails] = useState<{ rangeKey: string; count: number }>();
  const visibleDetailCount =
    details?.rangeKey === rangeKey ? details.count : 30;
  const dayStats = useMemo(() => {
    const byDay = eventsByDate(events, { start: rangeStart, end: rangeEnd });
    return Array.from({ length: dayCount }, (_, index) => {
      const date = offsetDate(rangeEnd, -index);
      const entries = byDay.get(date) ?? [];
      return {
        date,
        hasRecord: entries.some(event => event.source === 'actual'),
        summary: summarize(entries, date),
      };
    });
  }, [dayCount, events, rangeEnd, rangeStart]);
  const activeDays = dayStats.filter(d => d.hasRecord);
  const denom = Math.max(1, activeDays.length);
  const totalMilk = activeDays.reduce((s, d) => s + d.summary.milk, 0);
  const totalFeeds = activeDays.reduce((s, d) => s + d.summary.milkFeeds, 0);
  const totalSleep = activeDays.reduce((s, d) => s + d.summary.sleep, 0);
  const totalDiapers = activeDays.reduce((s, d) => s + d.summary.diapers, 0);
  const avgMilk = Math.round(totalMilk / denom);
  const avgFeeds = (totalFeeds / denom).toFixed(1);
  const avgSleepH = (totalSleep / denom / 60).toFixed(1);
  const avgDiapers = (totalDiapers / denom).toFixed(1);

  // Feeding breakdown in selected range
  const feedActuals = events.filter(
    e =>
      e.source === 'actual' &&
      !e.deleted &&
      e.date >= rangeStart &&
      e.date <= rangeEnd &&
      (e.kind === 'formula' || e.kind === 'bottle' || e.kind === 'breast'),
  );
  const formulaCount = feedActuals.filter(e => e.kind === 'formula').length;
  const bottleCount = feedActuals.filter(e => e.kind === 'bottle').length;
  const feedTotal = Math.max(1, feedActuals.length);
  const formulaPct = Math.round((formulaCount / feedTotal) * 100);
  const bottlePct = Math.round((bottleCount / feedTotal) * 100);
  const breastPct = Math.max(0, 100 - formulaPct - bottlePct);

  const milk = metric === 'milk';
  const glassBars = milk
    ? [theme.amberAccent, theme.amber]
    : theme.isPanda
    ? ['#528467', theme.green]
    : ['#826BA7', theme.plum];
  const [barColor, todayBarColor] = theme.glass
    ? glassBars
    : milk
    ? [theme.barMilk, theme.barMilkToday]
    : [theme.barSleep, theme.barSleepToday];
  const chartData = [...dayStats].reverse().map(({ date, summary }) => ({
    date,
    amount: summary[metric],
    label: milk
      ? summary.measuredMilk > 0
        ? `${summary.milk}`
        : '—'
      : summary.sleep > 0
      ? (summary.sleep / 60).toFixed(1)
      : '—',
  }));
  const max = chartData.reduce(
    (highest, item) => Math.max(highest, item.amount),
    milk ? 200 : 120,
  );
  const scrollableChart = dayCount > 7;
  const renderBar = (item: (typeof chartData)[number]) => {
    const isToday = item.date === today;
    const color = isToday ? todayBarColor : barColor;
    const height = item.amount
      ? Math.max(8, Math.round((item.amount / max) * 76))
      : 4;
    const [, month, day] = item.date.split('-');
    return (
      <Pressable
        key={item.date}
        accessibilityRole="button"
        accessibilityLabel={`${dateHeading(item.date)}，${
          milk ? '奶量' : '睡眠'
        } ${
          item.label === '—'
            ? '未记'
            : milk
            ? `${item.label} mL`
            : durationLabel(item.amount)
        }`}
        onPress={() => setPicked(item.date)}
        style={[styles.barCol, scrollableChart && styles.scrollBarCol]}
      >
        <View style={styles.barTrack}>
          <View
            style={[
              styles.bar,
              !item.amount && styles.barDim,
              { height, backgroundColor: color },
            ]}
          />
        </View>
        <Words
          size={11}
          strong={isToday}
          color={isToday ? theme.green : theme.muted}
        >
          {isToday
            ? '今'
            : range
            ? `${Number(month)}/${Number(day)}`
            : Number(day)}
        </Words>
        <Words size={10} numberOfLines={1} color={theme.muted}>
          {item.label}
        </Words>
      </Pressable>
    );
  };

  return (
    <View style={layout.stack}>
      {!picked ? (
        <>
          <View style={layout.wrap}>
            {([7, 30] as const).map(period => (
              <Button
                key={period}
                label={period === 7 ? '近 7 天' : '近一月'}
                pill
                tone={!range && days === period ? 'primary' : 'quiet'}
                selected={!range && days === period}
                onPress={() =>
                  setSelection(value => ({
                    ...value,
                    days: period,
                    picked: undefined,
                    range: undefined,
                  }))
                }
              />
            ))}
            <Button
              label={range ? dateRangeLabel(range) : '自定义日期'}
              pill
              selected={!!range}
              accessibilityLabel="自定义日期"
              onPress={onOpenCalendar}
            />
          </View>

          <Card tone="summary" glassTone="mint" style={styles.summaryCard}>
            <View style={[layout.row, layout.space]}>
              <Words size={12} strong color={theme.green}>
                {range ? `${dayCount} 天照护日均` : `近 ${days} 天照护日均`}
              </Words>
              <Words size={11} muted>
                仅计实录 · {activeDays.length} 天有记录
              </Words>
            </View>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiItem}>
                <Words strong size={20}>
                  {activeDays.length ? `${avgMilk}` : '—'}
                  {activeDays.length ? (
                    <Words size={11} muted>
                      {' '}
                      mL
                    </Words>
                  ) : null}
                </Words>
                <Words size={11} muted>
                  日均奶量 · {activeDays.length ? `${avgFeeds}次` : '—'}
                </Words>
              </View>
              <View style={styles.kpiItem}>
                <Words strong size={20}>
                  {activeDays.length && totalSleep > 0 ? `${avgSleepH}` : '—'}
                  {activeDays.length && totalSleep > 0 ? (
                    <Words size={11} muted>
                      {' '}
                      h
                    </Words>
                  ) : null}
                </Words>
                <Words size={11} muted>
                  日均睡眠时长
                </Words>
              </View>
              <View style={styles.kpiItem}>
                <Words strong size={20}>
                  {activeDays.length ? `${avgDiapers}` : '—'}
                  {activeDays.length ? (
                    <Words size={11} muted>
                      {' '}
                      次
                    </Words>
                  ) : null}
                </Words>
                <Words size={11} muted>
                  日均换尿布
                </Words>
              </View>
            </View>
          </Card>

          <Card glassTone="cream" style={styles.chartCard}>
            <View style={[layout.row, layout.space, styles.chartHeader]}>
              <Words strong size={14}>
                {dayCount} 日{milk ? '奶量（mL）' : '睡眠时长（h）'}
              </Words>
              <View style={layout.wrap}>
                <Button
                  label="奶量"
                  compact
                  pill
                  selected={milk}
                  onPress={() =>
                    setSelection(value => ({ ...value, metric: 'milk' }))
                  }
                />
                <Button
                  label="睡眠"
                  compact
                  pill
                  selected={!milk}
                  onPress={() =>
                    setSelection(value => ({ ...value, metric: 'sleep' }))
                  }
                />
              </View>
            </View>

            {scrollableChart ? (
              <FlatList
                key={rangeKey}
                horizontal
                data={chartData}
                renderItem={({ item }) => renderBar(item)}
                keyExtractor={item => item.date}
                initialScrollIndex={dayCount - 1}
                getItemLayout={(_, index) => ({
                  length: chartDayWidth,
                  offset: index * chartDayWidth,
                  index,
                })}
                contentContainerStyle={styles.scrollBarsContainer}
              />
            ) : (
              <View style={styles.barsContainer}>
                {chartData.map(renderBar)}
              </View>
            )}

            {feedActuals.length > 0 && (
              <View
                style={[styles.compositionBox, { borderTopColor: theme.line }]}
              >
                <View style={styles.compTrack}>
                  {formulaPct > 0 && (
                    <View
                      style={[
                        styles.compSeg,
                        {
                          flex: formulaPct,
                          backgroundColor: theme.barMilkToday,
                        },
                      ]}
                    />
                  )}
                  {bottlePct > 0 && (
                    <View
                      style={[
                        styles.compSeg,
                        styles.compBottle,
                        { flex: bottlePct },
                      ]}
                    />
                  )}
                  {breastPct > 0 && (
                    <View
                      style={[
                        styles.compSeg,
                        { flex: breastPct, backgroundColor: theme.barSleep },
                      ]}
                    />
                  )}
                </View>
                <View style={[layout.row, layout.space]}>
                  <Words muted size={11}>
                    配方奶 {formulaPct}%
                  </Words>
                  <Words muted size={11}>
                    瓶装母乳 {bottlePct}%
                  </Words>
                  <Words muted size={11}>
                    母乳 {breastPct}%
                  </Words>
                </View>
              </View>
            )}
          </Card>

          <View style={[layout.row, layout.space]}>
            <Words strong size={15}>
              每日明细
            </Words>
            <Words muted size={12}>
              点击查看单日详情
            </Words>
          </View>

          <Card style={styles.detailListCard}>
            {dayStats
              .slice(0, visibleDetailCount)
              .map(({ date, hasRecord, summary }, idx) => (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityLabel={`${dateHeading(date)}统计`}
                  onPress={() => hasRecord && setPicked(date)}
                  style={({ pressed }) => [
                    styles.detailRow,
                    idx < dayStats.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: theme.line,
                    },
                    { opacity: pressed && hasRecord ? 0.72 : 1 },
                  ]}
                >
                  <View style={layout.grow}>
                    <View style={styles.detailHead}>
                      <Words strong size={14}>
                        {date === today ? '今天' : dateHeading(date)}
                      </Words>
                      {date === today && (
                        <View
                          style={[
                            styles.todayTag,
                            { backgroundColor: theme.greenSoft },
                          ]}
                        >
                          <Words size={10} strong color={theme.green}>
                            进行中
                          </Words>
                        </View>
                      )}
                    </View>
                    {hasRecord ? (
                      <Words muted size={12}>
                        喂奶{' '}
                        {summary.measuredMilk > 0
                          ? `${summary.milk} mL · `
                          : ''}
                        {summary.milkFeeds} 次 · 睡眠{' '}
                        {summary.sleep
                          ? `${
                              summary.uncertainSleep ? '约 ' : ''
                            }${durationLabel(summary.sleep)}`
                          : '—'}{' '}
                        · 尿布 {summary.diapers}
                      </Words>
                    ) : (
                      <Words muted size={12}>
                        暂无实录
                      </Words>
                    )}
                  </View>
                  {hasRecord && (
                    <Words muted size={16}>
                      ›
                    </Words>
                  )}
                </Pressable>
              ))}
          </Card>
          {dayStats.length > visibleDetailCount && (
            <Button
              label="显示更早的日期"
              pill
              onPress={() =>
                setDetails({ rangeKey, count: visibleDetailCount + 30 })
              }
            />
          )}
        </>
      ) : (
        <>
          <View style={[layout.row, layout.space]}>
            <Button
              label="返回统计"
              pill
              compact
              onPress={() =>
                setSelection(value => ({ ...value, picked: undefined }))
              }
            />
            <Words heading strong size={16}>
              {dateHeading(picked)}详情
            </Words>
          </View>
          <Totals stats={stats} today={selected === today} />
          {stats.plannedMilk > 0 && (
            <Card tone="plan" dashed>
              <Words muted size={12.5}>
                计划估算奶量（不计入实际合计）
              </Words>
              <Words strong size={18} color={theme.amber}>
                {stats.plannedMilk} mL
              </Words>
            </Card>
          )}
          <Card>
            <Words heading strong size={16}>
              喂养明细
            </Words>
            {(['bottle', 'formula', 'breast'] as const).map(kind => {
              const entries = events.filter(
                item =>
                  item.kind === kind &&
                  item.date === selected &&
                  item.source === 'actual',
              );
              const quantity = entries.some(item => item.amount !== undefined)
                ? `${entries.reduce(
                    (sum, item) => sum + (item.amount ?? 0),
                    0,
                  )} mL`
                : '奶量未记';
              return (
                <Words key={kind} size={14}>
                  {kinds[kind].label} · {entries.length} 次
                  {kind === 'breast' || !entries.length ? '' : ` · ${quantity}`}
                </Words>
              );
            })}
          </Card>
        </>
      )}
    </View>
  );
}

const chartDayWidth = 50;
const styles = StyleSheet.create({
  summaryCard: { gap: 10 },
  kpiGrid: { flexDirection: 'row', gap: 8 },
  kpiItem: { flex: 1, gap: 3 },
  chartCard: { gap: 10 },
  chartHeader: { flexWrap: 'wrap', rowGap: 5 },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: 8,
    gap: 6,
  },
  scrollBarsContainer: { alignItems: 'flex-end', paddingTop: 8 },
  barCol: { flex: 1, alignItems: 'center', gap: 3 },
  scrollBarCol: { width: chartDayWidth, flexGrow: 0, flexBasis: chartDayWidth },
  barTrack: { height: 78, justifyContent: 'flex-end' },
  bar: {
    width: 10,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  barDim: { opacity: 0.35 },
  compositionBox: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 7,
  },
  compTrack: {
    height: 9,
    borderRadius: 99,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  compSeg: { height: '100%' },
  compBottle: { backgroundColor: '#96CBB0' },
  detailListCard: { padding: 0, overflow: 'hidden' },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  detailHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 2,
  },
  todayTag: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 999 },
});
