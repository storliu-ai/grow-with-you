import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  familyRecordDescription,
  familyChanges,
  localFamilyBabies,
  matchFamilyBabies,
  readCaregiverName,
  type FamilyGuest,
} from '../domain/family-sync';
import {
  ageLabel,
  babyName,
  dateKey,
  formatMinute,
  minuteOf,
  type Baby,
  type Data,
} from '../domain/records';
import { Button, Card, Field, layout, Words, useTheme } from '../ui/components';
import { Glyph } from '../ui/icons';
import { useNotice } from '../ui/notice';
import { BabyAvatar } from './baby-avatar';
import {
  familyInvitationUnavailable,
  type useFamilySync,
} from './use-family-sync';

type Controls = ReturnType<typeof useFamilySync>;
const syncTime = (time: number) => {
  const date = new Date(time);
  const clock = formatMinute(minuteOf(date));
  if (dateKey(date) === dateKey()) return `今天 ${clock}`;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateKey(date) === dateKey(yesterday)) return `昨天 ${clock}`;
  return `${date.getMonth() + 1}月${date.getDate()}日 ${clock}`;
};

const lastSuccess = (time?: number) =>
  time ? `上次成功同步 · ${syncTime(time)}` : '等待首次同步';

export function FamilyTag({
  children,
  tone = 'neutral',
  icon,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'amber';
  icon?: ReactNode;
}) {
  const theme = useTheme();
  const colors = {
    neutral: [theme.surfaceSoft, theme.muted],
    green: [theme.greenSoft, theme.green],
    amber: [theme.cream, theme.amber],
  }[tone];
  return (
    <View style={[styles.tag, { backgroundColor: colors[0] }]}>
      {icon}
      <Words strong size={11} color={colors[1]}>
        {children}
      </Words>
    </View>
  );
}

export function FamilyBabyChip({
  baby,
  showAge = false,
}: {
  baby: Baby;
  showAge?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.babyChip,
        { backgroundColor: theme.card, borderColor: theme.summaryBorder },
      ]}
    >
      <BabyAvatar {...baby} name={babyName(baby)} size={27} />
      <Words strong size={13}>
        {babyName(baby)}
      </Words>
      {showAge && (
        <Words muted size={11}>
          {ageLabel(baby.birth, undefined, 'short')}
        </Words>
      )}
    </View>
  );
}

export function FamilyMemberAvatar({
  name,
  color = 0,
  compact = false,
}: {
  name: string;
  color?: number;
  compact?: boolean;
}) {
  const theme = useTheme();
  const colors = theme.isDark
    ? [
        ['#365645', '#DCF5DE'],
        ['#344F65', '#D9EFFF'],
        ['#61462F', '#FFE4BA'],
        ['#594469', '#F0DEFF'],
        ['#634445', '#FFDCDC'],
      ]
    : [
        ['#B9DFC2', '#164829'],
        ['#C6DFF2', '#184766'],
        ['#F7D6A3', '#6C3C07'],
        ['#E7D7F2', '#562C73'],
        ['#F4D1CF', '#74352C'],
      ];
  const [backgroundColor, foreground] = colors[color];
  return (
    <View
      style={[
        styles.avatar,
        compact && styles.compactAvatar,
        { backgroundColor, borderColor: theme.card },
      ]}
      importantForAccessibility="no-hide-descendants"
    >
      <Words strong size={compact ? 14 : 16} color={foreground}>
        {Array.from(name)[0]}
      </Words>
    </View>
  );
}

function FamilySpace({
  babies,
  headerAction,
  children,
}: {
  babies: Baby[];
  headerAction?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card tone="summary" glassTone="mint" style={styles.hubCard}>
      <View style={[layout.row, layout.space]}>
        <View style={layout.grow}>
          <Words heading strong size={16}>共享宝宝 · {babies.length} 位</Words>
        </View>
        {headerAction}
      </View>
      {babies.length ? (
        <View style={layout.wrap}>
          {babies.map(baby => (
            <FamilyBabyChip key={baby.id} baby={baby} showAge={babies.length === 1} />
          ))}
        </View>
      ) : (
        <Words muted size={13}>暂无共享档案</Words>
      )}
      {children}
    </Card>
  );
}

