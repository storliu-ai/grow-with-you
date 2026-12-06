import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  formatMinute,
  kinds,
  type CareEvent,
  type SupplementMode,
} from '../domain/records';
import {
  supplementModeLabel,
  supplementTime,
  type SupplementReminder,
} from '../domain/supplement';
import { Button, Card, Field, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import { useRecordSave } from './use-record-save';

const maxDelay = 120;
const defaultDelay = 20;
const tickWidth = 20;
const tickOffsets = Array.from(
  { length: maxDelay },
  (_, index) => index * tickWidth,
);
const reminderColors = {
  day: {
    ink: '#17665C',
    accent: '#1B7B6E',
    border: '#ACD8CE',
    panel: '#E6F5F0',
    top: '#F2FBF8',
    surface: '#F2FAF7',
    selected: '#D4EFE7',
  },
  night: {
    ink: '#A6E2D5',
    accent: '#78BAAB',
    border: '#49776D',
    panel: '#273E39',
    top: '#273E39',
    surface: '#304742',
    selected: '#345952',
  },
};

function startingDelay(reminder: SupplementReminder | undefined, now: number) {
  return reminder && reminder.supplement.at > now
    ? Math.min(
        maxDelay,
        Math.max(1, Math.ceil((reminder.supplement.at - now) / 60000)),
      )
    : defaultDelay;
}

function DelayRuler({
  value,
  onChange,
  disabled,
  accent,
  selectedInk,
  selectionTint,
}: {
  value: number;
  onChange: (minutes: number) => void;
  disabled: boolean;
  accent: string;
  selectedInk: string;
  selectionTint: string;
}) {
  const theme = useTheme();
  const selectionFill = {
    backgroundColor: `${selectionTint}60`,
    borderColor: `${accent}40`,
    experimental_backgroundImage: `linear-gradient(to bottom, ${accent}25, transparent)`,
  };
  const selectedTickFill = {
    experimental_backgroundImage: `linear-gradient(to bottom, ${accent}52, ${accent}C9)`,
  };
  const [width, setWidth] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const initialOffset = useRef({ x: (value - 1) * tickWidth, y: 0 });
  const scrollPosition = useRef(
    new Animated.Value(initialOffset.current.x),
  ).current;
  const hasDragged = useRef(false);
  const reportedMinute = useRef(value);
  const offset = Math.max(0, (width - tickWidth) / 2);
  const reportScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!hasDragged.current) return;
      const tick =
        Math.round(event.nativeEvent.contentOffset.x / tickWidth) + 1;
      const minute = Math.min(maxDelay, Math.max(1, tick));
      if (minute === reportedMinute.current) return;
      reportedMinute.current = minute;
      onChange(minute);
    },
    [onChange],
  );
  const handleScroll = useMemo(
    () =>
      Animated.event(
        [{ nativeEvent: { contentOffset: { x: scrollPosition } } }],
        {
          useNativeDriver: true,
          listener: reportScroll,
        },
      ),
    [reportScroll, scrollPosition],
  );
  const ticks = useMemo(
    () =>
      tickOffsets.map((tickOffset, index) => {
        const minute = index + 1;
        const major = minute % 5 === 0;
        return (
          <View key={minute} style={styles.tickCell}>
            <View style={styles.tickWell}>
              <View
                style={[
                  major ? styles.majorTick : styles.tick,
                  { backgroundColor: theme.muted },
                ]}
              />
            </View>
            {major && (
              <Animated.View
                style={{
                  opacity: scrollPosition.interpolate({
                    inputRange: [
                      tickOffset - tickWidth,
                      tickOffset - 8,
                      tickOffset + 8,
                      tickOffset + tickWidth,
                    ],
                    outputRange: [1, 0, 0, 1],
                    extrapolate: 'clamp',
                  }),
                }}
              >
                <Words size={10} muted>
                  {minute}
                </Words>
              </Animated.View>
            )}
          </View>
        );
      }),
    [scrollPosition, theme.muted],
  );
  const adjust = (next: number) => {
    const minutes = Math.min(maxDelay, Math.max(1, next));
    if (minutes === reportedMinute.current) return;
    reportedMinute.current = minutes;
    scroll.current?.scrollTo({ x: (minutes - 1) * tickWidth, animated: false });
    onChange(minutes);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="补奶提醒间隔"
      accessibilityState={{ disabled }}
      accessibilityValue={{
        min: 1,
        max: maxDelay,
        now: value,
        text: `${value} 分钟`,
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => {
        if (!disabled)
          adjust(
            value + (event.nativeEvent.actionName === 'increment' ? 1 : -1),
          );
      }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={styles.ruler}
    >
      {width > 0 && (
        <Animated.ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEnabled={!disabled}
          snapToOffsets={tickOffsets}
          disableIntervalMomentum
          decelerationRate="fast"
          directionalLockEnabled
          bounces={false}
          overScrollMode="never"
          contentOffset={initialOffset.current}
          contentContainerStyle={{ paddingHorizontal: offset }}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            hasDragged.current = true;
          }}
          onScroll={handleScroll}
          onMomentumScrollEnd={reportScroll}
          importantForAccessibility="no-hide-descendants"
        >
          {ticks}
        </Animated.ScrollView>
      )}
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={styles.rulerIndicator}
      >
        <View style={[styles.rulerSelection, selectionFill]} />
        <View style={styles.tickWell}>
          <View style={[styles.selectedDot, { backgroundColor: accent }]} />
          <View style={[styles.selectedTick, selectedTickFill]} />
        </View>
        <Text style={[styles.selectedRulerLabel, { color: selectedInk }]}>
          {value}
        </Text>
      </View>
    </View>
  );
}

