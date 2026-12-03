import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { diapers, formatElapsed, type lastCareStatus } from '../domain/records';
import { Card, darkTheme, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import type { ReminderGroups } from './reminders';

export const nightSleepTheme = {
  ...darkTheme,
  background: '#151824',
  card: '#24283BE8',
  surfaceSoft: '#31364D',
  line: '#515873',
  ink: '#F1F1FA',
  muted: '#BEC3D6',
  green: '#A8E2D0',
  greenSoft: '#2A494E',
  onGreen: '#102920',
  amber: '#F1D598',
  cream: '#293B40',
  plum: '#E2D7F9',
  lilac: '#2B2D51',
  lilacBorder: '#595F85',
  mint: '#29554C',
  mintInk: '#B2E4D9',
  wakeButton: '#EBC47A',
  onWakeButton: '#2D2413',
  sleepBannerBg: '#252747',
  sleepBannerBorder: '#687096',
  sleepBannerInk: '#F8F7FF',
  sleepBannerCtaBg: '#EBC47A',
  sleepBannerCtaInk: '#2D2413',
};

const stars = [
  [15, 4, 0.12],
  [48, 6, 0.13],
  [78, 10, 0.18],
  [91, 5, 0.11],
  [8, 18, 0.17],
  [39, 23, 0.12],
  [95, 28, 0.13],
  [22, 36, 0.12],
  [79, 41, 0.15],
  [9, 55, 0.18],
  [68, 58, 0.12],
  [88, 69, 0.15],
  [42, 74, 0.15],
  [15, 81, 0.13],
  [58, 88, 0.14],
];

export function NightGlow({ banner = false }: { banner?: boolean }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="sleepMist" x1="0%" y1="0%" x2="100%" y2="70%">
            <Stop offset="0%" stopColor="#35305C" />
            <Stop offset="53%" stopColor="#242B4C" />
            <Stop offset="100%" stopColor="#1B434C" />
          </LinearGradient>
          <RadialGradient id="tealLight" cx="95%" cy="9%" rx="73%" ry="39%">
            <Stop offset="0%" stopColor="#21655F" stopOpacity={0.56} />
            <Stop offset="100%" stopColor="#21655F" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="violetLight" cx="0%" cy="44%" rx="75%" ry="44%">
            <Stop offset="0%" stopColor="#5B468B" stopOpacity={0.48} />
            <Stop offset="100%" stopColor="#5B468B" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="goldLight" cx="99%" cy="91%" rx="61%" ry="25%">
            <Stop offset="0%" stopColor="#80603E" stopOpacity={0.35} />
            <Stop offset="100%" stopColor="#80603E" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {banner ? (
          <Rect width="100%" height="100%" fill="url(#sleepMist)" />
        ) : (
          <>
            <Rect width="100%" height="100%" fill="url(#tealLight)" />
            <Rect width="100%" height="100%" fill="url(#violetLight)" />
            <Rect width="100%" height="100%" fill="url(#goldLight)" />
            {stars.map(([x, y, opacity]) => (
              <Circle
                key={`${x}-${y}`}
                cx={`${x}%`}
                cy={`${y}%`}
                r={1.2}
                fill="#E5E1FD"
                opacity={opacity}
              />
            ))}
          </>
        )}
      </Svg>
    </View>
  );
}

export function NightReminderStrip({
  groups,
  groupScope,
  onOpen,
}: {
  groups: ReminderGroups;
  groupScope: boolean;
  onOpen: () => void;
}) {
  const theme = useTheme();
  const next =
    groups.overdue[0] ??
    groups.today[0] ??
    groups.upcoming[0] ??
    groups.unscheduled[0];
  if (!next) return null;

  const dueCount = groups.overdue.length + groups.today.length;
  const title = groupScope ? '组内待办' : '宝宝待办';
  const due =
    next.status === 'overdue'
      ? '已逾期'
      : next.status === 'today'
      ? '今天到期'
      : undefined;
  const detail = [next.item.title, due].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${
        dueCount ? `，${dueCount} 项到期` : ''
      }，${detail}`}
      onPress={onOpen}
      style={({ pressed }) => ({ opacity: pressed ? 0.76 : 1 })}
    >
      <Card style={styles.reminder}>
        <Glyph name="bell" size={15} color={theme.amber} />
        <Words strong size={12} color={theme.amber}>
          {title}
          {dueCount ? ` ${dueCount}` : ''}
        </Words>
        <View style={styles.reminderDetail}>
          <Words size={12} numberOfLines={1}>
            {detail}
          </Words>
        </View>
        <Words size={16} muted>
          ›
        </Words>
      </Card>
    </Pressable>
  );
}

export function NightCareOverview({
  status,
  onOpenMilkRecords,
  onViewTimeline,
}: {
  status: ReturnType<typeof lastCareStatus>;
  onOpenMilkRecords: () => void;
  onViewTimeline: () => void;
}) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const feed = status.lastFeed;
  const diaper = status.lastDiaper;
  const stacked = width / fontScale < 300;
  const metrics = [
    {
      label: '上顿奶',
      action: '查看瓶喂记录',
      value: !feed
        ? '暂无记录'
        : feed.kind === 'breast'
        ? '亲喂'
        : feed.amount === undefined
        ? '未记奶量'
        : `${feed.amount} mL`,
      minutes: status.lastFeedMinutes,
      color: theme.amber,
      icon: 'milk' as const,
      tone: 'lilac' as const,
      onPress: onOpenMilkRecords,
    },
    {
      label: '最近尿布',
      action: '查看今日记录',
      value: diaper ? diapers[diaper.diaper ?? 'unknown'] : '暂无记录',
      minutes: status.lastDiaperMinutes,
      color: theme.mintInk,
      icon: 'diaper' as const,
      tone: 'card' as const,
      onPress: onViewTimeline,
    },
  ];
  return (
    <View style={stacked ? layout.stack : styles.metrics}>
      {metrics.map(metric => (
        <Pressable
          key={metric.label}
          accessibilityRole="button"
          accessibilityLabel={metric.action}
          accessibilityHint={`${metric.label}，${metric.value}`}
          onPress={metric.onPress}
          style={({ pressed }) => [
            !stacked && styles.metricSlot,
            { opacity: pressed ? 0.76 : 1 },
          ]}
        >
          <Card tone={metric.tone} style={styles.metric}>
            <View style={[layout.row, layout.space]}>
              <Words strong size={12} color={metric.color}>
                {metric.label}
              </Words>
              <Glyph name={metric.icon} size={15} color={metric.color} />
            </View>
            <Words strong size={21}>
              {metric.value}
            </Words>
            {metric.minutes !== undefined && (
              <Words size={12} muted>
                {formatElapsed(metric.minutes)}
                {metric.minutes >= 60 && metric.minutes < 1440 ? '前' : ''}
              </Words>
            )}
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  reminder: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 44,
    gap: 7,
    borderRadius: 15,
  },
  reminderDetail: { flex: 1, minWidth: 0 },
  metrics: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  metricSlot: { flex: 1, minWidth: 0 },
  metric: { flexGrow: 1, minHeight: 90, padding: 12, gap: 5 },
});