function FamilySyncPanel({
  title,
  summary,
  action,
  children,
}: {
  title: string;
  summary?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[
      styles.syncPanel,
      { backgroundColor: theme.card, borderColor: theme.summaryBorder },
    ]}>
      <View style={layout.row}>
        <Glyph name="wifi" size={17} color={theme.green} />
        <View style={layout.grow}>
          <Words strong size={13}>{title}</Words>
          {!!summary && <Words muted size={11}>{summary}</Words>}
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}

function FamilySyncAction({
  label,
  accessibilityLabel,
  busy,
  success,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  busy: boolean;
  success?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const color = success ? theme.onGreen : theme.green;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.smallAction,
        {
          backgroundColor: success ? theme.green : theme.greenSoft,
          borderColor: theme.summaryBorder,
          opacity: busy || pressed ? 0.65 : 1,
        },
      ]}
    >
      <Glyph name={success ? 'check' : 'repeat'} size={14} color={color} />
      <Words strong size={12} color={color}>{label}</Words>
    </Pressable>
  );
}

function FamilySyncFeedback({
  text,
  warning = false,
}: {
  text: string;
  warning?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.syncFeedback,
        { backgroundColor: warning ? theme.cream : theme.greenSoft },
      ]}
    >
      <Words size={12} color={warning ? theme.amber : theme.green}>{text}</Words>
    </View>
  );
}

function FamilyRoster({
  count,
  offline = 0,
  fill,
  children,
}: {
  count?: number;
  offline?: number;
  fill: boolean;
  children: ReactNode;
}) {
  return (
    <Card style={[styles.hubCard, fill && styles.hubBody]}>
      <View style={[layout.row, layout.space]}>
        <Words heading strong size={16}>
          {count === undefined ? '家庭成员' : `家庭成员 · ${count} 位`}
        </Words>
        {!!offline && <Words muted size={12}>{offline} 位暂未连接</Words>}
      </View>
      {children}
    </Card>
  );
}

function MemberRow({
  name,
  role,
  detail,
  color = 0,
  tone = 'neutral',
  children,
}: {
  name: string;
  role: string;
  detail?: string;
  color?: number;
  tone?: 'neutral' | 'green' | 'amber';
  children?: ReactNode;
}) {
  return (
    <View style={layout.row}>
      <FamilyMemberAvatar name={name} color={color} />
      <View style={[layout.grow, styles.memberText]}>
        <View style={styles.memberIdentity}>
          <Words strong>{name}</Words>
          <FamilyTag tone={tone}>{role}</FamilyTag>
        </View>
        {!!detail && (
          <Words muted size={12}>
            {detail}
          </Words>
        )}
      </View>
      {children}
    </View>
  );
}

function MyFamilyProfile({
  name,
  role,
  sync,
}: {
  name?: string;
  role: string;
  sync: Controls;
}) {
  const [draft, setDraft] = useState<string>();
  const theme = useTheme();
  return (
    <View style={layout.stack}>
      <MemberRow name={name || '我'} role={`${role} · 本机`} tone="green">
        {draft === undefined && (
          <Button
            label="改称呼"
            accessibilityLabel="修改称呼"
            tone="mint"
            pill
            compact
            icon={<Glyph name="edit" color={theme.mintInk} size={13} />}
            iconPosition="leading"
            onPress={() => setDraft(name ?? '')}
          />
        )}
      </MemberRow>
      {draft !== undefined && (
        <>
          <Field
            label="我的称呼"
            placeholder="如 妈妈、奶奶"
            value={draft}
            onChangeText={setDraft}
            maxLength={24}
            editable={!sync.busy}
          />
          <View style={layout.wrap}>
            <Button
              label="取消"
              disabled={sync.busy}
              onPress={() => setDraft(undefined)}
            />
            <Button
              label="保存称呼"
              tone="primary"
              disabled={sync.busy || !readCaregiverName(draft)}
              onPress={async () => {
                if (await sync.renameCaregiver(draft)) setDraft(undefined);
              }}
            />
          </View>
        </>
      )}
    </View>
  );
}