export function SupplementReminderForm({
  reminder,
  feed,
  defaultMode,
  now,
  onSave,
  onCancel,
  amount,
  expanded,
  renderHeader,
  buildFeed,
  onFooterChange,
  onAllowFullScreen,
}: {
  reminder?: SupplementReminder;
  feed?: CareEvent;
  defaultMode: SupplementMode;
  now: number;
  onSave: (
    at: number,
    mode: SupplementMode,
    feed?: CareEvent,
  ) => Promise<boolean>;
  onCancel?: () => Promise<boolean>;
  amount?: number;
  expanded: boolean;
  renderHeader: (
    accent: string,
    soft: string,
    mode?: SupplementMode,
  ) => ReactNode;
  buildFeed?: () => CareEvent | undefined;
  onFooterChange: (footer?: ReactNode) => void;
  onAllowFullScreen?: () => void;
}) {
  const theme = useTheme();
  const { saving, saveError, submit } = useRecordSave();
  const initialMode = reminder?.supplement.mode ?? defaultMode;
  const [mode, setMode] = useState(initialMode);
  const colors = reminderColors[theme.isDark ? 'night' : 'day'];
  const { accent, ink } = colors;
  const [changedDelay, setChangedDelay] = useState(false);
  const [delay, setDelay] = useState(() => startingDelay(reminder, now));
  const [typedDelay, setTypedDelay] = useState('');
  const [editingDelay, setEditingDelay] = useState(false);
  const [detailsMounted, setDetailsMounted] = useState(expanded);
  const [detailsHeight, setDetailsHeight] = useState(0);
  const detailsMeasured = detailsHeight > 0;
  const [reduceMotion, setReduceMotion] = useState(false);
  const progress = useRef(new Animated.Value(expanded ? 1 : 0)).current;
  const bodyHeight = useMemo(
    () =>
      progress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, detailsHeight],
      }),
    [detailsHeight, progress],
  );

  useEffect(() => {
    let mounted = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {});
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useLayoutEffect(() => {
    if (expanded && !detailsMounted) {
      setDetailsMounted(true);
      return;
    }
    if (!detailsMounted || (expanded && !detailsMeasured)) return;
    const finishCollapse = () => {
      setDetailsMounted(false);
      setDetailsHeight(0);
    };
    if (reduceMotion || !detailsMeasured) {
      progress.setValue(expanded ? 1 : 0);
      if (!expanded) finishCollapse();
      return;
    }
    const movement = Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: expanded ? 260 : 220,
      easing: Easing.bezier(0.22, 0.61, 0.36, 1),
      useNativeDriver: false,
    });
    movement.start(({ finished }) => {
      if (finished && !expanded) finishCollapse();
    });
    return () => movement.stop();
  }, [detailsMeasured, detailsMounted, expanded, progress, reduceMotion]);

  useEffect(() => {
    if (!expanded && editingDelay) Keyboard.dismiss();
  }, [editingDelay, expanded]);

  useLayoutEffect(() => {
    if (expanded || detailsMounted) return;
    setMode(initialMode);
    setDelay(startingDelay(reminder, now));
    setChangedDelay(false);
    setEditingDelay(false);
    setTypedDelay('');
  }, [detailsMounted, expanded, initialMode, now, reminder]);
  const scheduled = !!reminder && reminder.supplement.at > now;
  const at =
    !changedDelay && scheduled ? reminder.supplement.at : now + delay * 60000;
  const typedMinutes = Number(typedDelay);
  const validTypedDelay =
    Number.isInteger(typedMinutes) &&
    typedMinutes >= 1 &&
    typedMinutes <= maxDelay;
  const updateDelay = useCallback((minutes: number) => {
    setDelay(minutes);
    setChangedDelay(true);
  }, []);
  const forecast = supplementTime(at);
  const label = [
    reminder ? (scheduled ? '保存修改' : '再次提醒') : '保存',
    amount ? `${amount} mL` : undefined,
    reminder ? (scheduled ? undefined : forecast) : `${forecast} 补奶提醒`,
  ]
    .filter(Boolean)
    .join(' · ');
  const cancelLabel =
    reminder && onCancel ? (scheduled ? '取消提醒' : '关闭提醒') : undefined;
  const actions = useRef({ save: () => {}, cancel: () => {} });
  useLayoutEffect(() => {
    actions.current = {
      save: () => {
        const event = buildFeed?.();
        if (buildFeed && !event) return;
        submit(() => {
          const current = Date.now();
          return onSave(
            !changedDelay && reminder && reminder.supplement.at > current
              ? reminder.supplement.at
              : current + delay * 60000,
            mode,
            event,
          );
        });
      },
      cancel: () => {
        if (onCancel) submit(onCancel);
      },
    };
  });
  const save = useCallback(() => actions.current.save(), []);
  const cancel = useCallback(() => actions.current.cancel(), []);
  const footer = useMemo(
    () => (
      <View style={layout.row}>
        {cancelLabel && (
          <Button
            label={cancelLabel}
            compact
            disabled={saving}
            onPress={cancel}
          />
        )}
        <Button
          label={label}
          fill
          tone="primary"
          disabled={saving || editingDelay}
          onPress={save}
        />
      </View>
    ),
    [cancelLabel, cancel, editingDelay, label, save, saving],
  );
  useLayoutEffect(() => {
    if (expanded) onFooterChange(footer);
  }, [expanded, footer, onFooterChange]);

  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: colors.panel,
          borderColor: colors.border,
          experimental_backgroundImage: `linear-gradient(to bottom right, ${colors.top}, ${colors.panel})`,
        },
        !theme.isDark && styles.panelShadow,
      ]}
    >
      {renderHeader(ink, colors.selected, expanded ? mode : undefined)}
      {detailsMounted && (
        <Animated.View
          style={[
            styles.detailsClip,
            { height: bodyHeight, opacity: progress },
          ]}
          pointerEvents={expanded ? 'auto' : 'none'}
          accessibilityElementsHidden={!expanded}
          importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        >
          <View
            style={styles.details}
            onLayout={event =>
              setDetailsHeight(Math.ceil(event.nativeEvent.layout.height))
            }
          >
            <View
              style={[
                styles.schedule,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={[layout.row, layout.space]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="手动输入补奶提醒分钟数"
                  disabled={saving}
                  onPress={() => {
                    setTypedDelay(String(delay));
                    setEditingDelay(open => !open);
                  }}
                  style={[
                    styles.delayHeading,
                    { borderBottomColor: colors.border },
                  ]}
                >
                  <Words strong size={28} color={ink}>
                    {delay}
                  </Words>
                  <Words strong size={13} color={ink}>
                    分钟后
                  </Words>
                  <Glyph name="edit" size={14} color={ink} />
                </Pressable>
                <View
                  style={[
                    layout.row,
                    styles.forecast,
                    {
                      backgroundColor: colors.selected,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Glyph name="clock" size={13} color={ink} />
                  <Words strong size={13} color={ink}>
                    {forecast}
                  </Words>
                </View>
              </View>
              {editingDelay ? (
                <View style={layout.row}>
                  <View style={layout.grow}>
                    <Field
                      label="提醒间隔（分钟）"
                      keyboardType="number-pad"
                      maxLength={3}
                      value={typedDelay}
                      onChangeText={setTypedDelay}
                    />
                  </View>
                  <Button
                    label="应用"
                    disabled={!validTypedDelay || saving}
                    onPress={() => {
                      updateDelay(typedMinutes);
                      setEditingDelay(false);
                    }}
                  />
                </View>
              ) : (
                <DelayRuler
                  value={delay}
                  disabled={saving}
                  onChange={updateDelay}
                  accent={accent}
                  selectedInk={ink}
                  selectionTint={colors.selected}
                />
              )}
              <View
                style={[
                  layout.row,
                  styles.scheduleMeta,
                  { borderTopColor: colors.border },
                ]}
              >
                <View style={layout.grow}>
                  {feed && (
                    <Words size={11.5} muted numberOfLines={1}>
                      上次{' '}
                      {feed.minute === undefined
                        ? feed.date
                        : formatMinute(feed.minute)}
                      {' · '}
                      {feed.kind === 'breast' ? '亲喂' : kinds[feed.kind].label}
                    </Words>
                  )}
                </View>
                {reminder && (
                  <Words strong size={11.5} color={ink}>
                    {scheduled ? '待提醒' : '已提醒'} ·{' '}
                    {supplementTime(reminder.supplement.at)}
                  </Words>
                )}
                {!reminder && (
                  <Words size={10.5} muted>
                    左右滑动调间隔
                  </Words>
                )}
              </View>
            </View>
            <View style={styles.modeRow}>
              {(['notification', 'alarm'] as const).map(option => {
                const selected = mode === option;
                const alarm = option === 'alarm';
                const label = supplementModeLabel(option);
                const neutralBorder = theme.isDark ? theme.line : '#DFE7E3';
                const radioColor = selected
                  ? accent
                  : theme.isDark
                  ? theme.muted
                  : '#91AA9D';
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ checked: selected, disabled: saving }}
                    disabled={saving}
                    onPress={() => setMode(option)}
                    style={({ pressed }) => [
                      styles.modeOption,
                      {
                        backgroundColor: selected
                          ? colors.selected
                          : theme.isDark
                          ? theme.card
                          : '#F7FBF9',
                        borderColor: selected ? accent : neutralBorder,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <View style={styles.modeTitle}>
                      <Glyph
                        name={alarm ? 'alarm' : 'bell'}
                        size={15}
                        color={selected ? ink : theme.muted}
                      />
                      <View style={layout.grow}>
                        <Words
                          strong
                          size={13}
                          color={selected ? ink : theme.ink}
                        >
                          {label}
                        </Words>
                      </View>
                      <View
                        style={[styles.radioMark, { borderColor: radioColor }]}
                      >
                        {selected && (
                          <View
                            style={[
                              styles.radioDot,
                              { backgroundColor: accent },
                            ]}
                          />
                        )}
                      </View>
                    </View>
                    <Words muted size={11}>
                      {alarm ? '到点持续响铃' : '到点发一条通知'}
                    </Words>
                  </Pressable>
                );
              })}
            </View>
            {mode === 'alarm' && onAllowFullScreen && (
              <Button
                label="允许锁屏全屏闹钟"
                compact
                onPress={onAllowFullScreen}
              />
            )}
            {!!saveError && <Words color={theme.danger}>{saveError}</Words>}
          </View>
        </Animated.View>
      )}
    </View>
  );
}

export function SupplementReminderRow({
  reminder,
  now,
  enabled,
  baby,
  onOpen,
  onEnable,
}: {
  reminder: SupplementReminder;
  now: number;
  enabled: boolean;
  baby?: string;
  onOpen: () => void;
  onEnable: () => void;
}) {
  const theme = useTheme();
  const pending = reminder.supplement.at > now;
  const label = `${supplementTime(reminder.supplement.at)} ${
    baby ? `${baby} · ` : ''
  }补奶提醒`;
  const canEnable = pending && !enabled;
  return (
    <Card tone="cream" style={styles.homeRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={pending ? label : `${label}，已提醒`}
        onPress={onOpen}
        style={[layout.row, layout.grow, styles.homeDetails]}
      >
        <Glyph
          name={enabled ? 'bell' : 'bellOff'}
          size={17}
          color={theme.amber}
        />
        <View style={layout.grow}>
          <Words strong size={13} numberOfLines={1}>
            {label}
          </Words>
        </View>
        {!canEnable && (
          <Words size={12} muted>
            {pending ? '›' : '已提醒 ›'}
          </Words>
        )}
      </Pressable>
      {canEnable && <Button label="开启提醒" onPress={onEnable} pill compact />}
    </Card>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  detailsClip: { overflow: 'hidden' },
  details: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 9,
    paddingBottom: 10,
    gap: 9,
  },
  panelShadow: { boxShadow: '0 6px 14px #25473C17' },
  schedule: {
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
  },
  delayHeading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    minHeight: 36,
    gap: 4,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
  },
  scheduleMeta: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  forecast: {
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 16,
    borderWidth: 1,
  },
  modeRow: { flexDirection: 'row', gap: 7 },
  modeOption: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  modeTitle: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  radioMark: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 8, height: 8, borderRadius: 4 },
  ruler: { height: 46, justifyContent: 'center' },
  rulerIndicator: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 24,
    marginLeft: -12,
    alignItems: 'center',
    gap: 3,
  },
  rulerSelection: {
    ...StyleSheet.absoluteFill,
    top: 1,
    bottom: 1,
    borderRadius: 9,
    borderWidth: 1,
  },
  tickCell: { width: tickWidth, alignItems: 'center', gap: 3 },
  tickWell: { height: 25, justifyContent: 'flex-end', alignItems: 'center' },
  tick: { width: 1, height: 8, opacity: 0.3, borderRadius: 1 },
  majorTick: { width: 2, height: 13, opacity: 0.62, borderRadius: 1 },
  selectedDot: { width: 5, height: 5, borderRadius: 3, marginBottom: 1 },
  selectedTick: { width: 4, height: 15, borderRadius: 2 },
  selectedRulerLabel: { fontSize: 12, fontWeight: '800' },
  homeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 2,
    gap: 6,
  },
  homeDetails: { minHeight: 46, gap: 8 },
});
