import { useState } from 'react';
import { View } from 'react-native';
import {
  dateKey,
  dateTimeValid,
  minuteOf,
  newId,
  readMinute,
  timeLabel,
  type CareEvent,
} from '../domain/records';
import { Button, Field, layout, useTheme, Words } from '../ui/components';
import { DateField } from './date-field';
import type { Draft } from './forms';
import { HourChoices } from './time-picker';
import { useRecordSave } from './use-record-save';

export function CustomRecordSlots({
  babyId,
  draft,
  change,
  initialHours,
  onBack,
  onSave,
}: {
  babyId: string;
  draft: Draft;
  change: (draft: Draft) => void;
  initialHours: number[];
  onBack?: () => void;
  onSave: (events: CareEvent[]) => Promise<boolean>;
}) {
  const theme = useTheme();
  const { submit, saving, saveError } = useRecordSave();
  const [selection, setSelection] = useState({
    date: draft.date,
    hours: initialHours,
  });
  const [error, setError] = useState('');
  const [missingTitle, setMissingTitle] = useState(false);
  const validDate = dateTimeValid(draft.date, undefined);
  const hours = selection.hours;
  const initialHour = Math.floor(
    (readMinute(draft.time) ?? (draft.date === dateKey() ? minuteOf() : 480)) /
      60,
  );
  const title = draft.title.trim();
  const toggleHour = (hour: number) => {
    if (saving) {
      return;
    }
    setError('');
    setSelection(previous => ({
      ...previous,
      hours: previous.hours.includes(hour)
        ? previous.hours.filter(item => item !== hour)
        : [...previous.hours, hour].sort((a, b) => a - b),
    }));
  };
  const save = () => {
    if (!validDate || !hours.length) {
      return;
    }
    if (!title) {
      setMissingTitle(true);
      return;
    }
    setMissingTitle(false);
    if (hours.some(hour => !dateTimeValid(draft.date, hour * 60))) {
      setError('请重新选择已发生的时段');
      return;
    }
    setError('');
    const events = hours.map<CareEvent>(hour => ({
      id: newId(),
      babyId,
      kind: 'other',
      date: draft.date,
      minute: hour * 60,
      precision: 'hour',
      source: 'actual',
      title,
      note: draft.note.trim() || undefined,
    }));
    submit(() => onSave(events));
  };
  const message =
    missingTitle && !title ? '请填写记录标题' : error || saveError;

  return (
    <View style={layout.stack}>
      <DateField
        label="日期"
        value={draft.date}
        pastOnly
        disabled={saving}
        change={date => {
          if (saving) {
            return;
          }
          if (dateTimeValid(date, undefined) && date !== selection.date) {
            setSelection({ date, hours: [] });
          }
          change({ ...draft, date });
          setError('');
        }}
      />
      {validDate && (
        <>
          <Words size={14} strong>
            选择时段
          </Words>
          <HourChoices
            key={draft.date}
            date={draft.date}
            initialHour={initialHour}
            selected={hours}
            onPick={toggleHour}
          />
          {hours.length > 0 && (
            <View style={layout.stack}>
              <Words size={13} strong>
                已选 {hours.length} 个时段
              </Words>
              <Words muted size={13}>
                {hours.map(hour => timeLabel(hour * 60, 'hour')).join(' · ')}
              </Words>
            </View>
          )}
        </>
      )}
      <Field
        label="备注（选填）"
        value={draft.note}
        editable={!saving}
        onChangeText={note => change({ ...draft, note })}
        multiline
      />
      {!!message && (
        <Words size={13} color={theme.danger}>
          {message}
        </Words>
      )}
      <Button
        label={
          hours.length && validDate ? `保存 ${hours.length} 笔` : '保存记录'
        }
        tone="primary"
        disabled={saving || !validDate || !hours.length}
        onPress={save}
      />
      {onBack && <Button label="返回单笔" disabled={saving} onPress={onBack} />}
    </View>
  );
}
