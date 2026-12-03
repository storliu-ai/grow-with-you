import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import {
  dateKey,
  dateTimeValid,
  kindAvailable,
  kinds,
  milkPresets,
  newId,
  timeLabel,
  type CareEvent,
  type Kind,
} from '../domain/records';
import { Button, Card, Field, layout, useTheme, Words } from '../ui/components';
import { DateField } from './date-field';
import { HourChoices } from './time-picker';
import { useRecordSave } from './use-record-save';
import { togetherLabel } from './baby-groups';

export type MilkKind = Extract<Kind, 'formula' | 'bottle'>;

export const isMilkKind = (kind: Kind): kind is MilkKind =>
  kind === 'formula' || kind === 'bottle';

const readAmount = (value: string) =>
  value.trim() ? Number(value) : undefined;
const validAmount = (value: number | undefined) =>
  value === undefined || (Number.isFinite(value) && value > 0);

function MilkPresets({
  value,
  onPick,
  disabled,
}: {
  value?: string;
  onPick: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <View style={layout.wrap}>
      {milkPresets.map(amount => (
        <Button
          key={amount}
          label={`${amount} mL`}
          compact
          selected={value === String(amount)}
          disabled={disabled}
          onPress={() => onPick(String(amount))}
        />
      ))}
    </View>
  );
}

export function MilkSlots({
  babyId,
  birth,
  groupBirths,
  initialDate,
  initialKind,
  initialHour,
  fixedHours,
  onBack,
  onDetails,
  onSave,
}: {
  babyId: string;
  birth: string;
  groupBirths?: string[];
  initialDate: string;
  initialKind?: Kind;
  initialHour?: number;
  fixedHours?: number[];
  onBack?: () => void;
  onDetails?: (amount: string) => void;
  onSave: (events: CareEvent[]) => Promise<boolean>;
}) {
  const theme = useTheme();
  const { submit, saving, saveError } = useRecordSave();
  const [date, setDate] = useState(initialDate);
  const [dateText, setDateText] = useState(initialDate);
  const [chosenKind, setChosenKind] = useState(initialKind);
  const [amounts, setAmounts] = useState<Record<number, string>>(() =>
    Object.fromEntries((fixedHours ?? []).map(hour => [hour, ''])),
  );
  const [error, setError] = useState('');
  const hours = Object.keys(amounts)
    .map(Number)
    .sort((a, b) => a - b);
  const canUseBottle = (groupBirths ?? [birth]).every(value =>
    kindAvailable('bottle', value, date),
  );
  const kind = chosenKind === 'bottle' && canUseBottle ? 'bottle' : 'formula';
  const beforeGroupBirth =
    dateTimeValid(dateText, undefined) &&
    groupBirths?.some(memberBirth => dateText < memberBirth);
  const validDate = dateTimeValid(dateText, undefined) && !beforeGroupBirth;
  const proposedHour =
    date === initialDate && initialHour !== undefined
      ? initialHour
      : date === dateKey()
      ? new Date().getHours()
      : 8;
  const changeDate = (value: string) => {
    if (saving) {
      return;
    }
    setDateText(value);
    if (value !== date && dateTimeValid(value, undefined)) {
      setDate(value);
      setAmounts({});
      setError('');
    }
  };
  const toggleHour = (hour: number) => {
    if (saving) {
      return;
    }
    setError('');
    setAmounts(previous => {
      const next = { ...previous };
      if (hour in next) {
        delete next[hour];
      } else {
        next[hour] = '';
      }
      return next;
    });
  };
  const save = () => {
    if (!validDate || !hours.length) {
      return;
    }
    const events: CareEvent[] = [];
    for (const hour of hours) {
      const minute = hour * 60;
      const amount = readAmount(amounts[hour]);
      const range = timeLabel(minute, 'hour');
      if (!dateTimeValid(date, minute)) {
        return setError(`${range} 尚未发生，请重新选择`);
      }
      if (!validAmount(amount)) {
        return setError(`请检查 ${range} 的奶量`);
      }
      events.push({
        id: newId(),
        babyId,
        date,
        minute,
        precision: 'hour',
        kind,
        amount,
        source: 'actual',
      });
    }
    setError('');
    submit(() => onSave(events));
  };
  const sharedAmount =
    hours.length && hours.every(hour => amounts[hour] === amounts[hours[0]])
      ? amounts[hours[0]]
      : undefined;

  return (
    <View style={layout.stack}>
      {!fixedHours && (
        <>
          <DateField
            label="喂养日期"
            value={dateText}
            change={changeDate}
            pastOnly
            disabled={saving}
          />
          {validDate && (
            <>
              <Words strong size={14}>
                选择时段
              </Words>
              <HourChoices
                key={date}
                date={date}
                initialHour={proposedHour}
                selected={hours}
                onPick={toggleHour}
              />
            </>
          )}
        </>
      )}

      {validDate && (fixedHours || hours.length > 0) && (
        <>
          {!fixedHours && (
            <View style={layout.wrap}>
              <Button
                label="配方奶"
                selected={kind === 'formula'}
                disabled={saving}
                onPress={() => setChosenKind('formula')}
              />
              {canUseBottle && (
                <Button
                  label="瓶装母乳"
                  selected={kind === 'bottle'}
                  disabled={saving}
                  onPress={() => setChosenKind('bottle')}
                />
              )}
            </View>
          )}
          <Card tone="tinted">
            <Words size={13} strong>
              {hours.length > 1 ? '统一填写奶量' : '常用奶量'}
            </Words>
            <MilkPresets
              value={sharedAmount}
              disabled={saving}
              onPick={value => {
                setAmounts(
                  Object.fromEntries(hours.map(hour => [hour, value])),
                );
                setError('');
              }}
            />
          </Card>
          <Words muted size={13}>
            已选 {hours.length} 个时段 · 奶量（mL）
          </Words>
          {hours.map(hour => {
            const range = timeLabel(hour * 60, 'hour');
            return (
              <View key={hour} style={[layout.row, layout.space]}>
                <Words strong>{range}</Words>
                <View style={layout.grow}>
                  <Field
                    label={`${range} 奶量（mL）`}
                    hideLabel
                    placeholder="未记"
                    keyboardType="decimal-pad"
                    editable={!saving}
                    value={amounts[hour]}
                    onChangeText={value => {
                      setAmounts(previous => ({ ...previous, [hour]: value }));
                      setError('');
                    }}
                  />
                </View>
              </View>
            );
          })}
          {!!(error || saveError) && (
            <Words size={13} color={theme.danger}>
              {error || saveError}
            </Words>
          )}
        </>
      )}
      {!!beforeGroupBirth && (
        <Words size={13} color={theme.danger}>
          记录日期不能早于组内宝宝的出生日期
        </Words>
      )}
      <Button
        label={
          groupBirths
            ? `${togetherLabel(groupBirths.length)}${
                hours.length ? ` · 各 ${hours.length} 笔` : ''
              }`
            : hours.length > 0
            ? `保存 ${hours.length} 笔`
            : '保存记录'
        }
        tone="primary"
        disabled={saving || !validDate || !hours.length}
        onPress={save}
      />
      {onBack && <Button label="返回单笔" disabled={saving} onPress={onBack} />}
      {onDetails && (
        <Button
          label="填写具体时间和备注"
          disabled={saving}
          onPress={() => onDetails(amounts[hours[0]])}
        />
      )}
    </View>
  );
}

