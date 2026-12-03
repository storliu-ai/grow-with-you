import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  babyName,
  formatClockDuration,
  formatElapsed,
  timeLabel,
  type Baby,
  type CareEvent,
  type lastCareStatus,
  type summarize,
} from '../domain/records';
import { Button, Card, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import { BabyAvatar } from './baby-avatar';
import { GroupAvatars, togetherLabel } from './baby-groups';
import { DiaperShortcuts } from './home';
import { NightGlow } from './night-sleep';

export type MemberCare = {
  baby: Baby;
  stats: ReturnType<typeof summarize>;
  status: ReturnType<typeof lastCareStatus>;
};

export function GroupSleepBanner({
  members,
  onWake,
  night,
}: {
  members: MemberCare[];
  onWake: (events: CareEvent[]) => void;
  night?: boolean;
}) {
  const theme = useTheme();
  const sleepers = members.flatMap(({ baby, status }) =>
    status.running
      ? [
          {
            baby,
            event: status.running,
            minutes: status.runningMinutes ?? 0,
          },
        ]
      : [],
  );
  const first = sleepers[0];
  if (!first) return null;
  const synced =
    sleepers.length > 1 &&
    !!first.event.batchId &&
    sleepers.every(
      ({ event }) =>
        event.batchId === first.event.batchId &&
        event.date === first.event.date &&
        event.minute === first.event.minute,
    );
  return (
    <Card tone="lilac" style={[styles.banner, night && styles.nightBanner]}>
      {night && <NightGlow banner />}
      <View style={[layout.row, layout.space]}>
        <View style={layout.grow}>
          <View style={styles.liveRow}>
            <View style={[styles.liveDot, { backgroundColor: theme.green }]} />
            <Words strong size={13} color={theme.plum}>
              {synced
                ? `${sleepers.length} 位同步睡眠中 · ${timeLabel(
                    first.event.minute,
                    first.event.precision,
                  )} 入睡`
                : sleepers.length > 1
                ? `${sleepers.length} 位睡眠计时中`
                : `${babyName(first.baby)} 睡眠计时中`}
            </Words>
          </View>
          {(synced || sleepers.length === 1) && (
            <Text style={[styles.clock, { color: theme.sleepBannerInk }]}>
              {formatClockDuration(first.minutes)}
            </Text>
          )}
        </View>
        <GroupAvatars members={sleepers.map(({ baby }) => baby)} size={27} />
      </View>
      <View style={sleepers.length <= 2 ? styles.wakeActions : layout.wrap}>
        {sleepers.map(({ baby, event, minutes }) => (
          <Button
            key={baby.id}
            label={`${babyName(baby)} 醒了`}
            subtitle={
              !synced && sleepers.length > 1
                ? formatClockDuration(minutes)
                : undefined
            }
            compact
            tone={night && sleepers.length === 1 ? 'wake' : undefined}
            fill={sleepers.length <= 2}
            onPress={() => onWake([event])}
          />
        ))}
        {sleepers.length > 1 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="全部醒了"
            onPress={() => onWake(sleepers.map(({ event }) => event))}
            style={({ pressed }) => [
              styles.wakeAll,
              sleepers.length <= 2 && layout.grow,
              {
                backgroundColor: theme.sleepBannerCtaBg,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <Words strong size={13} color={theme.sleepBannerCtaInk}>
              全部醒了
            </Words>
          </Pressable>
        )}
      </View>
    </Card>
  );
}

export function GroupCareOverview({
  members,
  onViewTimeline,
  onOpenMilkRecords,
  onQuickDiaper,
  recentMilk,
}: {
  members: MemberCare[];
  onViewTimeline: () => void;
  onOpenMilkRecords: () => void;
  onQuickDiaper: (value: 'pee' | 'poop' | 'both') => void;
  recentMilk?: number;
}) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const hasSleep = members.some(member => member.status.running);
  return (
    <View style={layout.stack}>
      <View style={[layout.row, layout.space]}>
        <Words heading strong size={16}>
          今日照护（分人对照）
        </Words>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="查看今日记录"
          hitSlop={6}
          onPress={onViewTimeline}
        >
          <Words strong size={13} color={theme.green}>
            记录 ›
          </Words>
        </Pressable>
      </View>
      <View style={width / fontScale < 300 ? layout.stack : styles.metrics}>
        <Pressable
          style={layout.grow}
          accessibilityRole="button"
          accessibilityLabel="查看瓶喂记录"
          onPress={onOpenMilkRecords}
        >
          <Card
            glassTone="mint"
            style={[
              layout.grow,
              styles.metric,
              recentMilk !== undefined && { borderColor: theme.green },
            ]}
          >
            <View style={[layout.row, layout.space]}>
              <Words
                strong
                size={14}
                color={recentMilk !== undefined ? theme.green : theme.amber}
              >
                已记奶量
              </Words>
              {recentMilk !== undefined ? (
                <View
                  style={[styles.metricIcon, { backgroundColor: theme.green }]}
                >
                  <Words strong size={11} color={theme.onGreen}>
                    各 +{recentMilk}
                  </Words>
                </View>
              ) : (
                <View
                  style={[styles.metricIcon, { backgroundColor: theme.cream }]}
                >
                  <Glyph name="milk" color={theme.amber} size={15} />
                </View>
              )}
            </View>
            {members.map(({ baby, stats, status }) => (
              <MetricRow
                key={baby.id}
                baby={baby}
                value={stats.measuredMilk ? `${stats.milk} mL` : '—'}
                detail={
                  status.lastFeedMinutes === undefined
                    ? undefined
                    : formatElapsed(status.lastFeedMinutes)
                }
                tint={theme.surfaceSoft}
              />
            ))}
          </Card>
        </Pressable>
        <View style={layout.grow}>
          {hasSleep ? (
            <Card glassTone="lilac" style={[layout.grow, styles.metric]}>
              <View style={[layout.row, layout.space]}>
                <Words strong size={14} color={theme.mintInk}>
                  尿布
                </Words>
                <View
                  style={[styles.metricIcon, { backgroundColor: theme.mint }]}
                >
                  <Glyph name="diaper" color={theme.mintInk} size={15} />
                </View>
              </View>
              {members.map(({ baby, stats }) => (
                <MetricRow
                  key={baby.id}
                  baby={baby}
                  value={`${stats.pee}嘘 ${stats.poop}便`}
                  tint={theme.surfaceSoft}
                />
              ))}
            </Card>
          ) : (
            <Card glassTone="cream" style={[layout.grow, styles.metric]}>
              <View style={[layout.row, layout.space]}>
                <Words strong size={14} color={theme.plum}>
                  睡眠
                </Words>
                <View
                  style={[styles.metricIcon, { backgroundColor: theme.lilac }]}
                >
                  <Glyph name="moon" color={theme.plum} size={15} />
                </View>
              </View>
              {members.map(({ baby, stats, status }) => (
                <MetricRow
                  key={baby.id}
                  baby={baby}
                  value={stats.sleep ? formatClockDuration(stats.sleep) : '—'}
                  detail={
                    status.awakeMinutes === undefined
                      ? undefined
                      : `醒 ${formatClockDuration(status.awakeMinutes)}`
                  }
                  tint={theme.lilac}
                />
              ))}
            </Card>
          )}
        </View>
      </View>
      {!hasSleep && (
        <Card glassTone="lilac" style={styles.metric}>
          <View style={[layout.row, layout.space]}>
            <View style={layout.grow}>
              <Words strong size={13} color={theme.mintInk}>
                尿布 ·{' '}
                {members
                  .map(
                    ({ baby, stats }) =>
                      `${babyName(baby)} ${stats.pee}嘘${stats.poop}便`,
                  )
                  .join(' · ')}
              </Words>
            </View>
            <Words strong size={11} color={theme.green}>
              {togetherLabel(members.length)}
            </Words>
          </View>
          <DiaperShortcuts onPick={onQuickDiaper} />
        </Card>
      )}
    </View>
  );
}

function MetricRow({
  baby,
  value,
  detail,
  tint,
}: {
  baby: Baby;
  value: string;
  detail?: string;
  tint: string;
}) {
  const name = babyName(baby);
  return (
    <View style={[styles.metricRow, { backgroundColor: tint }]}>
      <View style={styles.metricIdentity}>
        <BabyAvatar {...baby} name={name} size={20} />
        <View style={layout.grow}>
          <Words strong size={11.5} numberOfLines={1}>
            {name}
          </Words>
        </View>
      </View>
      <View style={styles.metricValue}>
        <Words strong size={13.5}>
          {value}
        </Words>
        {detail && (
          <Words muted size={10.5} numberOfLines={1}>
            {detail}
          </Words>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { gap: 10, padding: 13 },
  nightBanner: { overflow: 'hidden', borderRadius: 24, padding: 16 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  clock: { fontSize: 33, fontWeight: '800', fontVariant: ['tabular-nums'] },
  wakeAll: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  wakeActions: { flexDirection: 'row', gap: 7 },
  metrics: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  metric: { gap: 6, padding: 11 },
  metricIcon: {
    minHeight: 24,
    minWidth: 24,
    paddingHorizontal: 5,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 5,
    borderRadius: 11,
  },
  metricIdentity: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricValue: { alignItems: 'flex-end', flexShrink: 0 },
});
