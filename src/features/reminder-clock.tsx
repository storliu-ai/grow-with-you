import { StyleSheet, View } from 'react-native';
import { formatMinute, readMinute } from '../domain/records';
import { layout, PromptInput, useTheme, Words } from '../ui/components';

export type ClockFields = { hour: string; minute: string };

export function clockFields(value?: number): ClockFields {
  const [hour = '', minute = ''] =
    value === undefined ? [] : formatMinute(value).split(':');
  return { hour, minute };
}

export function clockMinute(value: ClockFields): number | undefined {
  if (!value.hour || !value.minute) return undefined;
  return readMinute(
    `${value.hour.padStart(2, '0')}:${value.minute.padStart(2, '0')}`,
  );
}

export function ReminderClock({
  label,
  value,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: ClockFields;
  onChange: (next: ClockFields) => void;
  hideLabel?: boolean;
}) {
  const theme = useTheme();
  const minute = clockMinute(value);
  const invalid = !!(value.hour || value.minute) && minute === undefined;
  return (
    <View style={styles.clock}>
      {!hideLabel && (
        <Words strong size={13}>
          {label}
        </Words>
      )}
      <View style={layout.row}>
        {(['hour', 'minute'] as const).map((part, index) => (
          <View key={part} style={layout.row}>
            {index > 0 && (
              <Words strong color={theme.muted}>
                :
              </Words>
            )}
            <PromptInput
              accessibilityLabel={`${label} ${
                part === 'hour' ? '小时' : '分钟'
              }`}
              placeholder={part === 'hour' ? '时' : '分'}
              placeholderTextColor={theme.muted}
              keyboardType="number-pad"
              maxLength={2}
              selectTextOnFocus
              value={value[part]}
              onChangeText={text =>
                onChange({ ...value, [part]: text.replace(/[^0-9]/g, '') })
              }
              style={[
                styles.input,
                {
                  color: theme.ink,
                  backgroundColor: theme.surfaceSoft,
                  borderColor: invalid ? theme.danger : theme.line,
                },
              ]}
            />
          </View>
        ))}
        <Words muted size={12}>
          24 小时制
        </Words>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clock: { gap: 6 },
  input: {
    minHeight: 44,
    width: 55,
    borderWidth: 1,
    borderRadius: 12,
    textAlign: 'center',
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
});