export function MilkRecords({
  initialDate,
  entries,
  renderRecord,
}: {
  initialDate: string;
  entries: CareEvent[];
  renderRecord: (event: CareEvent) => ReactNode;
}) {
  const [date, setDate] = useState(initialDate);
  const validDate = dateTimeValid(date, undefined);
  const visible = entries.filter(
    event => event.date === date && isMilkKind(event.kind),
  );
  return (
    <View style={layout.stack}>
      <DateField label="喂养日期" value={date} change={setDate} pastOnly />
      {validDate &&
        (visible.length ? (
          <>
            <Words strong size={14}>
              共 {visible.length} 笔
            </Words>
            {visible.map(renderRecord)}
          </>
        ) : (
          <Words muted>这天没有瓶喂记录</Words>
        ))}
    </View>
  );
}

export function MilkAmountForm({
  event,
  onSave,
  onDetails,
}: {
  event: CareEvent;
  onSave: (event: CareEvent) => Promise<boolean>;
  onDetails: (amount: string) => void;
}) {
  const theme = useTheme();
  const { submit, saving, saveError } = useRecordSave();
  const [text, setText] = useState(event.amount?.toString() ?? '');
  const [error, setError] = useState('');
  const planned = event.source === 'plan';
  const change = (value: string) => {
    setText(value);
    setError('');
  };
  const save = () => {
    const amount = readAmount(text);
    if (!validAmount(amount) || (planned && amount === undefined)) {
      return setError('请填写有效的奶量');
    }
    setError('');
    submit(() => onSave({ ...event, amount, source: 'actual' }));
  };
  return (
    <View style={layout.stack}>
      <Words muted>
        {kinds[event.kind].label}
        {planned && event.planAmount !== undefined
          ? ` · 计划 ${event.planAmount} mL`
          : ''}
      </Words>
      <Field
        label="实际喝下的奶量（mL）"
        placeholder="未记"
        keyboardType="decimal-pad"
        editable={!saving}
        value={text}
        onChangeText={change}
      />
      <MilkPresets value={text} onPick={change} disabled={saving} />
      {!!(error || saveError) && (
        <Words size={13} color={theme.danger}>
          {error || saveError}
        </Words>
      )}
      <Button label="保存" tone="primary" disabled={saving} onPress={save} />
      <Button
        label="时间、备注和删除"
        disabled={saving}
        onPress={() => onDetails(text)}
      />
    </View>
  );
}
