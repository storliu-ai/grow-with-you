import { useState } from 'react';
import {
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  babyName,
  formatMinute,
  newId,
  offsetDate,
  parseDate,
  type Baby,
  type Reminder,
} from '../domain/records';
import { addReminderToCalendar } from '../storage/local';
import {
  checklistSources,
  checklistTemplate,
  recommendationTag,
  type ChecklistTemplate,
  type RecommendationTag,
} from '../domain/child-checklist';
import { Button, Card, Field, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import { useNotice } from '../ui/notice';
import { BabyAvatar } from './baby-avatar';
import { GroupAvatars } from './baby-groups';
import { DateField } from './date-field';
import { dateHeading } from './overview';
import { ReminderTag } from './reminder-tag';
import { BabyChoice } from './baby-choice';
import { clockFields, clockMinute, ReminderClock } from './reminder-clock';

const presetTags = new Map<string, RecommendationTag>([
  ['疫苗接种', '疫苗'],
  ['少儿医保参保或续费', '医保'],
  ['社保卡申领', '证件'],
  ['育儿补贴申领', '补贴'],
  ['儿童体检', '儿保'],
  ['一起洗澡', '日常照护'],
  ['出门带小零食', '日常照护'],
]);
const templates = [...presetTags.keys()];
const leadDays = [1, 3, 7, 0];
const defaultReminderMinute = 9 * 60;
const leadLabel = (days: number) =>
  days === 0 ? '到期当天' : `提前 ${days} 天`;

const statusLabels = {
  overdue: '已逾期',
  today: '今天到期',
  upcoming: '待办',
  unscheduled: '待安排',
  completed: '已完成',
};
type ReminderStatus = keyof typeof statusLabels;
export type ReminderEntry = {
  item: Reminder;
  status: ReminderStatus;
  assignments: Reminder[];
};
export type ReminderGroups = Record<ReminderStatus, ReminderEntry[]>;

export function groupReminders(
  reminders: Reminder[],
  today: string,
): ReminderGroups {
  const groups: ReminderGroups = {
    overdue: [],
    today: [],
    upcoming: [],
    unscheduled: [],
    completed: [],
  };
  const tasks = new Map<string, Reminder[]>();
  for (const reminder of reminders) {
    const key = reminder.batchId ?? reminder.id;
    const assignments = tasks.get(key);
    if (assignments) assignments.push(reminder);
    else tasks.set(key, [reminder]);
  }
  for (const assignments of tasks.values()) {
    const item =
      assignments.find(reminder => !reminder.completed) ?? assignments[0];
    const status = item.completed
      ? 'completed'
      : !item.date
      ? 'unscheduled'
      : item.date < today
      ? 'overdue'
      : item.date === today
      ? 'today'
      : 'upcoming';
    groups[status].push({ item, status, assignments });
  }
  return groups;
}

function StatusBadge({
  status,
  label = statusLabels[status],
}: {
  status: ReminderStatus;
  label?: string;
}) {
  const theme = useTheme();
  const [color, backgroundColor] = {
    overdue: [theme.danger, theme.dangerTint],
    today: [theme.amber, theme.cream],
    upcoming: [theme.green, theme.greenSoft],
    unscheduled: [theme.muted, theme.surfaceSoft],
    completed: [theme.muted, theme.surfaceSoft],
  }[status];
  return (
    <View
      style={[styles.badge, { backgroundColor, borderColor: `${color}45` }]}
    >
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

function DueCounts({ groups }: { groups: ReminderGroups }) {
  return (
    <View style={layout.wrap} accessibilityLiveRegion="polite">
      {groups.overdue.length > 0 && (
        <StatusBadge
          status="overdue"
          label={`已逾期 ${groups.overdue.length} 项`}
        />
      )}
      {groups.today.length > 0 && (
        <StatusBadge
          status="today"
          label={`今天到期 ${groups.today.length} 项`}
        />
      )}
    </View>
  );
}

export function TodayReminders({
  groups,
  babies,
  today,
  onOpen,
  onManage,
  groupScope = false,
}: {
  groups: ReminderGroups;
  babies: ReadonlyMap<string, Baby>;
  today: string;
  onOpen: (reminder: Reminder) => void;
  onManage: () => void;
  groupScope?: boolean;
}) {
  const theme = useTheme();
  const showNotice = useNotice();
  const due = [
    ...groups.overdue.slice(0, groups.today.length ? 1 : 2),
    ...groups.today,
  ].slice(0, 2);
  const shown = new Set<string>();
  const multiple = babies.size > 1;
  const candidates = multiple
    ? [
        ...groups.overdue,
        ...groups.today,
        ...groups.upcoming,
        ...groups.unscheduled,
      ].filter(({ assignments, status }) => {
        const ids = assignments
          .filter(assignment => !assignment.completed)
          .map(assignment => assignment.babyId);
        const sharedDue =
          assignments.length > 1 &&
          (status === 'today' || status === 'overdue');
        if (!sharedDue && ids.every(id => shown.has(id))) return false;
        ids.forEach(id => shown.add(id));
        return true;
      })
    : due.length
    ? due
    : [...groups.upcoming, ...groups.unscheduled].slice(0, 1);
  const preview = groupScope ? candidates.slice(0, 1) : candidates;
  const hasDue = groups.overdue.length > 0 || groups.today.length > 0;
  const overdue = groups.overdue.length > 0;
  const manageLabel = preview.length ? '全部待办' : '设置提醒';
  return (
    <Card
      tone={hasDue ? 'cream' : 'card'}
      glassTone="cream"
      style={[styles.homeCard, overdue && { borderColor: theme.danger }]}
    >
      <View style={[layout.row, layout.space, styles.homeHeader]}>
        <View style={styles.homeTitle}>
          <View style={styles.homeTitleLabel}>
            <Glyph
              name="bell"
              color={hasDue ? theme.amber : theme.green}
              size={17}
            />
            <Words heading strong size={16}>
              {groupScope ? '组内待办' : '宝宝待办'}
            </Words>
          </View>
          {hasDue && <DueCounts groups={groups} />}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={manageLabel}
          onPress={onManage}
          style={({ pressed }) => [
            styles.manageLink,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <Words strong size={13} color={theme.green}>
            {manageLabel} ›
          </Words>
        </Pressable>
      </View>
      {preview.length ? (
        <View
          style={[
            styles.previewList,
            { backgroundColor: hasDue ? theme.card : theme.surfaceSoft },
          ]}
        >
          {preview.map(({ item, status, assignments }, index) => {
            const participants = assignments.flatMap(assignment => {
              const profile = babies.get(assignment.babyId);
              return profile ? [profile] : [];
            });
            const names = participants.map(babyName);
            const profile = participants[0];
            const overflow = participants.length > 3;
            const date = item.date
              ? item.date.slice(0, 4) === today.slice(0, 4)
                ? dateHeading(item.date)
                : item.date
              : checklistTemplate(item.templateKey)?.when ?? '待安排日期';
            const time =
              item.minute === undefined ? '' : formatMinute(item.minute);
            const scheduled = time ? `${date} ${time}` : date;
            const urgent = status === 'overdue' || status === 'today';
            const owners = overflow
              ? `${participants.length} 位宝宝`
              : names.join('、');
            return (
              <View
                key={item.batchId ?? item.id}
                style={[
                  styles.preview,
                  index > 0 && styles.previewDivider,
                  { borderColor: theme.line },
                ]}
              >
                {participants.length > 1 ? (
                  <GroupAvatars
                    members={participants}
                    size={28}
                    maxVisible={overflow ? 1 : 3}
                    onOverflow={
                      overflow
                        ? () =>
                            showNotice(
                              `参与宝宝 · 共 ${participants.length} 位`,
                              names.join('、'),
                            )
                        : undefined
                    }
                  />
                ) : multiple && profile ? (
                  <BabyAvatar
                    avatar={profile.avatar}
                    avatarPhoto={profile.avatarPhoto}
                    sex={profile.sex}
                    name={babyName(profile)}
                    size={32}
                  />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[
                    names.join('，'),
                    item.title,
                    scheduled,
                    urgent && statusLabels[status],
                  ]
                    .filter(Boolean)
                    .join('，')}
                  onPress={() => onOpen(item)}
                  style={({ pressed }) => [
                    styles.previewDetails,
                    { opacity: pressed ? 0.72 : 1 },
                  ]}
                >
                  <View style={layout.grow}>
                    <Words strong size={14} numberOfLines={2}>
                      {item.title}
                    </Words>
                    <Words muted size={12}>
                      {multiple && owners
                        ? `${owners} · ${scheduled}`
                        : scheduled}
                    </Words>
                  </View>
                  {urgent && <StatusBadge status={status} />}
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <Words muted size={13}>
          暂无待办
        </Words>
      )}
    </Card>
  );
}

export function ReminderList({
  entries,
  babies,
  assignmentsByBatch,
  onOpen,
  selected,
  onSelect,
  onComplete,
  restoring,
  saving,
}: {
  entries: ReminderEntry[];
  babies: ReadonlyMap<string, Baby>;
  assignmentsByBatch: ReadonlyMap<string, Reminder[]>;
  onOpen: (reminder: Reminder) => void;
  selected?: ReadonlySet<string>;
  onSelect: (ids: string[]) => void;
  onComplete: (assignments: Reminder[]) => void;
  restoring: boolean;
  saving: boolean;
}) {
  const theme = useTheme();
  const showNotice = useNotice();
  if (!entries.length) {
    return (
      <Card>
        <Words muted>{restoring ? '暂无已完成事项' : '暂无待处理事项'}</Words>
      </Card>
    );
  }
  return (
    <View style={styles.taskList}>
      {entries.map(({ item, status, assignments }) => {
        const participants = item.batchId
          ? assignmentsByBatch.get(item.batchId) ?? assignments
          : assignments;
        const eligible = assignments.filter(
          assignment => !!assignment.completed === restoring,
        );
        const eligibleIds = eligible.map(assignment => assignment.id);
        const picked = eligible.filter(assignment =>
          selected?.has(assignment.id),
        ).length;
        const completed = status === 'completed';
        const profiles = participants.flatMap(assignment => {
          const profile = babies.get(assignment.babyId);
          return profile ? [profile] : [];
        });
        const doneIds = new Set(
          participants
            .filter(assignment => assignment.completed)
            .map(assignment => assignment.babyId),
        );
        const shared = item.completionMode === 'shared';
        const template = checklistTemplate(item.templateKey);
        const tag = template
          ? recommendationTag(template)
          : presetTags.get(item.title);
        const progress =
          profiles.length <= 1
            ? profiles.map(babyName).join('')
            : picked && selected
            ? `已选 ${picked}/${eligible.length}`
            : `已完成 ${doneIds.size}/${participants.length}${
                doneIds.size === 1 && !completed
                  ? ` · ${profiles
                      .filter(profile => doneIds.has(profile.id))
                      .map(babyName)
                      .join('、')} 已完成`
                  : ''
              }`;
        const checkState =
          picked === 0 ? false : picked === eligibleIds.length ? true : 'mixed';
        return (
          <Card
            key={item.batchId ?? item.id}
            style={[
              styles.todoCard,
              completed && { backgroundColor: theme.surfaceSoft },
              picked > 0 && {
                borderColor: theme.green,
                backgroundColor: theme.tinted,
              },
            ]}
          >
            <View style={styles.taskRow}>
              {selected && (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={`选择 ${item.title}`}
                  accessibilityState={{ checked: checkState, disabled: saving }}
                  disabled={saving}
                  onPress={() => onSelect(eligibleIds)}
                  hitSlop={8}
                  style={[
                    styles.selectionBox,
                    {
                      borderColor: picked ? theme.green : theme.line,
                      backgroundColor:
                        checkState === true
                          ? theme.green
                          : picked
                          ? theme.greenSoft
                          : theme.card,
                    },
                  ]}
                >
                  {checkState === true && (
                    <Glyph name="check" size={14} color={theme.onGreen} />
                  )}
                  {checkState === 'mixed' && (
                    <Words strong color={theme.green}>
                      −
                    </Words>
                  )}
                </Pressable>
              )}
              <View style={styles.taskBody}>
                <View style={[layout.row, layout.space]}>
                  <View style={[layout.row, layout.grow]}>
                    <GroupAvatars
                      members={profiles}
                      size={24}
                      maxVisible={5}
                      completedIds={doneIds}
                      onOverflow={
                        !selected && profiles.length > 5
                          ? () =>
                              showNotice(
                                `参与宝宝 · 共 ${profiles.length} 位`,
                                profiles
                                  .map(
                                    profile =>
                                      `${babyName(profile)} · ${
                                        doneIds.has(profile.id)
                                          ? '已完成'
                                          : '待完成'
                                      }`,
                                  )
                                  .join('\n'),
                              )
                          : undefined
                      }
                    />
                    <View style={layout.grow}>
                      <Words
                        size={11.5}
                        muted={!picked}
                        strong
                        color={picked ? theme.green : undefined}
                        numberOfLines={1}
                      >
                        {progress}
                      </Words>
                    </View>
                  </View>
                  {tag && <ReminderTag tag={tag} />}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    selected
                      ? `切换选择 ${item.title}`
                      : `查看 ${item.title}${
                          assignments.length === 1 && profiles.length === 1
                            ? `，${babyName(profiles[0])}`
                            : ''
                        }`
                  }
                  disabled={saving}
                  onPress={() =>
                    selected ? onSelect(eligibleIds) : onOpen(item)
                  }
                >
                  <View style={[layout.row, layout.space]}>
                    <Text
                      style={[
                        styles.taskTitle,
                        { color: completed ? theme.muted : theme.ink },
                        completed && styles.completedTitle,
                      ]}
                    >
                      {item.title}
                    </Text>
                    <StatusBadge status={status} />
                  </View>
                  <Words muted size={12}>
                    {item.date ?? template?.when ?? '待安排日期'}
                    {item.minute !== undefined
                      ? ` ${formatMinute(item.minute)}`
                      : ''}
                  </Words>
                  {!selected && !!item.note && (
                    <Words muted size={11.5} numberOfLines={2}>
                      {item.note}
                    </Words>
                  )}
                </Pressable>
                {!selected && !completed && eligible.length > 0 && (
                  <View
                    style={[
                      layout.wrap,
                      styles.selectionPeople,
                      { borderColor: theme.line },
                    ]}
                  >
                    {!shared &&
                      eligible.map(assignment => {
                        const profile = babies.get(assignment.babyId);
                        if (!profile) return null;
                        return (
                          <Button
                            key={assignment.id}
                            label={
                              assignments.length > 1
                                ? `完成 ${babyName(profile)}`
                                : '标为完成'
                            }
                            accessibilityLabel={`完成 ${babyName(profile)}，${
                              item.title
                            }`}
                            compact
                            pill
                            disabled={saving}
                            onPress={() => onComplete([assignment])}
                          />
                        );
                      })}
                    {(assignments.length > 1 || shared) && (
                      <Button
                        label="全部完成"
                        accessibilityLabel={`全部完成，${item.title}`}
                        tone="primary"
                        compact
                        pill
                        disabled={saving}
                        onPress={() => onComplete(eligible)}
                      />
                    )}
                  </View>
                )}
                {selected && participants.length > 1 && !shared && (
                  <View
                    style={[
                      layout.wrap,
                      styles.selectionPeople,
                      { borderColor: theme.line },
                    ]}
                  >
                    {participants.map(assignment => {
                      const profile = babies.get(assignment.babyId);
                      if (!profile) return null;
                      const available = eligibleIds.includes(assignment.id);
                      const checked = selected.has(assignment.id);
                      const name = babyName(profile);
                      const disabled = !available || saving;
                      return (
                        <Pressable
                          key={assignment.id}
                          accessibilityRole="checkbox"
                          accessibilityLabel={`${item.title}，${name}${
                            !available && assignment.completed ? '，已完成' : ''
                          }`}
                          accessibilityState={{ checked, disabled }}
                          disabled={disabled}
                          onPress={() => onSelect([assignment.id])}
                          style={[
                            styles.personChip,
                            !available && styles.personChipUnavailable,
                            {
                              backgroundColor: checked
                                ? theme.green
                                : theme.card,
                              borderColor: checked ? theme.green : theme.line,
                            },
                          ]}
                        >
                          <BabyAvatar {...profile} name={name} size={17} />
                          <Words
                            size={11}
                            strong
                            color={checked ? theme.onGreen : theme.ink}
                          >
                            {name}
                            {!available && assignment.completed
                              ? ' 已完成'
                              : ''}
                          </Words>
                          {checked && (
                            <Glyph
                              name="check"
                              size={11}
                              color={theme.onGreen}
                            />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

export function ReminderDetails({
  item,
  assignments,
  babies,
  today,
  onEdit,
  onComplete,
  saving,
}: {
  item: Reminder;
  assignments: Reminder[];
  babies: ReadonlyMap<string, Baby>;
  today: string;
  onEdit: () => void;
  onComplete: (assignments: Reminder[], completed: boolean) => void;
  saving: boolean;
}) {
  const template = checklistTemplate(item.templateKey);
  const tag = template
    ? recommendationTag(template)
    : presetTags.get(item.title);
  const groups = groupReminders(assignments, today);
  const status = (Object.keys(groups) as ReminderStatus[]).find(
    key => groups[key].length,
  );
  const pending = assignments.filter(assignment => !assignment.completed);
  const shared = item.completionMode === 'shared' && assignments.length > 1;
  return (
    <>
      <View style={[layout.row, layout.space]}>
        <View style={layout.grow}>
          <Words heading strong size={19}>
            {item.title}
          </Words>
        </View>
        {tag && <ReminderTag tag={tag} />}
      </View>
      {status && (
        <StatusBadge
          status={status}
          label={status === 'completed' ? '已完成' : undefined}
        />
      )}
      <View style={layout.stack}>
        <Words strong size={13}>
          提醒日期和时间
        </Words>
        <Words muted>
          {item.date ?? template?.when ?? '待安排日期'}
          {item.minute !== undefined ? ` ${formatMinute(item.minute)}` : ''}
        </Words>
        <Words muted size={12}>
          {item.notification
            ? `系统通知 · ${leadLabel(
                item.notification.daysBefore,
              )} ${formatMinute(item.notification.minute)}`
            : '系统通知已关闭'}
        </Words>
      </View>
      <View style={layout.stack}>
        <Words strong size={13}>
          参与宝宝
        </Words>
        {assignments.map(assignment => {
          const baby = babies.get(assignment.babyId);
          return (
            baby && (
              <View key={assignment.id} style={[layout.row, layout.space]}>
                <View style={layout.row}>
                  <BabyAvatar {...baby} name={babyName(baby)} size={26} />
                  <Words>{babyName(baby)}</Words>
                </View>
                <View style={layout.row}>
                  <Words muted size={12}>
                    {assignment.completed ? '已完成' : '待完成'}
                  </Words>
                  {!shared && (
                    <Button
                      label={assignment.completed ? '移回' : '完成'}
                      accessibilityLabel={`${
                        assignment.completed ? '移回待处理' : '完成'
                      } ${babyName(baby)}`}
                      compact
                      pill
                      disabled={saving}
                      onPress={() =>
                        onComplete([assignment], !assignment.completed)
                      }
                    />
                  )}
                </View>
              </View>
            )
          );
        })}
      </View>
      <View style={layout.stack}>
        <Words strong size={13}>
          备注
        </Words>
        <Words muted>{item.note?.trim() || '暂无备注'}</Words>
      </View>
      {assignments.length > 1 && (pending.length > 0 || shared) && (
        <Button
          label={pending.length ? '全部完成' : '全部移回待处理'}
          tone={pending.length ? 'primary' : 'quiet'}
          disabled={saving}
          onPress={() =>
            onComplete(pending.length ? pending : assignments, !!pending.length)
          }
        />
      )}
      <Button label="编辑" disabled={saving} onPress={onEdit} />
    </>
  );
}

export function ReminderForm({
  defaultOwnerIds,
  babies,
  initial,
  recommendation,
  onSave,
  onDelete,
}: {
  defaultOwnerIds: string[];
  babies: Baby[];
  initial?: Reminder;
  recommendation?: ChecklistTemplate;
  onSave: (value: Reminder[]) => Promise<void>;
  onDelete: () => void;
}) {
  const [ownerIds, setOwnerIds] = useState(defaultOwnerIds);
  const [title, setTitle] = useState(
    initial?.title ?? recommendation?.title ?? '',
  );
  const [date, setDate] = useState(initial?.date ?? '');
  const [time, setTime] = useState(() => clockFields(initial?.minute));
  const [note, setNote] = useState(initial?.note ?? recommendation?.note ?? '');
  const [completionMode, setCompletionMode] = useState(
    initial?.completionMode ?? 'individual',
  );
  const [lead, setLead] = useState(initial?.notification?.daysBefore);
  const [customNotificationTime, setCustomNotificationTime] = useState(() => {
    const saved = initial?.notification?.minute;
    return saved !== undefined &&
      saved !== (initial?.minute ?? defaultReminderMinute)
      ? clockFields(saved)
      : undefined;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const showNotice = useNotice();
  const template = recommendation ?? checklistTemplate(initial?.templateKey);
  const minute = clockMinute(time);
  const notificationTime =
    customNotificationTime ?? clockFields(minute ?? defaultReminderMinute);
  const notificationMinute = clockMinute(notificationTime);
  const notification =
    lead !== undefined && notificationMinute !== undefined
      ? { daysBefore: lead, minute: notificationMinute }
      : undefined;
  const notificationDate =
    notification && parseDate(date.trim())
      ? offsetDate(date.trim(), -notification.daysBefore)
      : undefined;
  const notificationClock = notificationDate && parseDate(notificationDate);
  if (notificationClock && notification) {
    notificationClock.setHours(0, notification.minute, 0, 0);
  }
  const notificationInFuture =
    !!notificationClock && notificationClock.getTime() > Date.now();
  const valid = (needDate = false) => {
    const cleanDate = date.trim();
    if (!title.trim()) {
      setError('请填写事项名称');
    } else if ((time.hour || time.minute) && minute === undefined) {
      setError('请填写有效的提醒时间，小时为 0–23，分钟为 0–59');
    } else if (!needDate && lead !== undefined && !notification) {
      setError('请填写有效的通知时间，小时为 0–23，分钟为 0–59');
    } else if (
      (needDate || cleanDate || minute !== undefined || lead !== undefined) &&
      !parseDate(cleanDate)
    ) {
      setError(
        needDate
          ? '添加到手机日历前请先填写提醒日期'
          : '请填写有效日期，设置时间或开启通知时需要日期',
      );
    } else {
      setError('');
      return true;
    }
    return false;
  };
  const save = async () => {
    if (saving || !valid()) return;
    if (!ownerIds.length) {
      setError('请至少选择一位宝宝');
      return;
    }
    setSaving(true);
    try {
      if (
        notificationInFuture &&
        Platform.OS === 'android' &&
        Number(Platform.Version) >= 33
      ) {
        try {
          const permission = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          );
          if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
            showNotice('开启系统通知', '允许通知后即可接收响铃提醒。', [
              { text: '知道了' },
              {
                text: '去设置',
                onPress: () => {
                  Linking.openSettings().catch(() =>
                    showNotice('无法打开系统设置'),
                  );
                },
              },
            ]);
          }
        } catch {
          showNotice('无法申请系统通知权限');
        }
      }
      const batchId =
        ownerIds.length > 1 ? initial?.batchId ?? newId() : undefined;
      await onSave(
        ownerIds.map(babyId => ({
          id: newId(),
          babyId,
          batchId,
          title: title.trim(),
          date: date.trim() || undefined,
          minute,
          templateKey: template?.key,
          userAdded: true,
          completionMode: ownerIds.length > 1 ? completionMode : undefined,
          note: note.trim() || undefined,
          notification: date.trim() ? notification : undefined,
        })),
      );
    } finally {
      setSaving(false);
    }
  };
  const openCalendar = async () => {
    if (!valid(true)) return;
    try {
      if (await addReminderToCalendar(title.trim(), date.trim(), minute))
        return;
    } catch {
      // Report the handoff failure in the form.
    }
    setError('无法打开手机日历，请确认已启用日历应用');
  };
  return (
    <>
      <View style={layout.stack}>
        <Words strong>参与宝宝 · 已选 {ownerIds.length} 位</Words>
        <View style={layout.wrap}>
          {babies.map(profile => (
            <BabyChoice
              key={profile.id}
              baby={profile}
              selected={ownerIds.includes(profile.id)}
              onPress={() =>
                setOwnerIds(previous =>
                  previous.includes(profile.id)
                    ? previous.filter(owner => owner !== profile.id)
                    : [...previous, profile.id],
                )
              }
            />
          ))}
        </View>
      </View>
      {ownerIds.length > 1 && (
        <View style={layout.stack}>
          <Words strong>完成方式</Words>
          <View style={layout.wrap}>
            <Button
              label="分别完成"
              pill
              selected={completionMode === 'individual'}
              onPress={() => setCompletionMode('individual')}
            />
            <Button
              label="一起完成"
              pill
              selected={completionMode === 'shared'}
              onPress={() => setCompletionMode('shared')}
            />
          </View>
          <Words muted size={12}>
            {completionMode === 'shared'
              ? '勾选一次，所有参与宝宝一起完成。'
              : '每位宝宝独立完成，未完成的宝宝继续保留提醒。'}
          </Words>
        </View>
      )}
      {!initial && !recommendation && (
        <View style={layout.stack}>
          <Words muted size={13}>
            从常用事项选一个，或自己填写。办理及接种日期按当地通知或预约填写。
          </Words>
          <View style={layout.wrap}>
            {templates.map(item => (
              <Button
                key={item}
                label={item}
                pill
                selected={title === item}
                onPress={() => setTitle(item)}
              />
            ))}
          </View>
        </View>
      )}
      {template && (
        <View style={layout.stack}>
          <Words muted size={13}>
            时间提示：{template.when}
          </Words>
          <Words strong size={13}>
            官方参考
          </Words>
          {template.sources.map(key => (
            <Words key={key} muted size={12}>
              {checklistSources[key].label}
            </Words>
          ))}
        </View>
      )}
      <Field
        label="事项名称"
        value={title}
        maxLength={60}
        onChangeText={setTitle}
      />
      <DateField label="提醒日期" value={date} change={setDate} optional />
      <ReminderClock label="提醒时间（选填）" value={time} onChange={setTime} />
      <Field
        label="备注（选填）"
        value={note}
        maxLength={500}
        onChangeText={setNote}
        multiline
      />
      <Words strong size={14}>
        系统通知
      </Words>
      <View style={layout.wrap}>
        <Button
          label="关闭通知"
          pill
          selected={lead === undefined}
          onPress={() => setLead(undefined)}
        />
        {leadDays.map(daysBefore => (
          <Button
            key={daysBefore}
            label={leadLabel(daysBefore)}
            pill
            selected={lead === daysBefore}
            onPress={() => setLead(daysBefore)}
          />
        ))}
      </View>
      {lead !== undefined && (
        <ReminderClock
          label="通知时间"
          value={notificationTime}
          onChange={setCustomNotificationTime}
        />
      )}
      {notificationClock && (
        <Words muted size={13}>
          {notificationInFuture
            ? `${notificationDate} ${formatMinute(
                notification?.minute ?? defaultReminderMinute,
              )} · 使用手机通知声音`
            : '所选通知时间已过，可以调整日期或时间。'}
        </Words>
      )}
      <Button label="添加到手机日历" onPress={openCalendar} />
      {!!error && <Words>{error}</Words>}
      <Button
        label="保存提醒"
        tone="primary"
        disabled={saving}
        onPress={save}
      />
      {!!initial && (
        <Button
          label="删除提醒"
          tone="danger"
          onPress={() =>
            showNotice('删除提醒', initial.title, [
              { text: '取消', style: 'cancel' },
              { text: '删除', style: 'destructive', onPress: onDelete },
            ])
          }
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  headingRow: { flexWrap: 'wrap' },
  homeCard: { padding: 10, gap: 4 },
  homeHeader: { gap: 6 },
  homeTitle: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  homeTitleLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  manageLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 3 },
  previewList: { borderRadius: 12, paddingHorizontal: 7 },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingVertical: 5,
  },
  previewDetails: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
  },
  previewDivider: { borderTopWidth: StyleSheet.hairlineWidth },
  taskList: { gap: 9 },
  todoCard: { padding: 10 },
  taskRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  taskBody: { flex: 1, minWidth: 0, gap: 6 },
  taskTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
  completedTitle: { textDecorationLine: 'line-through' },
  selectionBox: {
    width: 23,
    height: 23,
    borderWidth: 1,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  selectionPeople: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6 },
  personChipUnavailable: { opacity: 0.64 },
  personChip: {
    borderRadius: 99,
    borderWidth: 1,
    minHeight: 32,
    paddingHorizontal: 6,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
});
