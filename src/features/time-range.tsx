import { useState } from 'react';
import { View } from 'react-native';
import { formatMinute } from '../domain/records';
import { Button, layout, Words } from '../ui/components';
import { HourChoices } from './time-picker';

export function TimeRange({
  date,
  start,
  end,
  allowMultiple,
  onPick,
}: {
  date: string;
  start: number;
  end: number;
  allowMultiple: boolean;
  onPick: (hours: number[]) => void;
}) {
  const canSelectMultiple = allowMultiple && end - start > 1;
  const [multiple, setMultiple] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);

  return (
    <>
      <View style={[layout.row, layout.space]}>
        <Words strong size={14}>
          {formatMinute(start * 60)}–{formatMinute(end * 60)}
        </Words>
        {canSelectMultiple && (
          <Button
            label={multiple ? '取消多选' : '多选'}
            pill
            onPress={() => {
              setSelected([]);
              setMultiple(value => !value);
            }}
          />
        )}
      </View>
      <HourChoices
        date={date}
        start={start}
        end={end}
        initialHour={start}
        selected={selected}
        onSweep={multiple ? setSelected : undefined}
        onPick={hour => {
          if (!multiple) {
            onPick([hour]);
            return;
          }
          setSelected(value =>
            value.includes(hour)
              ? value.filter(item => item !== hour)
              : [...value, hour],
          );
        }}
      />
      {multiple && (
        <>
          <Words muted size={13}>
            {selected.length
              ? `已选 ${selected.length} 个时段`
              : '点选时段，也可在同组内滑动连选。'}
          </Words>
          <Button
            label="继续"
            tone="primary"
            disabled={!selected.length}
            onPress={() => onPick([...selected].sort((a, b) => a - b))}
          />
        </>
      )}
    </>
  );
}
