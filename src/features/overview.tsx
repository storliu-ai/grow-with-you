import { Pressable, StyleSheet, View } from 'react-native';
import {
  atMinute,
  eventTitle,
  formatMinute,
  kinds,
  timeLabel,
  type CareEvent,
  type summarize,
} from '../domain/records';
import { Card, layout, useTheme, Words } from '../ui/components';
import { glassStyles } from '../ui/daylight-glass';
import { Glyph } from '../ui/icons';

export function Totals({
  stats,
  today = true,
}: {
  stats: ReturnType<typeof summarize>;
  today?: boolean;
}) {
  return (
    <View style={layout.stack}>
      <View style={layout.row}>
        <View style={layout.grow}>
          <Card tone="cream">
            <Words muted size={13}>
              {today ? '今日喂养' : '当日喂养'}
            </Words>
            <Words strong size={23}>
              {stats.measuredMilk === 0 ? '—' : `${stats.milk} mL`}
            </Words>
            <Words muted size={12.5}>
              {stats.milkFeeds} 次喂奶
              {stats.unknownMilk ? ` · ${stats.unknownMilk} 次奶量未记` : ''}
            </Words>
          </Card>
        </View>
        <View style={layout.grow}>
          <Card tone="tinted">
            <Words muted size={13}>
              睡眠时长
            </Words>
            <Words strong size={22}>
              {stats.sleep ? durationLabel(stats.sleep) : '—'}
            </Words>
            <Words muted size={12.5}>
              {stats.uncertainSleep ? '有大约或未知时长' : '已结束的睡眠'}
            </Words>
          </Card>
        </View>
      </View>
      <Card tone="lilac">
        <Words muted size={13}>
          日常护理
        </Words>
        <Words strong>
          换尿布 {stats.diapers} 次 · 嘘嘘 {stats.pee} 次 · 便便 {stats.poop} 次
        </Words>
      </Card>
    </View>
  );
}

export function durationLabel(minutes: number): string {
  const rounded = Math.round(minutes);
  const hour = Math.floor(rounded / 60);
  return hour
    ? `${hour} 小时${rounded % 60 ? ` ${rounded % 60} 分钟` : ''}`
    : `${rounded} 分钟`;
}

export function RecordRow({
  event,
  onOpen,
  onSource,
  timeText,
  ownerLabel,
}: {
  event: CareEvent;
  onOpen: () => void;
  onSource: () => void;
  timeText?: string;
  ownerLabel?: string;
}) {
  const t = useTheme();
  const plan = event.source === 'plan';
  const isSleep = event.kind === 'sleep';
  const milk = event.kind === 'formula' || event.kind === 'bottle';
  const amount = plan ? event.planAmount : event.amount;
  const milkAmount = amount === undefined ? '奶量未记' : `${amount} mL`;
  const sleepDuration =
    isSleep &&
    event.minute !== undefined &&
    event.endDate &&
    event.endMinute !== undefined
      ? Math.max(
          0,
          atMinute(event.endDate, event.endMinute) -
            atMinute(event.date, event.minute),
        )
      : undefined;
  const approximateSleep =
    event.precision === 'hour' || event.endPrecision === 'hour';
  const detail = [
    ownerLabel,
    plan ? '每日计划' : milk ? '照护者实录' : undefined,
    event.kind === 'diaper' && event.diaper !== 'unknown'
      ? '换尿布'
      : undefined,
    event.detail,
    event.note,
    event.running ? '正在计时' : undefined,
    sleepDuration !== undefined
      ? `时长 ${approximateSleep ? '约 ' : ''}${durationLabel(sleepDuration)}`
      : event.duration === undefined
      ? undefined
      : `${event.estimatedDuration ? '约 ' : ''}${durationLabel(
          event.duration,
        )}`,
    !milk && amount !== undefined
      ? `${amount} ${
          event.unit ??
          (event.kind === 'temperature'
            ? '℃'
            : event.kind === 'water'
            ? 'mL'
            : '')
        }`
      : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  const cardBg = plan
    ? t.planBg
    : isSleep
    ? t.lilac
    : t.glass && milk
    ? t.cream
    : t.glass && event.kind === 'diaper'
    ? t.mint
    : t.card;
  const borderColor = plan ? t.planBorder : isSleep ? t.lilacBorder : t.line;

  return (
    <View
      style={[
        styles.item,
        plan ? styles.itemPlan : styles.itemSolid,
        {
          backgroundColor: cardBg,
          borderColor,
        },
        !plan && (t.glass ? glassStyles.raised : !t.isDark && styles.elevation),
      ]}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        style={styles.record}
      >
        {timeText && (
          <Words size={12} strong color={plan ? t.amber : t.muted}>
            {timeText}
          </Words>
        )}
        <Words size={15} strong>
          {event.supplement ? `补奶 · ${eventTitle(event)}` : eventTitle(event)}
        </Words>
        {event.title &&
          event.title !== kinds[event.kind].label &&
          event.kind !== 'sleep' && (
            <Words size={11.5} muted>
              {kinds[event.kind].label}
            </Words>
          )}
        {!!detail && (
          <Words size={12} color={plan ? t.amber : t.muted}>
            {detail}
          </Words>
        )}
      </Pressable>
      {milk || plan ? (
        <View
          style={[
            styles.amount,
            { backgroundColor: plan ? t.cream : t.greenSoft },
          ]}
        >
          <Pressable
            onPress={onSource}
            accessibilityRole="button"
            accessibilityLabel={plan ? '家长计划，查看来源' : '实录，查看来源'}
            style={styles.sourceIcon}
          >
            <Glyph
              name={plan ? 'milk' : 'check'}
              color={plan ? t.amber : t.green}
              size={16}
            />
          </Pressable>
          <Pressable
            onPress={onOpen}
            accessibilityRole="button"
            accessibilityLabel={
              milk
                ? `修改奶量，${
                    timeText ?? timeLabel(event.minute, event.precision)
                  }，${milkAmount}`
                : undefined
            }
            style={styles.value}
          >
            <Words strong size={12.5} color={plan ? t.amber : t.green}>
              {milk || amount !== undefined ? milkAmount : '自动估算'}
            </Words>
          </Pressable>
        </View>
      ) : sleepDuration !== undefined && !approximateSleep ? (
        <Words strong size={12} color={t.plum}>
          {sleepDuration}m{'  '}
        </Words>
      ) : (
        <Words muted size={16}>
          ›{'  '}
        </Words>
      )}
    </View>
  );
}

export function dateHeading(date: string): string {
  const [, month, day] = date.split('-');
  return `${Number(month)} 月 ${Number(day)} 日`;
}

export function hourLabel(hour: number): string {
  return `${formatMinute(hour * 60)}–${formatMinute((hour + 1) * 60)}`;
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
  },
  itemSolid: { borderWidth: 1 },
  itemPlan: { borderWidth: 1.4, borderStyle: 'dashed' },
  elevation: {
    boxShadow: '0 3px 10px #1B2E260A',
  },
  record: { flex: 1, paddingHorizontal: 12, paddingVertical: 11, gap: 3 },
  amount: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 11,
    marginRight: 8,
  },
  sourceIcon: {
    minHeight: 42,
    minWidth: 34,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  value: { minHeight: 42, justifyContent: 'center', paddingRight: 10 },
});
