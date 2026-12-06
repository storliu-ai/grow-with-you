import { useRef } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  ageLabel,
  babyName,
  diapers,
  formatClockDuration,
  formatElapsed,
  formatMinute,
  timeLabel,
  type Baby,
  type CareEvent,
  type lastCareStatus,
  type summarize,
} from '../domain/records';
import { Button, Card, layout, useTheme, Words } from '../ui/components';
import { GlassTint, glassStyles } from '../ui/daylight-glass';
import { DiaperGlyph, Glyph, MiniPandaFace } from '../ui/icons';
import { BabyAvatar } from './baby-avatar';
import { GroupAvatars, memberNames, togetherLabel } from './baby-groups';
import { NightGlow } from './night-sleep';
import { durationLabel } from './overview';

function BabyProfile({
  baby,
  today,
  showAge,
  size = 36,
}: {
  baby: Baby;
  today: string;
  showAge: boolean;
  size?: number;
}) {
  const theme = useTheme();
  const name = babyName(baby);
  return (
    <View style={styles.profile}>
      <BabyAvatar {...baby} name={name} size={size} />
      <View style={styles.identity}>
        <Text style={[styles.name, { color: theme.ink }]} numberOfLines={1}>
          {name}
        </Text>
        {showAge && (
          <Text
            accessibilityLabel={ageLabel(baby.birth, today)}
            style={[styles.age, { color: theme.muted }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {ageLabel(baby.birth, today, 'short')}
          </Text>
        )}
      </View>
    </View>
  );
}

export function BabyProfiles({
  babies,
  active,
  today,
  group,
  hasGroups,
  useMenu,
  onSelect,
  menuOpen,
  onOpenMenu,
}: {
  babies: Baby[];
  active: Baby;
  today: string;
  group?: { name: string; members: Baby[] };
  hasGroups?: boolean;
  useMenu?: boolean;
  onSelect: (id: string) => void;
  menuOpen: boolean;
  onOpenMenu: (anchor: View) => void;
}) {
  const theme = useTheme();
  const anchor = useRef<View>(null);

  if (babies.length <= 1) {
    return (
      <View
        style={[
          styles.profilePill,
          styles.singlePill,
          theme.glass && glassStyles.raised,
          {
            backgroundColor: theme.card,
            borderColor: theme.line,
          },
        ]}
      >
        <BabyProfile baby={active} today={today} showAge />
      </View>
    );
  }

  if (babies.length === 2 && !hasGroups && !useMenu) {
    return (
      <View style={styles.babiesRow}>
        {babies.map(baby => {
          const selected = baby.id === active.id;
          return (
            <Pressable
              key={baby.id}
              accessibilityRole="button"
              accessibilityLabel={babyName(baby)}
              accessibilityHint={
                selected ? ageLabel(baby.birth, today) : undefined
              }
              accessibilityState={{ selected }}
              onPress={() => !selected && onSelect(baby.id)}
              style={({ pressed }) => [
                styles.profilePill,
                styles.pairPill,
                selected && styles.activePairPill,
                theme.glass && glassStyles.raised,
                {
                  backgroundColor: selected ? theme.card : theme.surfaceSoft,
                  borderColor: selected ? theme.green : theme.line,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <BabyProfile
                baby={baby}
                today={today}
                showAge={selected}
                size={32}
              />
            </Pressable>
          );
        })}
      </View>
    );
  }

  const remaining = babies.length - 1;
  return (
    <View ref={anchor} collapsable={false} style={styles.menuAnchor}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          group
            ? `切换宝宝，当前分组${group.name}，${togetherLabel(
                group.members.length,
              )}`
            : `切换宝宝，当前${babyName(active)}，另有 ${remaining} 位`
        }
        accessibilityHint={
          group ? memberNames(group.members) : ageLabel(active.birth, today)
        }
        accessibilityState={{ expanded: menuOpen }}
        onPress={() => {
          if (anchor.current) {
            onOpenMenu(anchor.current);
          }
        }}
        style={({ pressed }) => [
          styles.profilePill,
          styles.menuTrigger,
          theme.glass && glassStyles.raised,
          {
            backgroundColor: group ? theme.greenSoft : theme.card,
            borderColor: theme.green,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        {group ? (
          <View style={styles.profile}>
            <GroupAvatars members={group.members} size={27} />
            <View style={styles.identity}>
              <Words strong size={14} numberOfLines={1}>
                {group.name}
              </Words>
              {group.name !== memberNames(group.members) && (
                <Words muted size={11} numberOfLines={1}>
                  {memberNames(group.members)}
                </Words>
              )}
            </View>
          </View>
        ) : (
          <BabyProfile baby={active} today={today} showAge />
        )}
        <View
          style={[
            styles.more,
            { backgroundColor: group ? theme.green : theme.greenSoft },
          ]}
        >
          <Words size={12} strong color={group ? theme.onGreen : theme.green}>
            {group ? togetherLabel(group.members.length) : `+${remaining}`}
          </Words>
          <View style={menuOpen ? styles.chevronUp : undefined}>
            <Glyph
              name="chevronDown"
              color={group ? theme.onGreen : theme.green}
              size={13}
            />
          </View>
        </View>
      </Pressable>
    </View>
  );
}

export function BabyProfileMenu({
  babies,
  active,
  today,
  maxHeight,
  onSelect,
}: {
  babies: Baby[];
  active?: Baby;
  today: string;
  maxHeight?: number;
  onSelect: (id: string) => void;
}) {
  const theme = useTheme();
  const entries = babies.map(baby => {
    const name = babyName(baby);
    const age = ageLabel(baby.birth, today);
    const selected = baby.id === active?.id;
    return (
      <Pressable
        key={baby.id}
        accessibilityRole="menuitem"
        accessibilityLabel={`${name}，${age}${selected ? '，当前宝宝' : ''}`}
        accessibilityState={{ selected }}
        onPress={() => onSelect(baby.id)}
        style={({ pressed }) => [
          styles.babyMenuRow,
          (selected || pressed) && { backgroundColor: theme.greenSoft },
        ]}
      >
        <BabyAvatar {...baby} name={name} size={34} />
        <View style={styles.menuIdentity}>
          <Words size={14} strong numberOfLines={2}>
            {name}
          </Words>
          <Words size={12} muted>
            {ageLabel(baby.birth, today, 'short')}
          </Words>
        </View>
        {selected && <Glyph name="check" color={theme.green} size={17} />}
      </Pressable>
    );
  });

  if (maxHeight === undefined) {
    return <View accessibilityRole="menu">{entries}</View>;
  }

  return (
    <ScrollView
      style={{ maxHeight }}
      bounces={false}
      keyboardShouldPersistTaps="handled"
    >
      {entries}
    </ScrollView>
  );
}

export function HomeHeader({
  babies,
  active,
  group,
  hasGroups,
  today,
  dueReminderCount,
  isDark,
  onSelectBaby,
  babyMenuOpen,
  onOpenBabyMenu,
  onToggleNight,
  onOpenReminders,
  supplementEnabled,
  onToggleSupplement,
}: {
  babies: Baby[];
  active: Baby;
  group?: { name: string; members: Baby[] };
  hasGroups?: boolean;
  today: string;
  dueReminderCount: number;
  isDark: boolean;
  onSelectBaby: (id: string) => void;
  babyMenuOpen: boolean;
  onOpenBabyMenu: (anchor: View) => void;
  onToggleNight: () => void;
  onOpenReminders: () => void;
  supplementEnabled?: boolean;
  onToggleSupplement?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.headerRow}>
      <View style={styles.headerLeft}>
        <BabyProfiles
          babies={babies}
          active={active}
          group={group}
          hasGroups={hasGroups}
          today={today}
          onSelect={onSelectBaby}
          menuOpen={babyMenuOpen}
          onOpenMenu={onOpenBabyMenu}
        />
      </View>
      <View style={styles.headerActions}>
        {onToggleSupplement && (
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="本机补奶提醒"
            accessibilityState={{ checked: supplementEnabled }}
            onPress={onToggleSupplement}
            style={[
              styles.circleBtn,
              theme.glass && glassStyles.raised,
              { backgroundColor: supplementEnabled ? theme.cream : theme.card,
                borderColor: supplementEnabled ? theme.creamBorder : theme.line },
            ]}
          >
            <Glyph name={supplementEnabled ? 'bell' : 'bellOff'} color={supplementEnabled ? theme.amber : theme.muted} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isDark ? '切换日间浅色模式' : '切换夜间暗色模式'}
          onPress={onToggleNight}
          style={({ pressed }) => [
            styles.circleBtn,
            theme.glass && glassStyles.raised,
            {
              backgroundColor: isDark ? theme.cream : theme.card,
              borderColor: theme.line,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Glyph
            name={isDark ? 'sun' : 'moon'}
            color={isDark ? theme.amber : theme.ink}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            dueReminderCount
              ? `宝宝待办，${dueReminderCount} 项到期`
              : '宝宝待办'
          }
          onPress={onOpenReminders}
          style={({ pressed }) => [
            styles.circleBtn,
            theme.glass && glassStyles.raised,
            {
              backgroundColor: theme.card,
              borderColor: theme.line,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Glyph name="bell" color={theme.ink} />
          {dueReminderCount > 0 && (
            <View
              style={[
                styles.badgeDot,
                {
                  backgroundColor: theme.danger,
                  borderColor: theme.background,
                },
              ]}
            >
              <Text style={styles.badgeDotText}>
                {dueReminderCount > 9 ? '9+' : dueReminderCount}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

export function LiveSleepBanner({
  running,
  elapsedMinutes,
  onWake,
  night,
}: {
  running: CareEvent;
  elapsedMinutes: number;
  onWake: () => void;
  night?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.sleepBanner,
        night && styles.nightBanner,
        {
          backgroundColor: theme.glass ? theme.lilac : theme.sleepBannerBg,
          borderColor: theme.glass ? theme.lilacBorder : theme.sleepBannerBorder,
        },
        theme.glass && glassStyles.raised,
      ]}
    >
      {night && <NightGlow banner />}
      {theme.glass && <GlassTint tone="lilac" radius={20} />}
      <View style={[layout.row, layout.space]}>
        <View style={[layout.grow, night && styles.nightTimer]}>
          <View style={styles.sleepLiveRow}>
            <View
              style={[styles.liveDot, night && { backgroundColor: theme.green }]}
            />
            <Words size={14} strong color={theme.plum}>
              {running.title || '睡眠'}计时中 ·{' '}
              {timeLabel(running.minute, running.precision)} 入睡
            </Words>
          </View>
          <Text
            numberOfLines={night ? 1 : undefined}
            adjustsFontSizeToFit={night}
            style={[
              styles.sleepClock,
              night && styles.nightClock,
              { color: theme.sleepBannerInk },
            ]}
          >
            {formatClockDuration(elapsedMinutes)}
          </Text>
          <Words size={12} muted>
            {theme.isPanda ? '滚滚正在香甜睡眠中 · ' : ''}
            已睡 {durationLabel(elapsedMinutes)}
          </Words>
        </View>
        {theme.isPanda && (
          <View style={[styles.sleepPandaBox, { backgroundColor: theme.card }]}>
            <MiniPandaFace size={36} sleepy />
          </View>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="醒了，结束本次睡眠"
        onPress={onWake}
        style={({ pressed }) => [
          styles.wakeBannerBtn,
          night && styles.nightWake,
          {
            backgroundColor: theme.sleepBannerCtaBg,
            opacity: pressed ? 0.82 : 1,
          },
        ]}
      >
        {night && (
          <Glyph name="sun" size={17} color={theme.sleepBannerCtaInk} />
        )}
        <Text
          style={[styles.wakeBannerLabel, { color: theme.sleepBannerCtaInk }]}
        >
          {night ? '醒了 · 结束计时' : '醒了 · 结束睡眠计时'}
        </Text>
      </Pressable>
    </View>
  );
}

export function TodayCareOverview({
  stats,
  status,
  onViewTimeline,
  onOpenMilkRecords,
  onQuickDiaper,
}: {
  stats: ReturnType<typeof summarize>;
  status: ReturnType<typeof lastCareStatus>;
  onViewTimeline: () => void;
  onOpenMilkRecords: () => void;
  onQuickDiaper: (value: 'pee' | 'poop' | 'both') => void;
}) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stackCareCards = width / fontScale < 300;
  const lastFeedText =
    status.lastFeedMinutes !== undefined
      ? `距上次喂奶 ${formatElapsed(status.lastFeedMinutes)}`
      : '暂无上次喂奶时间';
  const lastFeedSub = `${stats.milkFeeds} 次喂奶${
    stats.unknownMilk ? ` · ${stats.unknownMilk} 次未记量` : ''
  }`;
  const sleepSub =
    status.wakeMinute !== undefined && !status.running
      ? `${formatMinute(status.wakeMinute)} 醒来`
      : stats.uncertainSleep
      ? '含大约或未知时长'
      : '已结束的睡眠';
  const diaperSinceText =
    status.lastDiaperMinutes !== undefined
      ? `距上次换尿布 ${formatElapsed(status.lastDiaperMinutes)}`
      : undefined;

  return (
    <View style={layout.stack}>
      <View style={[layout.row, layout.space]}>
        <Words heading strong size={16}>
          今日照护
        </Words>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="查看今日记录"
          onPress={onViewTimeline}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          <Words strong size={13} color={theme.green}>
            记录 ›
          </Words>
        </Pressable>
      </View>

      <View style={stackCareCards ? layout.stack : styles.careGrid}>
        <Card glassTone="mint" style={styles.careCard}>
          <View style={[layout.row, layout.space]}>
            <Words size={14} strong color={theme.amber}>
              已记奶量
            </Words>
            <View
              style={[styles.miniIconBox, { backgroundColor: theme.cream }]}
            >
              <Glyph name="milk" color={theme.amber} size={16} />
            </View>
          </View>
          <Words strong size={21}>
            {stats.measuredMilk > 0 ? `${stats.milk} mL` : '—'}
          </Words>
          <Words muted size={13}>
            {lastFeedSub}
          </Words>
          {status.lastFeedMinutes !== undefined && (
            <Words strong size={13} color={theme.amber}>
              {lastFeedText}
            </Words>
          )}
          <Button label="查看瓶喂记录" onPress={onOpenMilkRecords} compact />
        </Card>

        <Card glassTone="cream" style={styles.careCard}>
          <View style={[layout.row, layout.space]}>
            <Words size={14} strong color={theme.plum}>
              睡眠
            </Words>
            <View
              style={[styles.miniIconBox, { backgroundColor: theme.lilac }]}
            >
              <Glyph name="moon" color={theme.plum} size={16} />
            </View>
          </View>
          <Words strong size={21}>
            {stats.sleep ? durationLabel(stats.sleep) : '—'}
          </Words>
          <Words muted size={13}>
            {status.running ? '正在睡眠计时中' : sleepSub}
          </Words>
          {!status.running && status.awakeMinutes !== undefined && (
            <Words strong size={13} color={theme.plum}>
              已醒 {formatElapsed(status.awakeMinutes)}
            </Words>
          )}
        </Card>
      </View>

      <Card glassTone="lilac">
        <View style={[layout.wrap, layout.space]}>
          <Words size={14} strong color={theme.mintInk}>
            尿布
          </Words>
          {!!diaperSinceText && (
            <Words muted size={12}>
              {diaperSinceText}
            </Words>
          )}
        </View>
        <Words strong size={14}>
          换尿布 {stats.diapers} 次 · 嘘嘘 {stats.pee} · 便便 {stats.poop}
        </Words>
        <DiaperShortcuts onPick={onQuickDiaper} />
      </Card>
    </View>
  );
}

export function DiaperShortcuts({
  onPick,
}: {
  onPick: (kind: 'pee' | 'poop' | 'both') => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.quickRow}>
      {(
        [
          {
            kind: 'pee',
            background: theme.lilac,
            color: theme.plum,
            icon: 'drop',
          },
          {
            kind: 'poop',
            background: theme.cream,
            color: theme.amber,
            icon: 'stool',
          },
          {
            kind: 'both',
            background: theme.mint,
            color: theme.mintInk,
            icon: undefined,
          },
        ] as const
      ).map(({ kind, background, color, icon }) => (
        <Pressable
          key={kind}
          accessibilityRole="button"
          accessibilityLabel={diapers[kind]}
          onPress={() => onPick(kind)}
          style={({ pressed }) => [
            styles.diaperShortcut,
            { backgroundColor: background, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          {icon && <Glyph name={icon} color={color} size={15} />}
          <Text style={[styles.diaperShortcutLabel, { color }]}>
            {diapers[kind]}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function QuickRecords({
  running,
  members,
  night,
  onSingle,
  onFeed,
  onSleep,
  onDiaper,
  onOther,
}: {
  running: boolean;
  members?: Baby[];
  night?: boolean;
  onSingle?: () => void;
  onFeed: () => void;
  onSleep: () => void;
  onDiaper: () => void;
  onOther: () => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.dock,
        {
          backgroundColor: theme.card,
          borderColor: members ? theme.green : theme.line,
        },
        theme.glass ? glassStyles.floating : !theme.isDark && styles.dockShadow,
      ]}
    >
      {theme.glass && <GlassTint tone="mint" radius={21} />}
      {members && (
        <View
          style={[
            layout.row,
            styles.dockScope,
            { borderBottomColor: theme.line },
          ]}
        >
          <Glyph name="group" size={15} color={theme.green} />
          <View style={layout.grow}>
            <Words strong color={theme.green} size={12} numberOfLines={1}>
              {togetherLabel(members.length)} · {memberNames(members)}
            </Words>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="切单人"
            hitSlop={6}
            onPress={onSingle}
            style={[
              styles.singleShortcut,
              { backgroundColor: theme.greenSoft },
            ]}
          >
            <Words strong size={11} color={theme.green}>
              切单人
            </Words>
          </Pressable>
        </View>
      )}
      <View style={styles.quickRow}>
        <Button
          label={night ? '记夜奶' : '喂养'}
          tone={night ? 'mint' : 'primary'}
          fill
          compact
          icon={
            <Glyph name="milk" color={night ? theme.mintInk : theme.onGreen} />
          }
          onPress={onFeed}
        />
        {(!night || members) && (
          <Button
            label={running ? '醒了' : '睡着了'}
            tone={running ? 'wake' : 'sleep'}
            fill
            compact
            icon={
              <Glyph
                name={running ? 'sun' : 'moon'}
                color={running ? theme.onWakeButton : theme.onSleepButton}
              />
            }
            onPress={onSleep}
          />
        )}
        <Button
          label="换尿布"
          tone={night ? 'quiet' : 'mint'}
          fill
          compact
          icon={<DiaperGlyph color={theme.mintInk} size={20} />}
          onPress={onDiaper}
        />
        <Button
          label={night ? '更多' : '其他'}
          accessibilityLabel="其他记录"
          fill
          compact
          icon={<Glyph name="plus" color={theme.green} />}
          onPress={onOther}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: { flex: 1, minWidth: 0 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDotText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  profilePill: {
    minWidth: 0,
    maxWidth: '100%',
    minHeight: 46,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  singlePill: { alignSelf: 'flex-start' },
  babiesRow: { flexDirection: 'row', alignItems: 'stretch', gap: 6 },
  pairPill: { flex: 1, maxWidth: 116 },
  activePairPill: { flex: 1.28, maxWidth: 137 },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    flexShrink: 1,
  },
  identity: { flexShrink: 1, minWidth: 0, paddingRight: 2 },
  name: { fontSize: 14, fontWeight: '800' },
  age: { fontSize: 11, fontVariant: ['tabular-nums'] },
  menuAnchor: { alignSelf: 'flex-start', maxWidth: '100%' },
  menuTrigger: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 99,
  },
  chevronUp: { transform: [{ rotate: '180deg' }] },
  babyMenuRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 7,
    gap: 9,
    borderRadius: 12,
  },
  menuIdentity: { flex: 1, minWidth: 0 },
  sleepBanner: {
    borderWidth: 1.5,
    borderRadius: 22,
    padding: 15,
    gap: 11,
  },
  nightBanner: { overflow: 'hidden', padding: 16, gap: 13, borderRadius: 24 },
  nightTimer: { alignItems: 'center', gap: 1 },
  sleepLiveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#39A96E' },
  sleepClock: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: 1,
    marginVertical: 2,
  },
  nightClock: {
    fontSize: 54,
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    marginVertical: 5,
  },
  sleepPandaBox: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wakeBannerBtn: {
    minHeight: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  wakeBannerLabel: { fontSize: 15, fontWeight: '800' },
  nightWake: { flexDirection: 'row', gap: 7 },
  careGrid: { flexDirection: 'row', gap: 10 },
  careCard: { flex: 1, padding: 13, gap: 5 },
  miniIconBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dock: {
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    borderRadius: 22,
    borderWidth: 1,
    gap: 8,
  },
  dockShadow: {
    boxShadow: '0 8px 24px #1B2E2614',
  },
  dockScope: {
    gap: 5,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  singleShortcut: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  quickRow: { flexDirection: 'row', alignItems: 'stretch', gap: 7 },
  diaperShortcut: {
    minHeight: 46,
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 7,
    borderRadius: 12,
  },
  diaperShortcutLabel: {
    fontSize: 13,
    fontWeight: '700',
    includeFontPadding: false,
    textAlign: 'center',
  },
});