export function FamilyMembers({
  data,
  sync,
  onReview,
}: {
  data: Data;
  sync: Controls;
  onReview: (history: boolean) => void;
}) {
  const theme = useTheme();
  const notice = useNotice();
  const host = data.settings[0]?.familyHost;
  const group = data.settings[0]?.familyGroup;
  const members = host?.members ?? [];
  const approved = members.filter(member => member.approved);
  const offline = approved.filter(
    member => sync.memberConnectionIssues.get(member.id) === 'unreachable',
  ).length;
  const recentSync = Math.max(
    0,
    ...approved.map(member => member.lastSync ?? 0),
  );
  const sharedBabies = data.babies.filter(baby =>
    group?.babyIds.includes(baby.id),
  );
  const canSync = approved.some(member => member.endpoint);
  const reviewBatches = host?.dayImports ?? [];
  const reviewDays = reviewBatches.flatMap(batch => batch.days);
  const pendingDays = reviewDays.filter(day => !day.decision).length;
  const pendingMembers = [
    ...new Set(
      reviewBatches
        .filter(batch => batch.days.some(day => !day.decision))
        .map(batch => batch.member),
    ),
  ];
  const refresh = sync.memberRefresh;
  const syncLabel =
    refresh === 'sending'
      ? '正在发起'
      : refresh === 'reached'
      ? '已发送请求'
      : '发起同步';

  return (
    <View style={[layout.stack, styles.hubBody]}>
      {!!pendingDays && (
        <Card tone="cream" style={styles.reviewBanner}>
          <View style={[styles.reviewMark, { backgroundColor: theme.card }]}>
            <Words strong color={theme.amber}>
              !
            </Words>
          </View>
          <View style={layout.grow}>
            <Words strong size={15}>
              {pendingDays} 个日期待核对
            </Words>
            <Words size={12} color={theme.amber}>
              {pendingMembers.length === 1
                ? `${pendingMembers[0]}提交了旧记录`
                : '家人提交了旧记录'}
            </Words>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="去核对"
            onPress={() => onReview(false)}
            style={[
              styles.smallAction,
              { backgroundColor: theme.card, borderColor: theme.creamBorder },
            ]}
          >
            <Words strong size={12} color={theme.amber}>
              去核对 ›
            </Words>
          </Pressable>
        </Card>
      )}

      <FamilySpace
        babies={sharedBabies}
        headerAction={reviewDays.some(day => day.decision) ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="核对历史"
            hitSlop={8}
            onPress={() => onReview(true)}
          >
            <Words strong size={12} color={theme.green}>核对历史 ›</Words>
          </Pressable>
        ) : (
          <Words muted size={11}>照护 · 成长 · 计划 · 待办</Words>
        )}
      >
        <FamilySyncPanel
          title="同 Wi-Fi 自动同步"
          summary={recentSync ? lastSuccess(recentSync) : '家人打开 App 后可同步'}
          action={canSync && (
            <FamilySyncAction
              label={syncLabel}
              accessibilityLabel="发起家庭同步"
              busy={refresh === 'sending'}
              success={refresh === 'reached'}
              onPress={sync.refreshMembers}
            />
          )}
        >
          {canSync && !!refresh && (
            <FamilySyncFeedback
              warning={refresh === 'unreachable'}
              text={refresh === 'sending'
                ? '正在发送同步请求…'
                : refresh === 'reached'
                ? '有成员设备已收到同步请求。完成后，下方会更新同步时间。'
                : '暂未收到成员设备确认。请让家人连接同一 Wi-Fi 并打开 App 后重试。'}
            />
          )}
        </FamilySyncPanel>
      </FamilySpace>

      <FamilyRoster count={approved.length + 1} offline={offline} fill={!host?.conflicts.length}>
        <View style={[styles.hubMemberDivider, { borderColor: theme.line }]}>
          <MyFamilyProfile
            name={group?.caregiverName}
            role="管理员"
            sync={sync}
          />
        </View>
        {members.map((member, index) => {
          const connection = sync.memberConnectionIssues.get(member.id);
          const justJoined =
            !!member.joinedAt && Date.now() - member.joinedAt < 10 * 60_000;
          const role = !member.approved
            ? '等待确认'
            : connection === 'unreachable'
            ? '暂未连接'
            : connection === 'unconfirmed'
            ? '状态未确认'
            : justJoined
            ? '刚加入'
            : '家庭成员';
          const detail = member.approved
            ? connection === 'unconfirmed'
              ? '设备已响应 · 成员状态未确认'
              : lastSuccess(member.lastSync)
            : undefined;
          const manage = () =>
            notice(
              member.name,
              member.approved
                ? `${role} · ${lastSuccess(
                    member.lastSync,
                  )}。移除后，该设备将停止同步家庭记录。`
                : '这是以前的邀请，请确认是否让这位家人加入。',
              member.approved
                ? [
                    { text: '关闭', style: 'cancel' },
                    {
                      text: '移除成员',
                      style: 'destructive',
                      onPress: () =>
                        sync.changeMember(member.id, false).catch(() => {}),
                    },
                  ]
                : [
                    { text: '取消', style: 'cancel' },
                    {
                      text: '同意加入',
                      onPress: () =>
                        sync.changeMember(member.id, true).catch(() => {}),
                    },
                    {
                      text: '拒绝加入',
                      style: 'destructive',
                      onPress: () =>
                        sync.changeMember(member.id, false).catch(() => {}),
                    },
                  ],
            );
          return (
            <View
              key={member.id}
              style={[styles.hubMemberDivider, { borderColor: theme.line }]}
            >
              <MemberRow
                name={member.name}
                role={role}
                detail={detail}
                color={(index % 4) + 1}
                tone={
                  connection
                    ? 'amber'
                    : justJoined && member.approved
                    ? 'green'
                    : 'neutral'
                }
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`管理 ${member.name}`}
                  onPress={manage}
                  style={[
                    styles.memberOverflow,
                    { backgroundColor: theme.surfaceSoft },
                  ]}
                >
                  <Glyph name="more" size={23} color={theme.muted} />
                </Pressable>
              </MemberRow>
            </View>
          );
        })}
        {!!host?.lastDeparture && (
          <View
            style={[
              styles.hubMemberDivider,
              layout.row,
              { borderColor: theme.line },
            ]}
          >
            <Words size={11} muted>
              成员变动
            </Words>
            <View style={layout.grow}>
              <Words size={12} muted>
                {`${host.lastDeparture.name}${
                  host.lastDeparture.kind === 'left'
                    ? '已主动退出'
                    : '已被管理员移除'
                } · ${syncTime(host.lastDeparture.at)}`}
              </Words>
            </View>
          </View>
        )}
      </FamilyRoster>
      {!!host?.conflicts.length && (
        <Card tone="cream">
          <Words strong size={16}>
            待处理冲突 · {host.conflicts.length}
          </Words>
          {host.conflicts.map(conflict => (
            <View key={conflict.key} style={layout.stack}>
              <Words size={13}>
                家庭记录 ·{' '}
                {data[conflict.table].some(
                  row => row.id === conflict.existingId,
                )
                  ? familyRecordDescription(
                      data[conflict.table].find(
                        row => row.id === conflict.existingId,
                      ),
                    )
                  : '当前没有这条资料'}
              </Words>
              <Words size={13}>
                {conflict.member} · {familyRecordDescription(conflict.row)}
              </Words>
              <View style={layout.wrap}>
                <Button
                  label="采用家庭版本"
                  pill
                  onPress={() =>
                    sync.resolve(conflict, 'family').catch(() => {})
                  }
                />
                <Button
                  label="采用家人版本"
                  pill
                  onPress={() =>
                    sync.resolve(conflict, 'member').catch(() => {})
                  }
                />
                {conflict.row && conflict.table !== 'babies' && (
                  <Button
                    label="合并两条"
                    pill
                    onPress={() =>
                      sync.resolve(conflict, 'both').catch(() => {})
                    }
                  />
                )}
              </View>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

export function JoinedFamily({
  data,
  guest,
  sync,
  onJoin,
}: {
  data: Data;
  guest: FamilyGuest;
  sync: Controls;
  onJoin: () => void;
}) {
  const theme = useTheme();
  const [mapping, setMapping] = useState<Record<string, string>>();
  const [manual, setManual] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState(false);
  const [importMessage, setImportMessage] = useState('');
  const pendingChanges = useMemo(
    () => (guest.status === 'joined' ? familyChanges(data, guest) : []),
    [data, guest],
  );
  const pendingRecords = pendingChanges.filter(
    change => change.table !== 'babies',
  ).length;
  const local = localFamilyBabies(data, guest);
  const shared = data.babies.filter(baby => guest.babyIds.includes(baby.id));
  const merge = async (matches: Record<string, string>) => {
    if ((await sync.sync(matches)) === 'joined') {
      setImportMessage('宝宝档案已合并。双方都有记录的日期由管理员核对。');
      setMapping(undefined);
    }
  };
  const people = guest.people?.filter(person => !person.self);
  const pendingBabies = guest.pendingBabyIds?.length ?? 0;
  const hasChanges = !!pendingChanges.length || !!guest.caregiverNamePending;
  const canImport = !!local.length && !!shared.length;
  const syncNow = async () => {
    setSynced(false);
    setSyncing(true);
    try {
      setSynced((await sync.sync()) === 'joined');
    } finally {
      setSyncing(false);
    }
  };

  if (guest.status !== 'joined') {
    const removed = guest.status === 'removed';
    const awaitingData = !!guest.awaitingInitialSync && !removed;
    const status = removed
      ? guest.removalReason === 'familyDeleted'
        ? '管理员已删除家庭组。已下载的记录保留在本机。'
        : guest.removalReason === 'memberRemoved'
        ? '管理员已移除这台设备。已下载的记录保留在本机。'
        : guest.removalReason === 'invitationUnavailable'
        ? familyInvitationUnavailable
        : '家庭同步权限已结束。'
      : awaitingData
      ? sync.error
        ? '已加入家庭。首次同步未完成，可以重新尝试。'
        : '正在获取共享档案和照护记录，本机旧记录可稍后合并。'
      : guest.joinToken
      ? sync.busy
        ? '正在向管理员发送加入请求…'
        : '请连接同一 Wi-Fi，并请管理员打开伴宝成长。'
      : '邀请已接受，等待管理员确认。';
    return (
      <Card tone="summary" glassTone="mint" style={styles.hubCard}>
        <Words heading strong size={16}>
          {removed ? '家庭同步已结束' : awaitingData ? '已加入 · 首次同步' : '等待加入'}
        </Words>
        <Words muted size={13}>{status}</Words>
        <Button
          label={removed ? '重新加入家庭组' :
            awaitingData ? (sync.busy ? '正在同步' : '重试同步') : '重试连接'}
          tone="primary"
          disabled={sync.busy}
          onPress={removed ? onJoin : syncNow}
        />
        {!!sync.error && <FamilySyncFeedback text={sync.error} warning />}
      </Card>
    );
  }

  return (
    <View style={[layout.stack, styles.hubBody]}>
      <FamilySpace babies={shared}>
        <FamilySyncPanel
          title="同 Wi-Fi 自动同步"
          summary={lastSuccess(guest.lastSync)}
          action={
            <FamilySyncAction
              label={syncing ? '同步中' : '立即同步'}
              accessibilityLabel="立即同步"
              busy={sync.busy || syncing}
              success={synced && !hasChanges && !sync.error}
              onPress={syncNow}
            />
          }
        >
          {!!pendingBabies && (
            <FamilySyncFeedback
              warning
              text={guest.supportsSharedBabyCreation === false
                ? '新宝宝已保存在本机。管理员更新伴宝成长后即可共享。'
                : `${pendingBabies} 位宝宝等待共享，档案已保存在本机。`}
            />
          )}
          {hasChanges && (!pendingBabies || !!pendingRecords) && (
            <FamilySyncFeedback text={pendingRecords
              ? `有 ${pendingRecords} 条记录待同步，已保存在本机。`
              : '有更改待同步，已保存在本机。'} />
          )}
          {!!sync.error && <FamilySyncFeedback text={sync.error} warning />}
          {!sync.error && synced && !hasChanges && (
            <FamilySyncFeedback text="家庭数据已同步" />
          )}
        </FamilySyncPanel>
      </FamilySpace>

      <FamilyRoster count={people ? people.length + 1 : undefined} fill={!canImport && !importMessage}>
        <View style={[styles.hubMemberDivider, { borderColor: theme.line }]}>
          <MyFamilyProfile name={guest.caregiverName} role="家庭成员" sync={sync} />
        </View>
        {people?.map((person, index) => (
          <View
            key={`${person.name}-${index}`}
            style={[styles.hubMemberDivider, { borderColor: theme.line }]}
          >
            <MemberRow
              name={person.name}
              color={index % 4 + 1}
              tone={person.role === 'administrator' ? 'green' : 'neutral'}
              role={person.role === 'administrator' ? '管理员' : '家庭成员'}
            />
          </View>
        ))}
      </FamilyRoster>
      {canImport && (
        <Card style={styles.hubCard}>
          <Words heading strong size={16}>
            合并宝宝档案
          </Words>
          {mapping ? (
            <>
              <Words muted size={12}>
                为这些本机宝宝选择对应的家庭档案，或保留本机档案。
              </Words>
              {local
                .filter(baby => manual.includes(baby.id))
                .map(baby => (
                  <View key={baby.id} style={layout.stack}>
                    <Words strong size={13}>
                      {baby.name?.trim() || babyName(baby)} · {baby.birth}
                    </Words>
                    <View style={layout.wrap}>
                      {shared.map(profile => (
                        <Button
                          key={profile.id}
                          label={`${profile.name?.trim() || babyName(profile)} · ${profile.birth}`}
                          selected={mapping[baby.id] === profile.id}
                          pill
                          onPress={() =>
                            setMapping({ ...mapping, [baby.id]: profile.id })
                          }
                        />
                      ))}
                      <Button
                        label="保留在本机"
                        selected={mapping[baby.id] === ''}
                        pill
                        onPress={() =>
                          setMapping({ ...mapping, [baby.id]: '' })
                        }
                      />
                    </View>
                  </View>
                ))}
              <Button
                label="确认合并"
                tone="primary"
                disabled={
                  sync.busy ||
                  !manual.every(id =>
                    Object.prototype.hasOwnProperty.call(mapping, id),
                  ) ||
                  !Object.values(mapping).some(Boolean)
                }
                onPress={() => merge(mapping)}
              />
              <Button
                label="取消合并"
                disabled={sync.busy}
                onPress={() => setMapping(undefined)}
              />
            </>
          ) : (
            <>
              <Words muted size={12}>
                按姓名匹配宝宝。合并后保留家庭档案，本机旧记录也会提交给家庭。
              </Words>
              <Button
                label="合并档案与旧记录"
                disabled={sync.busy}
                onPress={() => {
                  const matches = matchFamilyBabies(local, shared);
                  const unresolved = local
                    .filter(baby => !matches[baby.id])
                    .map(baby => baby.id);
                  if (unresolved.length) {
                    setManual(unresolved);
                    setMapping(matches);
                  } else merge(matches);
                }}
              />
            </>
          )}
        </Card>
      )}
      {!!importMessage && (
        <Card tone="summary" style={styles.hubCard}>
          <Words strong>{importMessage}</Words>
          {!!sync.dayImportResult && (
            <Words muted size={13}>
              已自动合并 {sync.dayImportResult.mergedDays} 个日期 ·{' '}
              {sync.dayImportResult.reviewDays} 个日期待核对
            </Words>
          )}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hubBody: { flexGrow: 1 },
  hubCard: { padding: 13, gap: 10, borderRadius: 20 },
  reviewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 10,
    borderRadius: 16,
  },
  reviewMark: {
    width: 30,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallAction: {
    minHeight: 40,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    gap: 4,
  },
  babyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 9,
    borderRadius: 20,
  },
  syncPanel: { borderWidth: 1, borderRadius: 15, padding: 9, gap: 7 },
  syncFeedback: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8 },
  tag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 12,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  compactAvatar: { width: 32, height: 32, borderRadius: 16 },
  memberText: { gap: 3 },
  memberIdentity: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  memberOverflow: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubMemberDivider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
});
