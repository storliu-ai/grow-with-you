import { useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { dateKey, parseDate } from '../domain/records';
import { Button, Field, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import { DateCalendar } from './date-calendar';

export function DateField({
  label,
  value,
  change,
  pastOnly = false,
  optional = false,
  disabled = false,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  pastOnly?: boolean;
  optional?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const [calendarOpen, setCalendarOpen] = useState(false);
  const today = dateKey();
  const parsed = parseDate(value);
  const future = pastOnly && value > today;
  const error =
    !parsed && value
      ? '请输入有效日期，格式为 YYYY-MM-DD'
      : future
      ? '请选择今天或更早的日期'
      : undefined;
  return (
    <View style={styles.field}>
      <Words size={13} strong>
        {label}
        {optional ? '（选填）' : ''}
      </Words>
      <View style={layout.row}>
        <View style={layout.grow}>
          <Field
            label={label}
            hideLabel
            value={value}
            onChangeText={change}
            placeholder="YYYY-MM-DD"
            maxLength={10}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="done"
            editable={!disabled}
          />
        </View>
        <Button
          label=""
          accessibilityLabel={`选择${label}`}
          icon={<Glyph name="calendar" color={theme.green} />}
          iconPosition="leading"
          disabled={disabled}
          onPress={() => {
            Keyboard.dismiss();
            setCalendarOpen(true);
          }}
        />
      </View>
      {!!error && (
        <Words
          size={12}
          color={value.length === 10 ? theme.danger : theme.muted}
        >
          {error}
        </Words>
      )}
      {calendarOpen && !disabled && (
        <DateCalendar
          title={`选择${label}`}
          selected={parsed && !future ? value : today}
          today={today}
          minDate="1000-01-01"
          maxDate={pastOnly ? today : '9999-12-31'}
          todayLabel="选今天"
          onSelect={date => {
            setCalendarOpen(false);
            change(date);
          }}
          onClose={() => setCalendarOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ field: { gap: 6 } });
