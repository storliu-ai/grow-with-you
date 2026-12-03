import { useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  dateKey,
  formatMinute,
  minuteOf,
  normalizeMinute,
  timeLabel,
  type Precision,
} from '../domain/records';
import { selectTime } from '../storage/local';
import { Button, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import { useNotice } from '../ui/notice';

const dayParts = ['凌晨', '上午', '下午', '晚上'];
const hoursPerPart = 6;
const columns = 3;
const hourRowHeight = 50;

type HourTouch = {
  hour: number;
  pageX: number;
  pageY: number;
  x: number;
  y: number;
  selected: number[];
};

export function HourChoices({
  date,
  initialHour,
  selected,
  onPick,
  start = 0,
  end = 24,
  onSweep,
}: {
  date?: string;
  initialHour: number;
  selected: number[];
  onPick: (hour: number) => void;
  start?: number;
  end?: number;
  onSweep?: (hours: number[]) => void;
}) {
  const theme = useTheme();
  const [part, setPart] = useState(Math.floor(initialHour / hoursPerPart));
  const limit =
    date === dateKey() ? Math.min(end, new Date().getHours() + 1) : end;
  const firstPart = Math.floor(start / hoursPerPart);
  const lastPart = Math.floor((limit - 1) / hoursPerPart);
  const activePart = Math.max(firstPart, Math.min(part, lastPart));
  const groupStart = Math.max(start, activePart * hoursPerPart);
  const groupEnd = Math.min(limit, (activePart + 1) * hoursPerPart);
  const width = useRef(0);
  const touch = useRef<HourTouch | null>(null);
  const pan = useMemo(() => {
    const sweep = (pageX: number, pageY: number) => {
      const from = touch.current;
      if (!onSweep || !width.current || !from) {
        return;
      }
      const column = Math.max(
        0,
        Math.min(
          columns - 1,
          Math.floor((from.x + pageX - from.pageX) / (width.current / columns)),
        ),
      );
      const row = Math.max(
        0,
        Math.floor((from.y + pageY - from.pageY) / hourRowHeight),
      );
      const hour = Math.min(groupEnd - 1, groupStart + row * columns + column);
      const first = Math.min(from.hour, hour);
      const count = Math.abs(from.hour - hour) + 1;
      const swept = Array.from({ length: count }, (_, index) => first + index);
      onSweep([...new Set([...from.selected, ...swept])]);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        !!onSweep &&
        !!touch.current &&
        gesture.numberActiveTouches === 1 &&
        Math.hypot(gesture.dx, gesture.dy) > 7,
      onPanResponderGrant: event =>
        sweep(event.nativeEvent.pageX, event.nativeEvent.pageY),
      onPanResponderMove: (_, gesture) => sweep(gesture.moveX, gesture.moveY),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: () => {
        touch.current = null;
      },
      onPanResponderTerminate: () => {
        touch.current = null;
      },
    });
  }, [groupEnd, groupStart, onSweep]);

  return (
    <View style={layout.stack}>
      <View style={layout.wrap}>
        {dayParts.map((label, index) => {
          const enabled = index >= firstPart && index <= lastPart;
          return (
            <Button
              key={label}
              label={label}
              compact
              selected={enabled && activePart === index}
              disabled={!enabled}
              onPress={() => setPart(index)}
            />
          );
        })}
      </View>
      <View
        style={styles.hourGrid}
        onLayout={event => {
          width.current = event.nativeEvent.layout.width;
        }}
        onTouchEnd={() => {
          touch.current = null;
        }}
        {...pan.panHandlers}
      >
        {Array.from({ length: groupEnd - groupStart }, (_, index) => {
          const hour = groupStart + index;
          const chosen = selected.includes(hour);
          return (
            <Pressable
              key={hour}
              accessibilityRole="button"
              accessibilityLabel={timeLabel(hour * 60, 'hour')}
              accessibilityState={{ selected: chosen }}
              onPress={() => onPick(hour)}
              onTouchStart={
                onSweep
                  ? event => {
                      const { locationX, locationY, pageX, pageY } =
                        event.nativeEvent;
                      touch.current = {
                        hour,
                        pageX,
                        pageY,
                        x:
                          ((index % columns) * width.current) / columns +
                          locationX,
                        y:
                          Math.floor(index / columns) * hourRowHeight +
                          locationY,
                        selected,
                      };
                    }
                  : undefined
              }
              style={styles.hourCell}
            >
              <View
                pointerEvents="none"
                style={[
                  styles.hourTile,
                  {
                    backgroundColor: chosen ? theme.greenSoft : theme.card,
                    borderColor: chosen ? theme.green : theme.line,
                  },
                ]}
              >
                <Words
                  strong
                  size={14}
                  color={chosen ? theme.green : theme.ink}
                >
                  {formatMinute(hour * 60)}
                </Words>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function recordTimeSummary(
  date: string,
  minute: number | undefined,
  precision: Precision,
) {
  const day = date === dateKey() ? '今天' : date || '日期未填';
  return precision === 'day'
    ? day
    : `${day} · ${timeLabel(
        minute === undefined ? undefined : normalizeMinute(minute, precision),
        precision,
      )}`;
}

export function TimeSummary({
  value,
  hint,
  accessibilityLabel,
  expanded,
  disabled = false,
  onPress,
}: {
  value: string;
  hint: string;
  accessibilityLabel: string;
  expanded?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.summary,
        {
          backgroundColor: theme.surfaceSoft,
          borderColor: theme.line,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <Glyph name="clock" color={theme.muted} size={18} />
      <View style={layout.grow}>
        <Words strong size={13.5}>
          {value}
        </Words>
        <Words muted size={11.5}>
          {hint}
        </Words>
      </View>
      <Words muted size={16}>
        {expanded ? '▴' : '›'}
      </Words>
    </Pressable>
  );
}

type TimePrecision = 'hour' | 'minute';

export function TimePicker({
  label,
  precision,
  value,
  change,
  changePrecision,
  allowEmpty = false,
  suggested,
  date,
}: {
  label: string;
  precision: TimePrecision;
  value?: number;
  change: (value: number | undefined) => void;
  changePrecision?: (value: TimePrecision) => void;
  allowEmpty?: boolean;
  suggested?: number;
  date?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const showNotice = useNotice();
  const hourMode = precision === 'hour';
  const currentHour = value === undefined ? undefined : Math.floor(value / 60);
  const time =
    value === undefined
      ? undefined
      : timeLabel(normalizeMinute(value, precision), precision);
  const buttonLabel = time
    ? `${hourMode ? '时段' : '时间'} ${time}`
    : hourMode
    ? '选择时间段'
    : '选择时间';
  return (
    <View style={layout.stack}>
      <Words strong size={13}>
        {label}
      </Words>
      {changePrecision && (
        <View style={layout.wrap}>
          {(['hour', 'minute'] as const).map(mode => {
            const name = mode === 'hour' ? '按小时' : '按分钟';
            return (
              <Button
                key={mode}
                label={name}
                accessibilityLabel={`${label}，${name}`}
                pill
                selected={mode === precision}
                onPress={() => {
                  if (mode !== precision) {
                    setExpanded(false);
                    changePrecision(mode);
                  }
                }}
              />
            );
          })}
        </View>
      )}
      <View style={layout.wrap}>
        <Button
          label={buttonLabel}
          accessibilityLabel={
            time ? `${label} ${time}` : `${label}，${buttonLabel}`
          }
          expanded={hourMode ? expanded : undefined}
          selected={expanded && hourMode}
          onPress={() => {
            Keyboard.dismiss();
            if (hourMode) {
              setExpanded(open => !open);
              return;
            }
            selectTime(value ?? suggested ?? minuteOf())
              .then(picked => {
                if (picked !== null) {
                  change(picked);
                }
              })
              .catch(() => showNotice('无法打开时间选择器'));
          }}
        />
        {allowEmpty && value !== undefined && (
          <Button label="清除时间" onPress={() => change(undefined)} />
        )}
      </View>
      {expanded && hourMode && (
        <HourChoices
          key={date}
          date={date}
          initialHour={
            currentHour ?? Math.floor((suggested ?? minuteOf()) / 60)
          }
          selected={currentHour === undefined ? [] : [currentHour]}
          onPick={hour => {
            change(hour * 60);
            setExpanded(false);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hourGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  hourCell: { height: hourRowHeight, width: '33.333%', padding: 3 },
  hourTile: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    borderWidth: 1,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 15,
    borderWidth: 1,
    gap: 10,
  },
});
