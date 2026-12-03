import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { dateRangeLabel, type DateRange } from '../domain/date-range';
import { dateKey, parseDate } from '../domain/records';
import { Button, layout, Sheet, useTheme, Words } from '../ui/components';
import { dateHeading } from './overview';

const weekdays = ['一', '二', '三', '四', '五', '六', '日'];

export function DateCalendar({
  title = '自定义日期',
  selected,
  today,
  minDate,
  maxDate,
  shortcuts,
  todayLabel = '查看今天',
  selectedRange,
  onSelect,
  onSelectRange,
  onClose,
}: {
  title?: string;
  selected?: string;
  today: string;
  minDate?: string;
  maxDate?: string;
  shortcuts?: ReactNode;
  todayLabel?: string;
  selectedRange?: DateRange;
  onSelect: (date: string) => void;
  onSelectRange?: (range: DateRange) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const latestDate = maxDate ?? today;
  const [month, setMonth] = useState(
    () =>
      parseDate(
        (selectedRange?.end ?? selected ?? latestDate).slice(0, 7) + '-01',
      )!,
  );
  const [choosingMonth, setChoosingMonth] = useState(false);
  const [rangeMode, setRangeMode] = useState(!!selectedRange);
  const [draft, setDraft] = useState<
    { start: string; end?: string } | undefined
  >(selectedRange);
  const readyRange = draft?.end
    ? { start: draft.start, end: draft.end }
    : undefined;
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const offset = (month.getDay() + 6) % 7;
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const lastMonth = parseDate(latestDate.slice(0, 7) + '-01')!;
  const firstMonth = minDate
    ? parseDate(minDate.slice(0, 7) + '-01')
    : undefined;
  const previous = new Date(year, monthIndex - (choosingMonth ? 12 : 1), 1);
  const next = new Date(year, monthIndex + (choosingMonth ? 12 : 1), 1);
  const previousDisabled =
    !!firstMonth &&
    (choosingMonth
      ? previous.getFullYear() < firstMonth.getFullYear()
      : previous < firstMonth);
  const nextDisabled = choosingMonth
    ? next.getFullYear() > lastMonth.getFullYear()
    : next > lastMonth;

  return (
    <Sheet title={title} onClose={onClose}>
      {shortcuts}
      {onSelectRange && (
        <View style={layout.row}>
          <Button
            label="单日"
            pill
            compact
            selected={!rangeMode}
            onPress={() => setRangeMode(false)}
          />
          <Button
            label="日期段"
            pill
            compact
            selected={rangeMode}
            onPress={() => setRangeMode(true)}
          />
        </View>
      )}
      <View style={[layout.row, layout.space, styles.monthBar]}>
        <View style={styles.monthStep}>
          <Button
            label="‹"
            accessibilityLabel={choosingMonth ? '上一年' : '上个月'}
            disabled={previousDisabled}
            compact
            onPress={() =>
              setMonth(
                firstMonth && previous < firstMonth ? firstMonth : previous,
              )
            }
          />
        </View>
        <Button
          label={
            choosingMonth ? `${year} 年` : `${year} 年 ${monthIndex + 1} 月 ▾`
          }
          accessibilityLabel={choosingMonth ? '返回日期' : '选择年份和月份'}
          expanded={choosingMonth}
          pill
          onPress={() => setChoosingMonth(value => !value)}
        />
        <View style={styles.monthStep}>
          <Button
            label="›"
            accessibilityLabel={choosingMonth ? '下一年' : '下个月'}
            disabled={nextDisabled}
            compact
            onPress={() => setMonth(next > lastMonth ? lastMonth : next)}
          />
        </View>
      </View>

      {choosingMonth ? (
        <View style={styles.grid}>
          {Array.from({ length: 12 }, (_, index) => {
            const value = new Date(year, index, 1);
            const disabled =
              value > lastMonth || (!!firstMonth && value < firstMonth);
            return (
              <Pressable
                key={index}
                accessibilityRole="button"
                accessibilityLabel={`${year} 年 ${index + 1} 月`}
                accessibilityState={{
                  selected: index === monthIndex,
                  disabled,
                }}
                disabled={disabled}
                onPress={() => {
                  setMonth(value);
                  setChoosingMonth(false);
                }}
                style={({ pressed }) => [
                  styles.monthCell,
                  {
                    backgroundColor:
                      index === monthIndex
                        ? theme.greenSoft
                        : theme.surfaceSoft,
                    opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Words
                  strong
                  color={index === monthIndex ? theme.green : theme.ink}
                >
                  {index + 1} 月
                </Words>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <>
          <View
            style={[
              styles.grid,
              styles.weekdayBar,
              { backgroundColor: theme.surfaceSoft },
            ]}
          >
            {weekdays.map(day => (
              <View key={day} style={styles.weekday}>
                <Words muted size={12}>
                  {day}
                </Words>
              </View>
            ))}
          </View>
          <View style={styles.grid}>
            {Array.from({ length: offset }, (_, index) => (
              <View key={`empty-${index}`} style={styles.daySlot} />
            ))}
            {Array.from({ length: days }, (_, index) => {
              const day = index + 1;
              const date = dateKey(new Date(year, monthIndex, day));
              const active = rangeMode
                ? date === draft?.start || date === draft?.end
                : date === selected;
              const between =
                rangeMode &&
                !!readyRange &&
                date > readyRange.start &&
                date < readyRange.end;
              const isToday = date === today;
              const disabled =
                date > latestDate || (!!minDate && date < minDate);
              return (
                <View key={date} style={styles.daySlot}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${year} 年 ${
                      monthIndex + 1
                    } 月 ${day} 日${isToday ? '，今天' : ''}`}
                    accessibilityState={{
                      selected: active || between,
                      disabled,
                    }}
                    disabled={disabled}
                    onPress={() => {
                      if (!rangeMode) {
                        onSelect(date);
                        return;
                      }
                      setDraft(value => {
                        if (!value || value.end) return { start: date };
                        return date < value.start
                          ? { start: date, end: value.start }
                          : { start: value.start, end: date };
                      });
                    }}
                    style={({ pressed }) => [
                      styles.day,
                      {
                        backgroundColor: active
                          ? theme.green
                          : between || pressed
                          ? theme.greenSoft
                          : 'transparent',
                        borderColor:
                          isToday && !active ? theme.green : 'transparent',
                        opacity: disabled ? 0.42 : 1,
                      },
                    ]}
                  >
                    <Words
                      strong={active || isToday}
                      color={
                        active
                          ? theme.onGreen
                          : isToday
                          ? theme.green
                          : theme.ink
                      }
                    >
                      {day}
                    </Words>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      )}
      {rangeMode && onSelectRange ? (
        <View
          style={[layout.row, styles.rangeFooter, { borderColor: theme.line }]}
        >
          <View style={layout.grow} accessibilityLiveRegion="polite">
            <Words size={13} muted>
              {readyRange
                ? dateRangeLabel(readyRange)
                : draft
                ? `${dateHeading(draft.start)}起 · 选择结束日期`
                : '选择开始日期'}
            </Words>
          </View>
          <Button
            label="应用日期段"
            tone="primary"
            pill
            disabled={!readyRange}
            onPress={() => readyRange && onSelectRange(readyRange)}
          />
        </View>
      ) : (
        !shortcuts &&
        today <= latestDate && (
          <View
            style={[layout.row, styles.footer, { borderColor: theme.line }]}
          >
            <Button label={todayLabel} pill onPress={() => onSelect(today)} />
          </View>
        )
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  monthBar: { gap: 8 },
  monthStep: { width: 44 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekdayBar: { borderRadius: 12 },
  weekday: { width: '14.28%', alignItems: 'center', paddingVertical: 8 },
  daySlot: { width: '14.28%', padding: 2 },
  day: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthCell: {
    width: '23%',
    margin: '1%',
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { borderTopWidth: 1, paddingTop: 12, justifyContent: 'flex-end' },
  rangeFooter: { borderTopWidth: 1, paddingTop: 12 },
});
