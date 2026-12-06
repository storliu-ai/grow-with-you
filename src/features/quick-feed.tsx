import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Animated,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  dateKey,
  dateTimeValid,
  diapers,
  kindAvailable,
  kinds,
  milkPresets,
  minuteOf,
  newId,
  normalizeMinute,
  parseDate,
  selectedPrecision,
  type CareEvent,
  type Diaper,
  type Kind,
  type Precision,
  type Settings,
  type SupplementMode,
} from '../domain/records';
import {
  Button,
  Field,
  layout,
  PromptInput,
  Sheet,
  useTheme,
  Words,
} from '../ui/components';
import { GlassTint, glassStyles } from '../ui/daylight-glass';
import { DiaperGlyph, Glyph, MiniPandaFace } from '../ui/icons';
import { DateField } from './date-field';
import { isMilkKind, MilkSlots } from './milk-records';
import { recordTimeSummary, TimePicker, TimeSummary } from './time-picker';
import { useRecordSave } from './use-record-save';
import { togetherLabel } from './baby-groups';

const FEED_KINDS: Kind[] = ['formula', 'bottle', 'breast', 'solid', 'water'];
const BREAST_PRESETS = [5, 10, 15, 20, 30];
const MIN_ML = 30;
const MAX_ML = 240;
const STEP_ML = 10;

function clampMilk(value: number): number {
  return Math.max(0, Math.min(600, Math.round(value)));
}

function snapSlider(value: number): number {
  const clamped = Math.max(MIN_ML, Math.min(MAX_ML, value));
  return Math.round(clamped / STEP_ML) * STEP_ML;
}

function milkProgress(amount: number): number {
  return Math.max(0, Math.min(1, (amount - MIN_ML) / (MAX_ML - MIN_ML)));
}

function milkAmountAt(position: number): number {
  return snapSlider(MIN_ML + position * (MAX_ML - MIN_ML));
}

function MilkVolumeSlider({
  amount,
  onChange,
}: {
  amount: number;
  onChange: (value: number) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const thumbProgress = useRef(
    new Animated.Value(milkProgress(amount)),
  ).current;
  const selectedAmount = useRef(amount);
  const dragging = useRef(false);
  const trackOrigin = useRef(0);
  const thumbX = useMemo(
    () =>
      thumbProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, width],
      }),
    [thumbProgress, width],
  );
  const settleAt = useCallback(
    (value: number) => {
      Animated.timing(thumbProgress, {
        toValue: milkProgress(value),
        duration: 140,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    },
    [thumbProgress],
  );
  useLayoutEffect(() => {
    if (amount !== selectedAmount.current) {
      selectedAmount.current = amount;
      if (!dragging.current) settleAt(amount);
    }
  }, [amount, settleAt]);

  const selectAmount = useCallback(
    (value: number) => {
      if (selectedAmount.current === value) return;
      selectedAmount.current = value;
      onChange(value);
    },
    [onChange],
  );
  const positionAt = useCallback(
    (x: number) => Math.max(0, Math.min(1, x / width)),
    [width],
  );
  const pan = useMemo(() => {
    const follow = (x: number) => {
      const position = positionAt(x);
      thumbProgress.setValue(position);
      selectAmount(milkAmountAt(position));
    };
    const finish = () => {
      dragging.current = false;
      settleAt(selectedAmount.current);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        width > 0 &&
        gesture.numberActiveTouches === 1 &&
        Math.abs(gesture.dx) > 5 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2,
      onPanResponderGrant: event => {
        dragging.current = true;
        const { pageX, locationX } = event.nativeEvent;
        trackOrigin.current = pageX - locationX;
        follow(locationX);
      },
      onPanResponderMove: (_, gesture) =>
        follow(gesture.moveX - trackOrigin.current),
      onPanResponderRelease: event => {
        follow(event.nativeEvent.pageX - trackOrigin.current);
        finish();
      },
      onPanResponderTerminate: finish,
    });
  }, [positionAt, selectAmount, settleAt, thumbProgress, width]);
  const pickAmount = (value: number) => {
    selectAmount(value);
    settleAt(value);
  };

  return (
    <View style={styles.sliderSection}>
      <View
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        style={styles.sliderHit}
        {...pan.panHandlers}
      >
        <View
          pointerEvents="none"
          style={[styles.sliderTrack, { backgroundColor: theme.creamBorder }]}
        >
          <Animated.View
            style={[
              styles.sliderFill,
              {
                backgroundColor: theme.amberAccent,
                transform: [{ scaleX: thumbProgress }],
              },
            ]}
          />
        </View>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sliderThumb,
            {
              backgroundColor: theme.isDark ? theme.card : '#FFFFFF',
              borderColor: theme.amberAccent,
              transform: [{ translateX: thumbX }],
            },
          ]}
        >
          {theme.isPanda && <MiniPandaFace size={22} />}
        </Animated.View>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="adjustable"
          accessibilityLabel="奶量滑条"
          accessibilityValue={{
            min: MIN_ML,
            max: MAX_ML,
            now: Math.max(MIN_ML, Math.min(MAX_ML, amount)),
            text: `${amount} mL`,
          }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={event => {
            const step =
              event.nativeEvent.actionName === 'increment' ? STEP_ML : -STEP_ML;
            pickAmount(snapSlider(amount + step));
          }}
          onPress={event => {
            if (width > 0)
              pickAmount(milkAmountAt(positionAt(event.nativeEvent.locationX)));
          }}
        />
      </View>
      <View style={styles.tickRow}>
        {[30, 60, 90, 120, 150, 180, 210, 240].map(value => (
          <Words key={value} size={10} muted>
            {value}
          </Words>
        ))}
      </View>
    </View>
  );
}

