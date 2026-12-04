import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import {
  babyName,
  dateKey,
  dateTimeValid,
  diapers,
  formatMinute,
  kindAvailable,
  kinds,
  milkPresets,
  newId,
  normalizeMinute,
  offsetDate,
  parseDate,
  planEligible,
  readMinute,
  type AvatarKind,
  type Baby,
  type CareEvent,
  type Diaper,
  type Kind,
  type Measurement,
  type Plan,
  type Precision,
} from '../domain/records';
import { selectAvatarPhoto } from '../storage/local';
import { Button, Card, Field, layout, Words } from '../ui/components';
import {
  avatarLabel,
  avatarOptions,
  BabyAvatar,
  currentAvatar,
} from './baby-avatar';
import { togetherLabel } from './baby-groups';
import { CustomRecordSlots } from './custom-record-slots';
import { DateField } from './date-field';
import { recordTimeSummary, TimePicker, TimeSummary } from './time-picker';
import { useRecordSave } from './use-record-save';

type AvatarSelection = AvatarKind | { photo: string } | undefined;

export function BabyForm({
  initial,
  onSave,
  saving = false,
}: {
  initial?: Baby;
  onSave: (baby: Baby) => void;
  saving?: boolean;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [birth, setBirth] = useState(initial?.birth ?? '');
  const [sex, setSex] = useState<Baby['sex']>(initial?.sex ?? 'unknown');
  const [avatar, setAvatar] = useState<AvatarSelection>(() => {
    if (initial?.avatarPhoto) {
      return { photo: initial.avatarPhoto };
    }
    return initial ? currentAvatar(initial.avatar) : 'panda';
  });
  const [photoPending, setPhotoPending] = useState(false);
  const [error, setError] = useState('');
  const requiresName = !initial || !!initial.name?.trim();
  const displayName = nickname.trim() || name.trim() || '宝宝';
  const photo = typeof avatar === 'object' ? avatar.photo : undefined;
  const changeAvatar = (selection: AvatarSelection) => {
    setAvatar(selection);
    setError('');
  };
  const pickPhoto = async () => {
    setPhotoPending(true);
    setError('');
    try {
      const picked = await selectAvatarPhoto();
      if (picked) {
        changeAvatar({ photo: picked });
      }
    } catch {
      setError('无法读取这张照片，请换一张试试');
    } finally {
      setPhotoPending(false);
    }
  };
  const save = () => {
    if (!name.trim() && (requiresName || !nickname.trim())) {
      return setError('请填写宝宝姓名');
    }
    if (!parseDate(birth) || birth > dateKey()) {
      return setError('请输入有效的出生日期，格式如 2026-11-29');
    }
    onSave({
      id: initial?.id ?? newId(),
      name: name.trim(),
      nickname: nickname.trim(),
      birth,
      sex,
      avatar: typeof avatar === 'string' ? avatar : undefined,
      avatarPhoto: photo,
    });
  };
  return (
    <View style={layout.stack}>
      <Field
        label="姓名"
        placeholder={requiresName ? '必填' : undefined}
        value={name}
        onChangeText={setName}
        maxLength={40}
        editable={!saving}
      />
      <Field
        label="小名"
        value={nickname}
        onChangeText={setNickname}
        maxLength={30}
        editable={!saving}
      />
      <DateField label="出生日期" value={birth} change={setBirth} pastOnly disabled={saving} />
      <Words size={13} strong>
        性别
      </Words>
      <View style={layout.wrap}>
        {(['unknown', 'female', 'male'] as const).map((value, index) => (
          <Button
            key={value}
            label={['未填写', '女', '男'][index]}
            selected={sex === value}
            disabled={saving}
            onPress={() => setSex(value)}
          />
        ))}
      </View>
      <Words size={13} strong>
        头像
      </Words>
      <View style={layout.wrap}>
        <Button
          label="用小名"
          compact
          icon={<BabyAvatar sex={sex} name={displayName} />}
          selected={!avatar}
          disabled={saving || photoPending}
          onPress={() => changeAvatar(undefined)}
        />
        {avatarOptions.map(value => (
          <Button
            key={value}
            label={avatarLabel(value)}
            accessibilityLabel={`${avatarLabel(value)}头像`}
            compact
            icon={<BabyAvatar avatar={value} sex={sex} name={displayName} />}
            selected={avatar === value}
            disabled={saving || photoPending}
            onPress={() => changeAvatar(value)}
          />
        ))}
      </View>
      <View style={layout.row}>
        {photo && (
          <BabyAvatar avatarPhoto={photo} sex={sex} name={displayName} />
        )}
        <Button
          label={
            photoPending ? '正在读取照片…' : photo ? '更换照片' : '从相册选照片'
          }
          selected={!!photo}
          disabled={saving || photoPending}
          onPress={pickPhoto}
        />
      </View>
      {!!error && <Words>{error}</Words>}
      <Button
        label="保存档案"
        tone="primary"
        disabled={saving || photoPending}
        onPress={save}
      />
    </View>
  );
}

const numberOrEmpty = (text: string): number | undefined =>
  text.trim() ? Number(text) : undefined;
const isNumber = (value: number | undefined) =>
  value === undefined || (Number.isFinite(value) && value > 0);
const numericKind = (kind: Kind) =>
  ['bottle', 'formula', 'water', 'temperature', 'medicine', 'solid'].includes(
    kind,
  );
const needsTitle = (kind: Kind) =>
  ['vaccine', 'solid', 'other', 'medicine', 'observation'].includes(kind);

export interface Draft {
  date: string;
  time: string;
  precision: Precision;
  amount: string;
  title: string;
  unit: string;
  detail: string;
  note: string;
  diaper: Diaper;
  endDate: string;
  endTime: string;
  endPrecision: 'hour' | 'minute';
  duration: string;
}

export function toDraft(initial: CareEvent): Draft {
  return {
    date: initial.date,
    time: initial.minute === undefined ? '' : formatMinute(initial.minute),
    precision: initial.precision,
    amount: initial.amount?.toString() ?? '',
    title: initial.title ?? '',
    detail: initial.detail ?? '',
    unit: initial.unit ?? '',
    note: initial.note ?? '',
    diaper: initial.diaper ?? 'unknown',
    endDate: initial.endDate ?? initial.date,
    endTime:
      initial.endMinute === undefined ? '' : formatMinute(initial.endMinute),
    endPrecision:
      initial.endPrecision ??
      (initial.precision === 'hour' ? 'hour' : 'minute'),
    duration: initial.duration?.toString() ?? '',
  };
}

export function EventForm({
  birth,
  initial,
  draft,
  change,
  onSave,
  onSaveSlots,
  members,
  onSaveMembers,
  onDelete,
  onPlan,
  recent,
  hourSlot,
  hasNextSlot,
  initialHours = [],
  showDetailsInitially,
  supplement = false,
}: {
  birth: string;
  initial: CareEvent;
  draft: Draft;
  change: (value: Draft) => void;
  onSave: (value: CareEvent) => void | Promise<boolean>;
  onSaveSlots?: (events: CareEvent[]) => Promise<boolean>;
  members?: Baby[];
  onSaveMembers?: (events: CareEvent[]) => Promise<boolean>;
  onDelete?: () => void;
  onPlan?: () => void;
  recent: string[];
  hourSlot?: number;
  hasNextSlot?: boolean;
  initialHours?: number[];
  showDetailsInitially?: boolean;
  supplement?: boolean;
}) {
  const [error, setError] = useState('');
  const { submit, saving, saveError } = useRecordSave();
  const [memberValues, setMemberValues] = useState<
    Record<string, Partial<Draft>>
  >({});
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    change({ ...draft, [key]: value });
  const setTitle = (value: string) => {
    set('title', value);
    setError('');
  };
  const kind = initial.kind;
  const hasMemberValues =
    !!onSaveMembers &&
    ['temperature', 'medicine', 'vaccine', 'observation'].includes(kind);
  const milk = kind === 'formula' || kind === 'bottle';
  const [showDetails, setShowDetails] = useState(
    showDetailsInitially ||
      initial.minute === undefined ||
      initial.kind === 'sleep' ||
      initial.kind === 'vaccine',
  );
  const [showSlots, setShowSlots] = useState(initialHours.length > 1);
  const previewMinute = readMinute(draft.time);
  const buildEvent = (values: Draft, owner?: Baby): CareEvent | undefined => {
    const start =
      values.precision === 'day' ? undefined : readMinute(values.time);
    const minute =
      start === undefined
        ? undefined
        : normalizeMinute(start, values.precision);
    const fail = (message: string): undefined => {
      setError(owner ? `${babyName(owner)}：${message}` : message);
      return undefined;
    };
    if (!onDelete && !kindAvailable(kind, owner?.birth ?? birth, values.date)) {
      return fail('请选择宝宝未满 18 个月时的记录日期');
    }
    const amount = numericKind(kind) ? numberOrEmpty(values.amount) : undefined;
    if (milk && supplement && (amount === undefined || !isNumber(amount))) {
      return fail('请填写有效的奶量');
    }
    const duration = numberOrEmpty(values.duration);
    const rawEnd =
      kind === 'sleep' && values.endTime.trim()
        ? readMinute(values.endTime)
        : undefined;
    const endMinute =
      rawEnd === undefined
        ? undefined
        : normalizeMinute(rawEnd, values.endPrecision);
    if (
      !dateTimeValid(values.date, minute) ||
      (values.precision !== 'day' &&
        minute === undefined &&
        !(kind === 'sleep' && duration))
    ) {
      return fail('请选择有效的日期和时间');
    }
    if (
      !isNumber(amount) ||
      !isNumber(duration) ||
      (kind === 'temperature' && amount === undefined)
    ) {
      return fail('请填写有效的本次实测数值');
    }
    if (needsTitle(kind) && !values.title.trim()) {
      return fail(kind === 'other' ? '请填写记录标题' : '请填写这笔记录的内容');
    }
    if (kind === 'medicine' && amount !== undefined && !values.unit.trim()) {
      return fail('填写用药剂量时，请同时填写单位');
    }
    if (
      kind === 'sleep' &&
      values.endTime.trim() &&
      (endMinute === undefined ||
        !dateTimeValid(values.endDate, endMinute) ||
        minute === undefined ||
        values.endDate < values.date ||
        (values.endDate === values.date &&
          (endMinute < minute ||
            (endMinute === minute &&
              values.precision === 'minute' &&
              values.endPrecision === 'minute'))))
    ) {
      return fail('醒来时间应晚于入睡时间，跨夜时请更改醒来日期');
    }
    if (
      kind === 'sleep' &&
      !initial.running &&
      endMinute === undefined &&
      duration === undefined
    ) {
      return fail('补记睡眠时，请填写醒来时间或大约时长');
    }
    return {
      ...initial,
      ...(owner && { id: newId(), babyId: owner.id }),
      date: values.date,
      minute,
      precision: values.precision,
      amount,
      source: 'actual',
      duration,
      estimatedDuration:
        kind === 'sleep' && duration !== undefined && endMinute === undefined,
      endDate: endMinute === undefined ? undefined : values.endDate,
      endMinute,
      endPrecision: endMinute === undefined ? undefined : values.endPrecision,
      running:
        initial.running && endMinute === undefined && duration === undefined,
      diaper: kind === 'diaper' ? values.diaper : undefined,
      title: values.title.trim() || undefined,
      detail: values.detail.trim() || undefined,
      unit: values.unit.trim() || undefined,
      note: values.note.trim() || undefined,
    };
  };
  const commit = () => {
    const tooYoung = members?.find(member => draft.date < member.birth);
    if (tooYoung && parseDate(draft.date)) {
      setError(`${babyName(tooYoung)} 的记录日期不能早于出生日期`);
      return;
    }
    if (hasMemberValues && members && onSaveMembers) {
      const entries: CareEvent[] = [];
      for (const member of members) {
        const event = buildEvent(
          { ...draft, ...memberValues[member.id] },
          member,
        );
        if (!event) return;
        entries.push(event);
      }
      setError('');
      submit(() => onSaveMembers(entries));
      return;
    }
    const event = buildEvent(draft);
    if (!event) return;
    if (members) {
      setError('');
      submit(async () => (await onSave(event)) !== false);
    } else {
      onSave(event);
    }
  };
  const memberField = (
    member: Baby,
    key: 'amount' | 'title' | 'unit' | 'detail',
    label: string,
    keyboardType?: 'decimal-pad',
  ) => {
    const name = babyName(member);
    return (
      <Field
        label={`${name} · ${label}`}
        value={memberValues[member.id]?.[key] ?? ''}
        keyboardType={keyboardType}
        editable={!saving}
        onChangeText={value => {
          setError('');
          setMemberValues(previous => ({
            ...previous,
            [member.id]: { ...previous[member.id], [key]: value },
          }));
        }}
      />
    );
  };
  const titleFields = (
    <>
      {needsTitle(kind) && (
        <Field
          label={
            kind === 'vaccine'
              ? '疫苗名称'
              : kind === 'medicine'
              ? '药名'
              : kind === 'other'
              ? '记录标题'
              : kinds[kind].label
          }
          placeholder={kind === 'other' ? '如 抚触、剪指甲' : undefined}
          value={draft.title}
          onChangeText={setTitle}
        />
      )}
      {kind === 'other' && recent.length > 0 && (
        <View style={layout.wrap}>
          {recent.map(label => (
            <Button key={label} label={label} onPress={() => setTitle(label)} />
          ))}
        </View>
      )}
    </>
  );
  if (showSlots && onSaveSlots) {
    return (
      <View style={layout.stack}>
        {titleFields}
        <CustomRecordSlots
          babyId={initial.babyId}
          draft={draft}
          change={change}
          initialHours={initialHours}
          onBack={
            initialHours.length > 1 ? undefined : () => setShowSlots(false)
          }
          onSave={onSaveSlots}
        />
      </View>
    );
  }
  return (
    <View style={layout.stack}>
      {kind === 'diaper' && (
        <View style={layout.wrap}>
          {Object.entries(diapers).map(([key, label]) => (
            <Button
              key={key}
              label={label}
              selected={draft.diaper === key}
              onPress={() => set('diaper', key as Diaper)}
            />
          ))}
        </View>
      )}
      {!hasMemberValues && titleFields}
      {hasMemberValues &&
        members?.map(member => (
          <Card key={member.id} tone="tinted">
            <Words strong size={14}>
              {babyName(member)}
            </Words>
            {kind === 'temperature' &&
              memberField(member, 'amount', '实测体温（℃）', 'decimal-pad')}
            {kind === 'medicine' && (
              <>
                {memberField(member, 'title', '药名')}
                {memberField(
                  member,
                  'amount',
                  '本次剂量（选填）',
                  'decimal-pad',
                )}
                {memberField(member, 'unit', '单位（选填）')}
              </>
            )}
            {kind === 'vaccine' && (
              <>
                {memberField(member, 'title', '疫苗名称')}
                {memberField(member, 'unit', '剂次及接种机构（选填）')}
              </>
            )}
            {kind === 'observation' && memberField(member, 'title', '健康观察')}
          </Card>
        ))}
      {milk && supplement && (
        <View style={layout.wrap}>
          {milkPresets.map(amount => (
            <Button
              key={amount}
              label={`${amount} mL`}
              compact
              selected={draft.amount === String(amount)}
              onPress={() => set('amount', String(amount))}
            />
          ))}
        </View>
      )}
      {!hasMemberValues && numericKind(kind) && (
        <Field
          label={
            kind === 'temperature'
              ? '实测体温（℃）'
              : kind === 'medicine'
              ? '本次剂量（选填）'
              : kind === 'solid'
              ? '份量（选填）'
              : kind === 'water'
              ? '饮水量（mL）'
              : supplement
              ? '奶量（mL）'
              : '实际喝下的奶量（mL）'
          }
          keyboardType="decimal-pad"
          value={draft.amount}
          onChangeText={value => set('amount', value)}
        />
      )}
      {!hasMemberValues && (kind === 'medicine' || kind === 'solid') && (
        <Field
          label="单位（选填）"
          value={draft.unit}
          onChangeText={value => set('unit', value)}
        />
      )}
      {kind === 'breast' && (
        <View style={layout.wrap}>
          {['左侧', '右侧', '双侧'].map(value => (
            <Button
              key={value}
              label={value}
              selected={draft.detail === value}
              onPress={() => set('detail', draft.detail === value ? '' : value)}
            />
          ))}
        </View>
      )}
      {!hasMemberValues && kind === 'vaccine' && (
        <>
          <View style={layout.wrap}>
            {['免疫规划疫苗', '非免疫规划疫苗'].map(value => (
              <Button
                key={value}
                label={value}
                selected={draft.detail === value}
                onPress={() =>
                  set('detail', draft.detail === value ? '' : value)
                }
              />
            ))}
          </View>
          <Field
            label="剂次及接种机构（选填）"
            value={draft.unit}
            onChangeText={value => set('unit', value)}
          />
        </>
      )}
      {kind === 'sleep' && (
        <View style={layout.wrap}>
          {['小睡', '夜觉'].map(value => (
            <Button
              key={value}
              label={value}
              selected={draft.title === value}
              onPress={() => set('title', draft.title === value ? '' : value)}
            />
          ))}
        </View>
      )}
      <TimeSummary
        value={recordTimeSummary(draft.date, previewMinute, draft.precision)}
        hint={
          onSaveSlots
            ? '选择一个或多个时段'
            : showDetails
            ? '点击收起'
            : kind === 'vaccine'
            ? '点此修改日期或添加备注'
            : '点此修改时间或添加备注'
        }
        accessibilityLabel={
          onSaveSlots
            ? '选择记录时段，可多选'
            : kind === 'vaccine'
            ? '修改日期或备注'
            : '修改日期、时间或备注'
        }
        expanded={onSaveSlots ? undefined : showDetails}
        onPress={() => {
          if (onSaveSlots) {
            Keyboard.dismiss();
            setShowSlots(true);
          } else {
            setShowDetails(value => !value);
          }
        }}
      />
      {onSaveSlots && (
        <View style={layout.wrap}>
          <Button
            label={showDetails ? '收起详情' : '精确时间和备注'}
            accessibilityLabel="修改日期、时间或备注"
            expanded={showDetails}
            onPress={() => setShowDetails(value => !value)}
          />
        </View>
      )}
      {showDetails && (
        <>
          <DateField
            label="日期"
            value={draft.date}
            change={date =>
              change({
                ...draft,
                date,
                endDate:
                  kind === 'sleep' &&
                  !draft.endTime &&
                  draft.endDate === draft.date
                    ? date
                    : draft.endDate,
              })
            }
            pastOnly
          />
          {kind !== 'vaccine' && (
            <TimePicker
              label={kind === 'sleep' ? '睡着时间' : '发生时间'}
              precision={draft.precision === 'minute' ? 'minute' : 'hour'}
              value={previewMinute}
              suggested={hourSlot === undefined ? undefined : hourSlot * 60}
              date={draft.date}
              change={value =>
                set('time', value === undefined ? '' : formatMinute(value))
              }
              changePrecision={precision =>
                change({
                  ...draft,
                  precision,
                  time:
                    hourSlot === undefined
                      ? draft.time
                      : precision === 'hour'
                      ? draft.time || formatMinute(hourSlot * 60)
                      : '',
                })
              }
              allowEmpty={kind === 'sleep'}
            />
          )}
          <Field
            label="备注（选填）"
            value={draft.note}
            onChangeText={value => set('note', value)}
            multiline
          />
        </>
      )}
      {kind === 'sleep' && (
        <>
          {draft.endTime.trim() !== '' && (
            <DateField
              label="醒来日期"
              value={draft.endDate}
              change={value => set('endDate', value)}
              pastOnly
            />
          )}
          <TimePicker
            label="醒来时间（选填）"
            precision={draft.endPrecision}
            value={readMinute(draft.endTime)}
            date={draft.endDate}
            change={value =>
              set('endTime', value === undefined ? '' : formatMinute(value))
            }
            changePrecision={precision => set('endPrecision', precision)}
            allowEmpty
          />
        </>
      )}
      {(kind === 'sleep' || kind === 'breast') && (
        <Field
          label={kind === 'sleep' ? '大约时长（分钟）' : '母乳喂养时长（分钟）'}
          keyboardType="decimal-pad"
          value={draft.duration}
          onChangeText={value => set('duration', value)}
        />
      )}
      {!!(error || saveError) && <Words>{error || saveError}</Words>}
      <Button
        label={
          members
            ? togetherLabel(members.length)
            : hasNextSlot
            ? '保存并继续'
            : '保存'
        }
        tone="primary"
        disabled={saving}
        onPress={commit}
      />
      {onPlan && <Button label="设为每日自动记录" onPress={onPlan} />}
      {onDelete && <Button label="删除记录" tone="danger" onPress={onDelete} />}
    </View>
  );
}

export function MeasurementForm({
  babyId,
  initial,
  onSave,
}: {
  babyId: string;
  initial?: Measurement;
  onSave: (value: Measurement) => void;
}) {
  const [date, setDate] = useState(initial?.date ?? dateKey());
  const [weight, setWeight] = useState(initial?.weight?.toString() ?? '');
  const [height, setHeight] = useState(initial?.height?.toString() ?? '');
  const [head, setHead] = useState(initial?.head?.toString() ?? '');
  const [error, setError] = useState('');
  const save = () => {
    const parts = [weight, height, head].map(numberOrEmpty);
    if (
      !dateTimeValid(date, undefined) ||
      !parts.every(isNumber) ||
      parts.every(v => v === undefined)
    ) {
      return setError('请检查日期，并至少填一项实测数值');
    }
    onSave({
      id: initial?.id ?? newId(),
      babyId,
      date,
      weight: parts[0],
      height: parts[1],
      head: parts[2],
    });
  };
  return (
    <View style={layout.stack}>
      <DateField label="日期" value={date} change={setDate} pastOnly />
      <Field
        label="体重（kg）"
        keyboardType="decimal-pad"
        value={weight}
        onChangeText={setWeight}
      />
      <Field
        label="身长或身高（cm）"
        keyboardType="decimal-pad"
        value={height}
        onChangeText={setHeight}
      />
      <Field
        label="头围（cm）"
        keyboardType="decimal-pad"
        value={head}
        onChangeText={setHead}
      />
      {!!error && <Words>{error}</Words>}
      <Button label="保存测量" tone="primary" onPress={save} />
    </View>
  );
}

const measurementFields = [
  ['weight', '体重（kg）'],
  ['height', '身长或身高（cm）'],
  ['head', '头围（cm）'],
] as const;
type MeasurementValues = Partial<
  Record<(typeof measurementFields)[number][0], string>
>;

export function GroupMeasurementForm({
  members,
  onSave,
}: {
  members: Baby[];
  onSave: (entries: Measurement[]) => Promise<boolean>;
}) {
  const [date, setDate] = useState(dateKey);
  const [values, setValues] = useState<Record<string, MeasurementValues>>({});
  const [error, setError] = useState('');
  const { submit, saving, saveError } = useRecordSave();
  const save = () => {
    if (
      !dateTimeValid(date, undefined) ||
      members.some(member => date < member.birth)
    ) {
      setError('请选择所有分组成员出生之后的有效日期');
      return;
    }
    const entries: Measurement[] = [];
    for (const member of members) {
      const input = values[member.id] ?? {};
      const [weight, height, head] = measurementFields.map(([key]) =>
        numberOrEmpty(input[key] ?? ''),
      );
      const parts = [weight, height, head];
      if (!parts.every(isNumber) || parts.every(value => value === undefined)) {
        setError(`${babyName(member)} 请至少填写一项有效的实测数值`);
        return;
      }
      entries.push({
        id: newId(),
        babyId: member.id,
        date,
        weight,
        height,
        head,
      });
    }
    setError('');
    submit(() => onSave(entries));
  };
  return (
    <View style={layout.stack}>
      <DateField
        label="日期"
        value={date}
        change={setDate}
        pastOnly
        disabled={saving}
      />
      {members.map(member => (
        <Card key={member.id} tone="tinted">
          <Words strong size={14}>
            {babyName(member)}
          </Words>
          {measurementFields.map(([key, label]) => (
            <Field
              key={key}
              label={`${babyName(member)} · ${label}`}
              value={values[member.id]?.[key] ?? ''}
              onChangeText={value =>
                setValues(previous => ({
                  ...previous,
                  [member.id]: { ...previous[member.id], [key]: value },
                }))
              }
              keyboardType="decimal-pad"
              editable={!saving}
            />
          ))}
        </Card>
      ))}
      {!!(error || saveError) && <Words>{error || saveError}</Words>}
      <Button
        label={togetherLabel(members.length)}
        tone="primary"
        disabled={saving}
        onPress={save}
      />
    </View>
  );
}

export function PlanForm({
  babyId,
  birth,
  groupBirths,
  initial,
  recent,
  onSave,
}: {
  babyId: string;
  birth: string;
  groupBirths?: string[];
  initial?: Plan;
  recent: string[];
  onSave: (value: Plan) => void;
}) {
  const [kind, setKind] = useState<Kind>(initial?.kind ?? 'formula');
  const [minute, setMinute] = useState<number | undefined>(
    initial?.minute ?? 480,
  );
  const [precision, setPrecision] = useState<'hour' | 'minute'>(
    initial?.precision ?? 'hour',
  );
  const [name, setName] = useState(initial?.title ?? '');
  const [amount, setAmount] = useState(initial?.amount?.toString() ?? '');
  const [diaper, setDiaper] = useState<Diaper>(initial?.diaper ?? 'unknown');
  const [from, setFrom] = useState(offsetDate(dateKey(), 1));
  const [error, setError] = useState('');
  const save = () => {
    if (
      !(groupBirths ?? [birth]).every(value => kindAvailable(kind, value, from))
    ) {
      setError('请选择宝宝未满 18 个月时的开始日期，或更换喂养类型');
      return;
    }
    const numeric =
      kind === 'bottle' || kind === 'formula'
        ? numberOrEmpty(amount)
        : undefined;
    if (
      minute === undefined ||
      !parseDate(from) ||
      from < dateKey() ||
      !isNumber(numeric) ||
      ((kind === 'other' || kind === 'solid') && !name.trim())
    ) {
      setError('请检查时段、开始日期和照护内容');
      return;
    }
    onSave({
      babyId,
      id: newId(),
      kind,
      title: kind === 'other' || kind === 'solid' ? name.trim() : undefined,
      minute: normalizeMinute(minute, precision),
      from,
      precision,
      amount: numeric,
      diaper: kind === 'diaper' ? diaper : undefined,
    });
  };
  return (
    <View style={layout.stack}>
      <View style={layout.wrap}>
        {(Object.keys(kinds) as Kind[])
          .filter(
            value =>
              planEligible(value) &&
              (groupBirths ?? [birth]).every(day =>
                kindAvailable(value, day, from),
              ),
          )
          .map(value => (
            <Button
              key={value}
              label={kinds[value].label}
              selected={kind === value}
              onPress={() => setKind(value)}
            />
          ))}
      </View>
      {(kind === 'other' || kind === 'solid') && (
        <Field label="名称" value={name} onChangeText={setName} />
      )}
      {kind === 'other' && (
        <View style={layout.wrap}>
          {recent.map(value => (
            <Button key={value} label={value} onPress={() => setName(value)} />
          ))}
        </View>
      )}
      {kind === 'diaper' && (
        <View style={layout.wrap}>
          {Object.entries(diapers).map(([value, label]) => (
            <Button
              key={value}
              label={label}
              selected={diaper === value}
              onPress={() => setDiaper(value as Diaper)}
            />
          ))}
        </View>
      )}
      {(kind === 'bottle' || kind === 'formula') && (
        <Field
          label="计划奶量（mL，选填）"
          keyboardType="decimal-pad"
          value={amount}
          onChangeText={setAmount}
        />
      )}
      <DateField label="开始日期" value={from} change={setFrom} />
      <TimePicker
        label="每日时间"
        precision={precision}
        value={minute}
        change={setMinute}
        changePrecision={setPrecision}
      />
      {!!error && <Words>{error}</Words>}
      <Button
        label={
          groupBirths
            ? `为 ${groupBirths.length} 位保存每日计划`
            : '保存每日计划'
        }
        tone="primary"
        onPress={save}
      />
    </View>
  );
}
