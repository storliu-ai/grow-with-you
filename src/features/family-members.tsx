import { useEffect, useMemo, useState } from 'react';
import { DeviceEventEmitter, View } from 'react-native';
import {
  familyRecordDescription,
  familyChanges,
  matchFamilyBabies,
  type FamilyGuest,
  type FamilyInvite,
  type FamilyResponse,
} from '../domain/family-sync';
import { babyName, type Data } from '../domain/records';
import { readFamilyInvitationCode } from '../storage/family-peer';
import { Button, Card, Field, layout, Words, useTheme } from '../ui/components';
import { useNotice } from '../ui/notice';
import { BabyChoice } from './baby-choice';
import type { useFamilySync } from './use-family-sync';

type Controls = ReturnType<typeof useFamilySync>;
const syncTime = (time: number) =>
  new Date(time).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export function FamilyMembers({ data, sync }: { data: Data; sync: Controls }) {
  const theme = useTheme();
  const notice = useNotice();
  const host = data.settings[0]?.familyHost;
  const caregiver = data.settings[0]?.familyGroup?.caregiverName;
  const members = host?.members ?? [];
  const inviteExpiry = host?.invite?.expiry;
  const [expiredInvite, setExpiredInvite] = useState<number>();
  const waitingForJoin =
    inviteExpiry !== undefined &&
    inviteExpiry !== expiredInvite &&
    inviteExpiry > Date.now();
  const code = waitingForJoin ? sync.code : undefined;

  useEffect(() => {
    if (inviteExpiry === undefined) return;
    const remaining = inviteExpiry - Date.now();
    if (remaining <= 0) return;
    const timer = setTimeout(() => setExpiredInvite(inviteExpiry), remaining);
    return () => clearTimeout(timer);
  }, [inviteExpiry]);

  useEffect(() => {
    if (!waitingForJoin || inviteExpiry === undefined) return;
    const sub = DeviceEventEmitter.addListener(
      'growFamilyInvitationShared',
      () => {
        if (Date.now() >= inviteExpiry) return;
        notice(
          '等待对方加入',
          '请让这台手机保持 Wi-Fi 在线，并保留伴宝成长运行。对方接受邀请后即可加入家庭组。',
          [{ text: '关闭' }],
        );
      },
    );
    return () => sub.remove();
  }, [inviteExpiry, notice, waitingForJoin]);

  return (
    <View style={layout.stack}>
      <Card tone="summary">
        <Words strong size={17}>
          家庭成员
        </Words>
        <Words>{caregiver || '我'} · 管理员</Words>
        <Words muted size={12}>
          两台手机连接同一 Wi-Fi，打开伴宝成长即可同步。
        </Words>
        {members.map(member => (
          <View key={member.id} style={[layout.row, layout.space]}>
            <View style={layout.grow}>
              <Words strong>{member.name}</Words>
              <Words muted size={12}>
                {!member.approved
                  ? '等待确认'
                  : member.lastSync
                  ? `上次同步 ${syncTime(member.lastSync)}`
                  : '已同意加入 · 等待首次同步'}
              </Words>
            </View>
            {!member.approved && (
              <Button
                label="同意"
                accessibilityLabel={`同意 ${member.name} 加入`}
                tone="primary"
                pill
                onPress={() =>
                  sync.changeMember(member.id, true).catch(() => {})
                }
              />
            )}
            <Button
              label={member.approved ? '移除' : '拒绝'}
              tone="danger"
              pill
              accessibilityLabel={`${member.approved ? '移除' : '拒绝'} ${
                member.name
              }`}
              onPress={() => {
                if (!member.approved) {
                  sync.changeMember(member.id, false).catch(() => {});
                  return;
                }
                notice(
                  '移除家庭成员',
                  `移除 ${member.name} 后，将停止向这台设备同步家庭记录。`,
                  [
                    { text: '取消', style: 'cancel' },
                    {
                      text: '移除',
                      style: 'destructive',
                      onPress: () =>
                        sync.changeMember(member.id, false).catch(() => {}),
                    },
                  ],
                );
              }}
            />
          </View>
        ))}
        {inviteExpiry !== undefined && (
          <View accessibilityLiveRegion="polite">
            {waitingForJoin ? (
              <Words muted size={12}>
                对方加入时，这台手机需保持 Wi-Fi 在线。邀请码 10
                分钟内可使用一次。
              </Words>
            ) : (
              <Words muted size={12}>
                邀请码已过期，请重新生成。
              </Words>
            )}
          </View>
        )}
        <View style={layout.wrap}>
          <Button
            label={inviteExpiry !== undefined ? '重新生成邀请码' : '邀请家人'}
            tone={code ? 'quiet' : 'primary'}
            disabled={sync.busy}
            onPress={() => sync.createInvite()}
          />
          {code && (
            <Button
              label="分享邀请码"
              tone="primary"
              disabled={sync.busy}
              onPress={() => sync.shareInvite()}
            />
          )}
          {members.some(member => member.approved && member.endpoint) && (
            <Button label="立即同步" onPress={sync.refreshMembers} />
          )}
        </View>
        {code && (
          <View accessibilityLabel="家庭邀请码" accessible>
            <Words size={12}>{code}</Words>
          </View>
        )}
        {!!sync.error && <Words color={theme.danger}>{sync.error}</Words>}
      </Card>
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
                  label="保留家庭记录"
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
                    label="保留两条"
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

export function JoinFamilyForm({
  sync,
  onJoined,
}: {
  sync: Controls;
  onJoined: () => void;
}) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [preview, setPreview] = useState<{
    invite: FamilyInvite;
    info: Extract<FamilyResponse, { status: 'preview' }>;
  }>();
  const [invalid, setInvalid] = useState(false);
  return (
    <>
      <Words muted size={13}>
        与邀请人连接同一 Wi-Fi，粘贴对方分享的邀请码。
      </Words>
      {preview ? (
        <Card tone="summary">
          <Words heading strong size={17}>
            {preview.info.name}
          </Words>
          <Words>
            共享宝宝 · {preview.info.babies.join('、') || '暂无档案'}
          </Words>
          <Words muted size={12}>
            加入后同步家庭档案、照护记录、成长、计划和待办。旧记录可在加入后单独合并。
          </Words>
        </Card>
      ) : (
        <Field
          label="家庭邀请码"
          placeholder="粘贴邀请人分享的邀请码"
          value={text}
          onChangeText={value => {
            setText(value);
            setInvalid(false);
            sync.clearError();
          }}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={400}
          multiline
        />
      )}
      {preview && (
        <Field
          label="我在家庭里的称呼"
          placeholder="如 妈妈、奶奶"
          value={name}
          onChangeText={setName}
          maxLength={24}
        />
      )}
      {!!(sync.error || invalid) && (
        <Words color={theme.danger}>
          {sync.error || '请粘贴完整的家庭邀请码'}
        </Words>
      )}
      <Button
        label={preview ? '同意加入' : '查看邀请'}
        tone="primary"
        disabled={sync.busy || (preview ? !name.trim() : !text.trim())}
        onPress={async () => {
          if (preview) {
            if (await sync.join(preview.invite, preview.info, name.trim()))
              onJoined();
            return;
          }
          const invite = readFamilyInvitationCode(text);
          if (!invite) {
            sync.clearError();
            setInvalid(true);
            return;
          }
          const info = await sync.inspectInvite(invite);
          if (info) setPreview({ invite, info });
        }}
      />
      {preview && (
        <Button
          label="换一个邀请码"
          disabled={sync.busy}
          onPress={() => {
            sync.clearError();
            setPreview(undefined);
          }}
        />
      )}
    </>
  );
}

export function JoinedFamily({
  data,
  guest,
  sync,
  onJoin,
  onLeave,
}: {
  data: Data;
  guest: FamilyGuest;
  sync: Controls;
  onJoin: () => void;
  onLeave: () => void;
}) {
  const theme = useTheme();
  const [mapping, setMapping] = useState<Record<string, string>>();
  const [manual, setManual] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const hasPendingChanges = useMemo(
    () => guest.status === 'joined' && familyChanges(data, guest).length > 0,
    [data, guest],
  );
  const withHistory = new Set(
    [
      ...data.events,
      ...data.measurements,
      ...data.plans,
      ...data.reminders,
    ].map(row => row.babyId),
  );
  const local = data.babies.filter(
    baby => guest.localBabyIds.includes(baby.id) && withHistory.has(baby.id),
  );
  const shared = data.babies.filter(baby => guest.babyIds.includes(baby.id));
  const merge = async (matches: Record<string, string>) => {
    if ((await sync.sync(matches)) === 'joined') {
      setMessage('旧记录已提交，疑似重复的记录由管理员核对。');
      setMapping(undefined);
    }
  };
  return (
    <>
      <Card tone="summary">
        <Words heading strong size={17}>
          {guest.name}
        </Words>
        {hasPendingChanges && (
          <Words muted size={12}>
            已保存在本机 · 待同步
          </Words>
        )}
        <Words>{guest.caregiverName} · 家庭成员</Words>
        <Words muted size={12}>
          {guest.status === 'pending'
            ? guest.joinToken
              ? '等待连接管理员的手机。'
              : '邀请已接受，等待管理员确认。'
            : guest.status === 'removed'
            ? '家庭同步权限已结束。'
            : guest.lastSync
            ? `上次同步 ${syncTime(guest.lastSync)}`
            : '等待首次同步'}
        </Words>
      </Card>
      {guest.status === 'removed' ? (
        <Button
          label="重新加入家庭组"
          tone="primary"
          disabled={sync.busy}
          onPress={onJoin}
        />
      ) : (
        <Button
          label="立即同步"
          tone="primary"
          disabled={sync.busy}
          onPress={async () => {
            const result = await sync.sync();
            setMessage(
              result === 'joined'
                ? '家庭数据已同步'
                : result === 'pending'
                ? '等待管理员确认'
                : '',
            );
          }}
        />
      )}
      {guest.status === 'joined' && !!local.length && !!shared.length && (
        <Card>
          <Words heading strong size={16}>
            合并旧记录
          </Words>
          {mapping ? (
            <>
              <Words muted size={12}>
                为这些本机宝宝选择对应的家庭档案，或把旧记录留在本机。
              </Words>
              {local
                .filter(baby => manual.includes(baby.id))
                .map(baby => (
                  <View key={baby.id} style={layout.stack}>
                    <Words strong size={13}>
                      {babyName(baby)} · {baby.birth}
                    </Words>
                    <View style={layout.wrap}>
                      {shared.map(profile => (
                        <BabyChoice
                          key={profile.id}
                          baby={profile}
                          selected={mapping[baby.id] === profile.id}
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
                按姓名或小名匹配档案，把本机旧记录并进共享家庭。
              </Words>
              <Button
                label="合并旧记录"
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
      {!!message && <Words muted>{message}</Words>}
      {!!sync.error && <Words color={theme.danger}>{sync.error}</Words>}
      <Button
        label={guest.status === 'pending' ? '取消加入' : '退出家庭组'}
        tone="danger"
        disabled={sync.busy}
        onPress={onLeave}
      />
    </>
  );
}