export function QuickFeedForm({
  babyId,
  birth,
  groupBirths,
  settings,
  initialDate,
  initialKind,
  lastMilkAmount,
  renderSupplementPanel,
  supplementTime,
  supplementAmount,
  fromSupplement = false,
  editSupplement = false,
  onSave,
  onSaveSlots,
  onFooterChange,
}: {
  babyId: string;
  birth: string;
  groupBirths?: string[];
  settings: Settings;
  initialDate: string;
  initialKind?: Kind;
  lastMilkAmount?: number;
  renderSupplementPanel?: (
    amount: number | undefined,
    expanded: boolean,
    header: (accent: string, soft: string, mode?: SupplementMode) => ReactNode,
    buildFeed: () => CareEvent | undefined,
  ) => ReactNode;
  supplementTime?: string;
  supplementAmount?: number;
  fromSupplement?: boolean;
  editSupplement?: boolean;
  onSave: (event: CareEvent, supplement?: boolean) => Promise<boolean>;
  onSaveSlots: (events: CareEvent[]) => Promise<boolean>;
  onFooterChange?: (footer?: ReactNode) => void;
}) {
  const theme = useTheme();
  const { submit, saving, saveError } = useRecordSave();
  const [date, setDate] = useState(initialDate);
  const availableKinds = FEED_KINDS.filter(k =>
    (groupBirths ?? [birth]).every(value =>
      kindAvailable(k, value, parseDate(date) ? date : initialDate),
    ),
  );
  const defaultKind: Kind =
    initialKind && availableKinds.includes(initialKind)
      ? initialKind
      : settings.lastFeedKind && availableKinds.includes(settings.lastFeedKind)
      ? settings.lastFeedKind
      : availableKinds[0] ?? 'formula';

  const [chosenKind, setKind] = useState<Kind>(defaultKind);
  const kind = availableKinds.includes(chosenKind) ? chosenKind : defaultKind;
  const [amount, setAmount] = useState<number>(
    fromSupplement || editSupplement
      ? supplementAmount ?? 0
      : lastMilkAmount && lastMilkAmount > 0
      ? lastMilkAmount
      : 150,
  );
  const [exactMode, setExactMode] = useState(
    amount > MAX_ML || (amount > 0 && amount < MIN_ML),
  );
  const [exactText, setExactText] = useState(String(amount));
  const [side, setSide] = useState('');
  const [breastDuration, setBreastDuration] = useState('15');
  const [solidName, setSolidName] = useState('');
  const [solidAmount, setSolidAmount] = useState('');
  const [solidUnit, setSolidUnit] = useState('');
  const defaultPrecision: Precision = fromSupplement
    ? 'minute'
    : selectedPrecision(settings, defaultKind);
  const [precision, setPrecision] = useState<'hour' | 'minute'>(
    defaultPrecision === 'minute' ? 'minute' : 'hour',
  );
  const [minute, setMinute] = useState<number | undefined>(() => {
    const nowMin = initialDate === dateKey() ? minuteOf(new Date()) : 480;
    return normalizeMinute(nowMin, defaultPrecision);
  });
  const [showTime, setShowTime] = useState(false);
  const [showSlots, setShowSlots] = useState(false);
  const [showSupplement, setShowSupplement] = useState(editSupplement);
  const [attachSupplement, setAttachSupplement] = useState(fromSupplement);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const isMilk = isMilkKind(kind);
  const isLiquid = isMilk || kind === 'water';
  const compactFeeding = !groupBirths && (isMilk || kind === 'breast');
  const canSetSupplement = renderSupplementPanel && compactFeeding;
  const supplementExpanded = !!canSetSupplement && showSupplement;
  const editingReminder = supplementExpanded && !!supplementTime;
  const asSupplement = isMilk && !!supplementTime && attachSupplement;
  const slotMode = isMilk && !groupBirths && !asSupplement;

  const updateAmount = useCallback((next: number) => {
    const clean = clampMilk(next);
    setAmount(clean);
    setExactText(clean > 0 ? String(clean) : '');
    setError('');
  }, []);

  const switchKind = (nextKind: Kind) => {
    if (showSupplement && !isMilkKind(nextKind) && nextKind !== 'breast') {
      setShowSupplement(false);
    }
    setKind(nextKind);
    setError('');
    const pref = fromSupplement
      ? 'minute'
      : selectedPrecision(settings, nextKind);
    if (pref === 'hour' || pref === 'minute') {
      setPrecision(pref);
    }
  };

  const buildEvent = (): CareEvent | undefined => {
    if (
      !(groupBirths ?? [birth]).every(value => kindAvailable(kind, value, date))
    ) {
      setError('请选择宝宝未满 18 个月时的记录日期');
      return undefined;
    }
    const normalizedMin =
      minute === undefined ? undefined : normalizeMinute(minute, precision);
    if (!dateTimeValid(date, normalizedMin) || normalizedMin === undefined) {
      setError('请选择有效的日期和时间');
      return undefined;
    }
    if (groupBirths?.some(memberBirth => date < memberBirth)) {
      setError('记录日期不能早于组内宝宝的出生日期');
      return undefined;
    }
    if (kind === 'solid') {
      if (!solidName.trim()) {
        setError('请填写辅食名称');
        return undefined;
      }
      const numeric = solidAmount.trim() ? Number(solidAmount) : undefined;
      if (
        numeric !== undefined &&
        (!Number.isFinite(numeric) || numeric <= 0)
      ) {
        setError('请填写有效的辅食份量');
        return undefined;
      }
      return {
        id: newId(),
        babyId,
        kind,
        date,
        precision,
        minute: normalizedMin,
        source: 'actual',
        title: solidName.trim(),
        amount: numeric,
        unit: solidUnit.trim() || undefined,
        note: note.trim() || undefined,
      };
    }
    if (kind === 'breast') {
      const dur = breastDuration.trim() ? Number(breastDuration) : undefined;
      if (dur !== undefined && (!Number.isFinite(dur) || dur <= 0)) {
        setError('请填写有效的母乳时长');
        return undefined;
      }
      return {
        id: newId(),
        babyId,
        kind,
        date,
        precision,
        minute: normalizedMin,
        source: 'actual',
        detail: side || undefined,
        duration: dur,
        note: note.trim() || undefined,
      };
    }
    const finalAmount = exactMode
      ? exactText.trim()
        ? Number(exactText)
        : undefined
      : amount > 0
      ? amount
      : undefined;
    if (
      finalAmount !== undefined &&
      (!Number.isFinite(finalAmount) || finalAmount <= 0)
    ) {
      setError('请填写有效的实际奶量');
      return undefined;
    }
    return {
      id: newId(),
      babyId,
      kind,
      date,
      precision,
      minute: normalizedMin,
      source: 'actual',
      amount: finalAmount,
      note: note.trim() || undefined,
    };
  };

  const bottleFillPct = Math.max(8, Math.min(92, (amount / MAX_ML) * 86 + 6));

  const saveLabel = isLiquid
    ? exactMode
      ? exactText.trim()
        ? `保存 · ${exactText.trim()} mL`
        : '保存'
      : amount > 0
      ? `保存 · ${amount} mL`
      : '保存'
    : '保存';
  const reminderAmount = exactMode ? Number(exactText) : amount;
  const groupAmount = exactMode
    ? exactText.trim()
    : amount > 0
    ? String(amount)
    : '';
  const activeSave = useRef(() => {});
  useLayoutEffect(() => {
    activeSave.current = () => {
      const event = buildEvent();
      if (event) {
        submit(() => (asSupplement ? onSave(event, true) : onSave(event)));
      }
    };
  });
  const save = useCallback(() => activeSave.current(), []);
  const regularSaveLabel = groupBirths
    ? `${togetherLabel(groupBirths.length)}${
        isLiquid && groupAmount ? ` · 各 ${groupAmount} mL` : ''
      }`
    : saveLabel;
  const regularSave = useMemo(
    () => (
      <Button
        label={regularSaveLabel}
        tone="primary"
        disabled={saving}
        onPress={save}
      />
    ),
    [regularSaveLabel, save, saving],
  );
  useLayoutEffect(() => {
    if (!supplementExpanded)
      onFooterChange?.(showSlots ? undefined : regularSave);
  }, [onFooterChange, regularSave, showSlots, supplementExpanded]);
  useLayoutEffect(() => () => onFooterChange?.(), [onFooterChange]);

  const timeFields = (
    <>
      <TimeSummary
        value={recordTimeSummary(date, minute, precision)}
        hint={
          slotMode
            ? '选择一个或多个时段'
            : showTime
            ? '点击收起'
            : '点此修改时间或添加备注'
        }
        accessibilityLabel={
          slotMode ? '选择喂养时段，可多选' : '修改日期、时间或备注'
        }
        expanded={slotMode ? undefined : showTime}
        compact={compactFeeding}
        disabled={saving}
        onPress={() =>
          slotMode ? setShowSlots(true) : setShowTime(open => !open)
        }
        detailsAction={
          slotMode
            ? { expanded: showTime, onPress: () => setShowTime(open => !open) }
            : undefined
        }
      />

      {showTime && (
        <View style={layout.stack}>
          <DateField
            label="日期"
            value={date}
            change={setDate}
            pastOnly
            disabled={saving}
          />
          <TimePicker
            label="发生时间"
            precision={precision}
            value={minute}
            change={setMinute}
            changePrecision={mode => {
              setPrecision(mode);
              if (mode === 'hour' && minute !== undefined) {
                setMinute(normalizeMinute(minute, mode));
              }
            }}
            date={date}
          />
          {isMilk && groupBirths && (
            <Button
              label="按时段补记"
              accessibilityLabel="选择喂养时段，可多选"
              disabled={saving}
              onPress={() => setShowSlots(true)}
            />
          )}
          <Field
            label="备注（选填）"
            value={note}
            onChangeText={setNote}
            multiline
          />
        </View>
      )}
    </>
  );

  const closeSlots = () => setShowSlots(false);
  const slotsForm = showSlots && (
    <MilkSlots
      babyId={babyId}
      birth={birth}
      groupBirths={groupBirths}
      initialDate={date}
      initialKind={kind}
      initialHour={Math.floor((minute ?? minuteOf()) / 60)}
      onSave={onSaveSlots}
      onBack={closeSlots}
    />
  );
  if (showSlots && !supplementExpanded) {
    return slotsForm;
  }

  const amountPresets = (planned: boolean) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.presetRow}
    >
      {(isMilk || planned ? [...milkPresets, 0] : milkPresets).map(value => {
        const label = value ? `${value} mL` : planned ? '不设奶量' : '不记奶量';
        const selected = exactMode
          ? exactText.trim() === (value ? String(value) : '')
          : amount === value;
        const surface = value
          ? theme.isDark
            ? theme.card
            : '#FEFFFE'
          : theme.surfaceSoft;
        const border = value || theme.isDark ? theme.line : '#9CB3A7';
        const labelColor = selected
          ? theme.green
          : value
          ? theme.ink
          : theme.muted;
        return (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => {
              setExactMode(false);
              updateAmount(value);
            }}
            style={({ pressed }) => [
              styles.preset,
              value === 0
                ? styles.unsetPreset
                : !theme.isDark && styles.presetShadow,
              {
                backgroundColor: selected ? theme.greenSoft : surface,
                borderColor: selected ? theme.green : border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Words strong size={value ? 13 : 11.5} color={labelColor}>
              {value || label}
              {!!value && (
                <Words size={10} color={selected ? theme.green : theme.muted}>
                  {' mL'}
                </Words>
              )}
            </Words>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const feedingControls = (reminderMode = false) => (
    <>
      {!reminderMode && isMilk && !!supplementTime && (
        <View style={layout.wrap}>
          <Button
            label="本次是补奶"
            compact
            pill
            selected={attachSupplement}
            onPress={() => {
              setAttachSupplement(!attachSupplement);
              if (attachSupplement) return;
              if (supplementAmount !== undefined) {
                setAmount(supplementAmount);
                setExactText(String(supplementAmount));
                setExactMode(
                  supplementAmount > MAX_ML || supplementAmount < MIN_ML,
                );
              }
              if (date === dateKey()) {
                setPrecision('minute');
                setMinute(minuteOf());
              }
            }}
          />
        </View>
      )}
      {!reminderMode &&
        groupBirths &&
        (kind === 'solid' || kind === 'water') && (
          <View style={layout.row}>
            <Button
              label="辅食"
              selected={kind === 'solid'}
              compact
              onPress={() => switchKind('solid')}
            />
            <Button
              label="饮水"
              selected={kind === 'water'}
              compact
              onPress={() => switchKind('water')}
            />
          </View>
        )}

      {!groupBirths && timeFields}

      {(isLiquid || editingReminder) && !exactMode && (
        <View
          style={[
            styles.bottleStage,
            compactFeeding && styles.compactBottleStage,
            {
              backgroundColor:
                theme.isPanda && !theme.glass ? theme.surfaceSoft : theme.cream,
              borderColor: theme.isPanda ? theme.line : theme.creamBorder,
            },
            theme.glass && glassStyles.raised,
          ]}
        >
          {theme.glass && <GlassTint tone="cream" />}
          {editingReminder && (
            <View style={[layout.row, layout.space]}>
              <Words strong size={13} color={theme.amber}>
                预计补奶量
              </Words>
              <Words size={11.5} muted>
                mL · 选填
              </Words>
            </View>
          )}
          <View style={styles.bottleMainRow}>
            <View accessibilityElementsHidden style={styles.bottleGraphic}>
              <View style={styles.bottleNipple} />
              <View
                style={[styles.bottleCollar, { backgroundColor: theme.green }]}
              />
              <View
                style={[
                  styles.bottleBody,
                  compactFeeding && styles.compactBottleBody,
                  {
                    backgroundColor: theme.card,
                    borderColor:
                      compactFeeding && !theme.isDark
                        ? '#DFBD86'
                        : theme.creamBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.bottleLiquid,
                    {
                      height: `${bottleFillPct}%`,
                      backgroundColor: theme.barMilkToday,
                    },
                  ]}
                />
                <View style={styles.bottleTicks}>
                  <View
                    style={[
                      styles.bottleTick,
                      { backgroundColor: theme.muted },
                    ]}
                  />
                  <View
                    style={[
                      styles.bottleTick,
                      styles.bottleTickLong,
                      { backgroundColor: theme.muted },
                    ]}
                  />
                  <View
                    style={[
                      styles.bottleTick,
                      { backgroundColor: theme.muted },
                    ]}
                  />
                </View>
              </View>
            </View>

            <View style={styles.stepperRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="减少 10 毫升"
                onPress={() => updateAmount(amount - STEP_ML)}
                style={({ pressed }) => [
                  styles.stepBtn,
                  compactFeeding && styles.compactStepBtn,
                  {
                    backgroundColor:
                      compactFeeding && !theme.isDark ? '#FEFFFE' : theme.card,
                    borderColor:
                      compactFeeding && !theme.isDark ? '#E4C58E' : theme.line,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                <Words strong size={14} color={theme.green}>
                  −10
                </Words>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="轻点数字精准输入奶量"
                onPress={() => {
                  setExactText(amount > 0 ? String(amount) : '');
                  setExactMode(true);
                }}
                style={styles.amountTapArea}
              >
                <View
                  style={[
                    styles.amountUnderline,
                    { borderBottomColor: theme.amberAccent },
                  ]}
                >
                  <Text style={[styles.bigNumber, { color: theme.ink }]}>
                    {amount}
                  </Text>
                  <Words muted size={14} strong>
                    {' '}
                    mL
                  </Words>
                  <Glyph name="edit" color={theme.muted} size={14} />
                </View>
                <Words muted size={10.5}>
                  轻点数字精准输入
                </Words>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="增加 10 毫升"
                onPress={() => updateAmount(amount + STEP_ML)}
                style={({ pressed }) => [
                  styles.stepBtn,
                  compactFeeding && styles.compactStepBtn,
                  {
                    backgroundColor:
                      compactFeeding && !theme.isDark ? '#FEFFFE' : theme.card,
                    borderColor:
                      compactFeeding && !theme.isDark ? '#E4C58E' : theme.line,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                <Words strong size={14} color={theme.green}>
                  +10
                </Words>
              </Pressable>
            </View>
          </View>

          <MilkVolumeSlider amount={amount} onChange={updateAmount} />
        </View>
      )}

      {(isLiquid || editingReminder) && exactMode && (
        <View
          style={[
            styles.exactCard,
            { backgroundColor: theme.card, borderColor: theme.green },
          ]}
        >
          <View style={[layout.row, layout.space]}>
            <Words strong size={14} color={theme.green}>
              精确输入奶量（mL）
            </Words>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                const parsed = Number(exactText);
                if (Number.isFinite(parsed) && parsed > 0) {
                  setAmount(clampMilk(parsed));
                }
                setExactMode(false);
              }}
            >
              <Words strong size={13} color={theme.green}>
                返回滑尺
              </Words>
            </Pressable>
          </View>
          <View style={[layout.row, layout.space]}>
            <PromptInput
              accessibilityLabel={
                editingReminder ? '预计补奶量（mL）' : '实际喝下的奶量（mL）'
              }
              keyboardType="decimal-pad"
              autoFocus
              value={exactText}
              onChangeText={val => {
                setExactText(val);
                const parsed = Number(val);
                if (Number.isFinite(parsed) && parsed > 0) {
                  setAmount(clampMilk(parsed));
                }
              }}
              placeholder="如 135"
              placeholderTextColor={theme.muted}
              style={[
                styles.exactInput,
                {
                  color: theme.ink,
                  backgroundColor: theme.surfaceSoft,
                  borderColor: theme.line,
                },
              ]}
            />
            <Button
              label="−5"
              compact
              pill
              onPress={() => updateAmount((Number(exactText) || 0) - 5)}
            />
            <Button
              label="+5"
              compact
              pill
              onPress={() => updateAmount((Number(exactText) || 0) + 5)}
            />
          </View>
        </View>
      )}

      {(editingReminder || isLiquid) && amountPresets(editingReminder)}

      {!editingReminder && kind === 'breast' && (
        <View style={layout.stack}>
          <Words size={13} strong>
            亲喂侧别（选填）
          </Words>
          <View style={layout.row}>
            {['左侧', '右侧', '双侧'].map(value => (
              <Button
                key={value}
                label={value}
                fill
                pill
                selected={side === value}
                onPress={() => setSide(side === value ? '' : value)}
              />
            ))}
          </View>
          <Words size={13} strong>
            母乳喂养时长（分钟）
          </Words>
          <View style={layout.wrap}>
            {BREAST_PRESETS.map(min => (
              <Button
                key={min}
                label={`${min} 分钟`}
                pill
                compact
                selected={breastDuration === String(min)}
                onPress={() => setBreastDuration(String(min))}
              />
            ))}
          </View>
          <Field
            label="自定义时长（分钟，选填）"
            keyboardType="decimal-pad"
            value={breastDuration}
            onChangeText={setBreastDuration}
          />
        </View>
      )}

      {!reminderMode && kind === 'solid' && (
        <View style={layout.stack}>
          <Field
            label="辅食名称"
            placeholder="如 米粉、南瓜泥"
            value={solidName}
            onChangeText={setSolidName}
          />
          <View style={layout.row}>
            <View style={layout.grow}>
              <Field
                label="份量（选填）"
                keyboardType="decimal-pad"
                value={solidAmount}
                onChangeText={setSolidAmount}
              />
            </View>
            <View style={layout.grow}>
              <Field
                label="单位（选填）"
                placeholder="如 g / 勺"
                value={solidUnit}
                onChangeText={setSolidUnit}
              />
            </View>
          </View>
        </View>
      )}

      {!reminderMode && groupBirths && timeFields}

      {!!(error || saveError) && (
        <Words size={13} strong color={theme.danger}>
          {error || saveError}
        </Words>
      )}

      {!reminderMode && !onFooterChange && regularSave}
    </>
  );

  const supplementHeader = (
    accent: string,
    soft: string,
    mode?: SupplementMode,
  ) => (
    <View style={layout.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="补奶提醒"
        accessibilityState={{ expanded: showSupplement }}
        onPress={() => setShowSupplement(open => !open)}
        style={[layout.grow, layout.row, styles.supplementLabel]}
      >
        <View style={[styles.supplementIcon, { backgroundColor: soft }]}>
          <Glyph
            name={mode === 'alarm' ? 'alarm' : 'bell'}
            size={17}
            color={accent}
          />
        </View>
        <Words strong size={14}>
          补奶提醒
        </Words>
        {!!supplementTime && (
          <View style={[styles.reminderTime, { backgroundColor: theme.cream }]}>
            <Words strong size={11.5} color={theme.amber}>
              {supplementTime}
            </Words>
          </View>
        )}
        {mode && !supplementTime && (
          <View style={[styles.reminderTime, { backgroundColor: soft }]}>
            <Words strong size={10.5} color={accent}>
              {mode === 'alarm' ? '闹钟响铃' : '通知提醒'}
            </Words>
          </View>
        )}
      </Pressable>
      <Switch
        accessibilityLabel="设置这次补奶提醒"
        value={showSupplement}
        onValueChange={setShowSupplement}
        trackColor={{
          false: theme.isDark ? theme.line : '#CBD8D1',
          true: accent,
        }}
        thumbColor="#FFFFFF"
      />
    </View>
  );

  return (
    <View style={onFooterChange ? styles.compactSupplement : layout.stack}>
      <View
        style={[
          styles.kindSegment,
          { backgroundColor: theme.surfaceSoft, borderColor: theme.line },
          theme.glass && glassStyles.raised,
        ]}
      >
        {availableKinds
          .filter(k => !groupBirths || k !== 'water')
          .map(k => {
            const combined = !!groupBirths && k === 'solid';
            const active = kind === k || (combined && kind === 'water');
            const shortLabel =
              k === 'formula'
                ? '配方奶'
                : k === 'breast'
                ? '亲喂'
                : combined
                ? '辅食/水'
                : kinds[k].label;
            return (
              <Button
                key={k}
                label={shortLabel}
                accessibilityLabel={combined ? '辅食或饮水' : kinds[k].label}
                fill={!!groupBirths}
                grow={!groupBirths}
                selected={active}
                pill
                compact
                onPress={() =>
                  switchKind(combined && kind === 'water' ? 'water' : k)
                }
              />
            );
          })}
      </View>

      {canSetSupplement &&
        renderSupplementPanel &&
        renderSupplementPanel(
          (isLiquid || editingReminder) &&
            reminderAmount > 0 &&
            Number.isFinite(reminderAmount)
            ? reminderAmount
            : undefined,
          supplementExpanded,
          supplementHeader,
          buildEvent,
        )}
      {feedingControls(supplementExpanded)}
      {showSlots && (
        <Sheet title="选择喂养时段" onClose={closeSlots} compactHeader>
          {slotsForm}
        </Sheet>
      )}
    </View>
  );
}

export function QuickDiaperGrid({
  peeToday,
  poopToday,
  groupCount,
  onPick,
  onOpenDetail,
}: {
  peeToday: number;
  poopToday: number;
  groupCount?: number;
  onPick: (diaper: Diaper) => void;
  onOpenDetail: () => void;
}) {
  const theme = useTheme();
  const tiles: {
    key: Diaper;
    label: string;
    sub: string;
    glyphs?: ('drop' | 'stool')[];
    bg: string;
    ink: string;
  }[] = [
    {
      key: 'pee',
      label: diapers.pee,
      sub: groupCount ? togetherLabel(groupCount) : `今日已记 ${peeToday} 次`,
      glyphs: ['drop'],
      bg: theme.isDark ? '#1A3042' : '#EAF5FD',
      ink: theme.isDark ? '#A7D8F8' : '#184E75',
    },
    {
      key: 'poop',
      label: diapers.poop,
      sub: groupCount ? togetherLabel(groupCount) : `今日已记 ${poopToday} 次`,
      glyphs: ['stool'],
      bg: theme.cream,
      ink: theme.amber,
    },
    {
      key: 'both',
      label: diapers.both,
      sub: '同时计入两项',
      glyphs: ['drop', 'stool'],
      bg: theme.tinted,
      ink: theme.green,
    },
    {
      key: 'unknown',
      label: diapers.unknown,
      sub: '未区分排泄',
      bg: theme.surfaceSoft,
      ink: theme.ink,
    },
  ];

  return (
    <View style={layout.stack}>
      <Words muted size={12.5}>
        点一下直接保存，保存后可撤销。
      </Words>
      <View style={styles.diaperGrid}>
        {tiles.map(tile => (
          <Pressable
            key={tile.key}
            accessibilityRole="button"
            accessibilityLabel={tile.label}
            onPress={() => onPick(tile.key)}
            style={({ pressed }) => [
              styles.diaperTile,
              {
                backgroundColor: tile.bg,
                borderColor: theme.line,
                opacity: pressed ? 0.76 : 1,
              },
            ]}
          >
            {tile.glyphs ? (
              <View style={layout.row}>
                {tile.glyphs.map(name => (
                  <Glyph key={name} name={name} color={tile.ink} size={24} />
                ))}
              </View>
            ) : (
              <DiaperGlyph color={tile.ink} size={24} />
            )}
            <Words strong size={15} color={tile.ink}>
              {tile.label}
            </Words>
            <Words muted size={11.5}>
              {tile.sub}
            </Words>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="填写换尿布详情"
        onPress={onOpenDetail}
        style={styles.unknownMilkLink}
      >
        <Words muted size={12.5}>
          需要补充备注或补录过去时间？
          <Text style={[styles.linkStrong, { color: theme.green }]}>
            {' '}
            展开详情
          </Text>
        </Words>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  supplementLabel: { minHeight: 46, gap: 8 },
  supplementIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderTime: { borderRadius: 10, paddingHorizontal: 6, paddingVertical: 3 },
  kindSegment: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
  },
  bottleStage: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 14,
  },
  compactBottleStage: { padding: 12, gap: 3 },
  compactBottleBody: { height: 52 },
  compactSupplement: { gap: 8 },
  bottleMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bottleGraphic: {
    width: 44,
    alignItems: 'center',
  },
  bottleNipple: {
    width: 14,
    height: 9,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: '#E8C28B',
  },
  bottleCollar: {
    width: 28,
    height: 8,
    borderRadius: 4,
    marginBottom: -1,
  },
  bottleBody: {
    width: 36,
    height: 66,
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  bottleLiquid: {
    width: '100%',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  bottleTicks: {
    position: 'absolute',
    left: 4,
    top: 12,
    bottom: 12,
    justifyContent: 'space-between',
  },
  bottleTick: { width: 7, height: 1.5, borderRadius: 1, opacity: 0.55 },
  bottleTickLong: { width: 11 },
  stepperRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  stepBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactStepBtn: { boxShadow: '0 2px 5px #7151201A' },
  amountTapArea: {
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  amountUnderline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    borderBottomWidth: 1.5,
    borderStyle: 'dashed',
    paddingBottom: 2,
  },
  bigNumber: { fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  sliderSection: { gap: 8 },
  sliderHit: {
    height: 32,
    justifyContent: 'center',
  },
  sliderTrack: {
    height: 10,
    borderRadius: 99,
    overflow: 'hidden',
  },
  sliderFill: {
    height: '100%',
    borderRadius: 99,
    transformOrigin: 'left center',
  },
  sliderThumb: {
    position: 'absolute',
    left: 0,
    width: 28,
    height: 28,
    marginLeft: -14,
    borderRadius: 14,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  presetRow: { flexDirection: 'row', flexGrow: 1, gap: 6, paddingVertical: 3 },
  preset: {
    flexGrow: 1,
    minHeight: 34,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetShadow: { boxShadow: '0 2px 5px #344D4815' },
  unsetPreset: { borderStyle: 'dashed' },
  exactCard: {
    borderRadius: 18,
    borderWidth: 2,
    padding: 14,
    gap: 10,
  },
  exactInput: {
    flex: 1,
    minHeight: 48,
    fontSize: 24,
    fontWeight: '800',
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 14,
  },
  unknownMilkLink: { alignItems: 'center', paddingVertical: 6 },
  linkStrong: { fontWeight: '700' },
  diaperGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  diaperTile: {
    width: '48%',
    minHeight: 96,
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
});
