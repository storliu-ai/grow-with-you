import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  AppState,
  DeviceEventEmitter,
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import {
  familyInviteAvailable,
  readCaregiverName,
  type FamilyInvite,
  type FamilyResponse,
} from '../domain/family-sync';
import { babyName, type Data } from '../domain/records';
import {
  familyInvitationInstructions,
  familyInvitationTitle,
  loadFamilyShareTargets,
  readFamilyInvitationCode,
  type FamilyShareDestinations,
  type FamilyShareTarget,
} from '../storage/family-peer';
import { Button, Card, Field, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';
import {
  familyInvitationUnavailable,
  type useFamilySync,
} from './use-family-sync';

type Controls = ReturnType<typeof useFamilySync>;
const names = ['妈妈', '爸爸', '奶奶', '爷爷', '外婆', '外公'];
const appIcon = require('../../android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png');

function useRemaining(expiry?: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!expiry || expiry <= Date.now()) return;
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(() => {
      update();
      if (Date.now() >= expiry) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [expiry]);
  return expiry ? Math.max(0, Math.ceil((expiry - now) / 1000)) : 0;
}

export function CaregiverChoices({
  value,
  onChange,
  label,
  required = false,
}: {
  value: string;
  onChange: (name: string) => void;
  label: string;
  required?: boolean;
}) {
  const [custom, setCustom] = useState(!!value && !names.includes(value));
  return (
    <View style={layout.stack}>
      <Words strong size={14}>
        {required ? '先选择你在家里的称呼' : '我的称呼（选填）'}
      </Words>
      <View style={layout.wrap}>
        {names.map(name => (
          <Button
            key={name}
            label={name}
            pill
            compact
            selected={!custom && value === name}
            onPress={() => {
              setCustom(false);
              onChange(name);
            }}
          />
        ))}
        <Button
          label="自定义称呼"
          pill
          compact
          selected={custom}
          onPress={() => {
            setCustom(true);
            if (names.includes(value)) onChange('');
          }}
        />
      </View>
      {custom && (
        <Field
          label={label}
          placeholder="填写称呼"
          value={value}
          onChangeText={onChange}
          maxLength={24}
        />
      )}
    </View>
  );
}

function ShareDestination({
  target,
  boxed,
  busy,
  onPress,
}: {
  target?: FamilyShareTarget;
  boxed: boolean;
  busy: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const name = target?.name ?? '更多应用';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint={target?.subtitle}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.shareTarget,
        boxed && styles.shareTargetCard,
        {
          backgroundColor: boxed ? theme.card : undefined,
          borderColor: theme.line,
          opacity: busy ? 0.5 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.targetIcon,
          { backgroundColor: target?.icon ? theme.card : theme.greenSoft, borderColor: theme.line },
        ]}
      >
        {target?.icon ? (
          <Image source={{ uri: target.icon }} style={styles.targetImage} resizeMode="contain" />
        ) : target ? (
          <Words strong color={theme.green}>{Array.from(name)[0]}</Words>
        ) : (
          <Glyph name="more" color={theme.green} size={22} />
        )}
      </View>
      <Words strong size={13} numberOfLines={1}>{name}</Words>
      {!!target?.subtitle && !boxed && (
        <Words muted size={10} numberOfLines={1}>{target.subtitle}</Words>
      )}
    </Pressable>
  );
}

function FamilyShareOptions({
  name,
  remaining,
  targets,
  busy,
  error,
  onCopy,
  onShare,
}: {
  name: string;
  remaining: string;
  targets?: FamilyShareTarget[];
  busy: boolean;
  error: string;
  onCopy: () => void;
  onShare: (targetId?: string) => void;
}) {
  const theme = useTheme();
  const hasTargets = !!targets?.length;
  const boxed = hasTargets && targets.length < 4;
  return (
    <>
      <Card tone="summary" glassTone="mint" style={styles.shareCard}>
        <View style={layout.row}>
          <Image source={appIcon} style={styles.shareLogo} />
          <View style={layout.grow}>
            <Words muted size={12}>
              伴宝成长 · 家庭邀请
            </Words>
            <Words heading strong size={19}>
              {name}
            </Words>
          </View>
          <View
            accessibilityLabel={`邀请剩余 ${remaining}`}
            style={[styles.shareTimer, { backgroundColor: theme.card, borderColor: theme.summaryBorder }]}
          >
            <Glyph name="clock" color={theme.green} size={13} />
            <Words strong size={12} color={theme.green}>{remaining}</Words>
          </View>
        </View>
        <View style={styles.shareReminder}>
          <Glyph name="wifi" color={theme.green} size={15} />
          <View style={layout.grow}>
            <Words strong size={12} color={theme.green}>
              请双方连同一 Wi-Fi，并保持本机 App 打开
            </Words>
          </View>
        </View>
        <View style={[styles.sharePreview, { backgroundColor: theme.card, borderColor: theme.summaryBorder }]}>
          <View style={layout.grow}>
            <Words muted size={12} numberOfLines={2}>
              {familyInvitationTitle(name)}
              {'\n'}
              {familyInvitationInstructions}
            </Words>
          </View>
          <View style={[styles.maskedCode, { backgroundColor: theme.greenSoft }]}>
            <Words strong size={10} color={theme.green}>GW1:•••</Words>
          </View>
        </View>
      </Card>
      {!targets && (
        <Words muted size={13}>
          正在载入分享应用…
        </Words>
      )}
      {hasTargets && (
        <View style={styles.shareSection}>
          <Words heading strong size={15}>
            直接发给家人
          </Words>
          <View style={styles.shareTargets}>
            {targets.map(target => (
              <ShareDestination
                key={target.id}
                target={target}
                boxed={boxed}
                busy={busy}
                onPress={() => onShare(target.id)}
              />
            ))}
            {boxed && <ShareDestination boxed busy={busy} onPress={() => onShare()} />}
          </View>
        </View>
      )}
      <View style={layout.row}>
        <Button
          label="复制邀请口令"
          tone="primary"
          fill
          disabled={busy}
          icon={<Glyph name="copy" color={theme.onGreen} size={17} />}
          iconPosition="leading"
          onPress={onCopy}
        />
        {!boxed && <Button label="更多应用" fill disabled={busy} onPress={() => onShare()} />}
      </View>
      {!!error && (
        <Words color={theme.danger} size={13}>
          {error}
        </Words>
      )}
    </>
  );
}

export function FamilyInvitePanel({
  data,
  sync,
  shareOpen,
  onShareOpen,
  onShareClose,
}: {
  data: Data;
  sync: Controls;
  shareOpen: boolean;
  onShareOpen: () => void;
  onShareClose: () => void;
}) {
  const theme = useTheme();
  const prefs = data.settings[0];
  const invite = prefs?.familyHost?.invite;
  const [qr, setQr] = useState<{ token: string; uri: string }>();
  const [copied, setCopied] = useState<string>();
  const [wifi, setWifi] = useState<boolean>();
  const [destinations, setDestinations] = useState<FamilyShareDestinations>();
  const showCopied = !!invite && copied === invite.token;
  const needsDestinations = shareOpen || showCopied;
  useEffect(() => {
    if (!needsDestinations) return;
    let current = true;
    loadFamilyShareTargets()
      .then(items => {
        if (current) setDestinations(items);
      })
      .catch(() => {
        if (current) setDestinations({ targets: [], canOpenWeChat: false });
      });
    return () => { current = false; };
  }, [needsDestinations]);
  const seconds = useRemaining(invite?.expiry);
  const available = seconds > 0 && familyInviteAvailable(invite, Date.now());
  const activity =
    invite?.token === sync.inviteActivity?.token ? sync.inviteActivity : undefined;
  const joined = activity?.phase === 'joined';
  const joinedMessage = `${activity?.name || '家人'}已加入家庭组`;
  const currentQr = invite && qr?.token === invite.token ? qr.uri : undefined;
  const previewed = activity?.phase === 'preview';
  const prepare = async (replace = false) => {
    try {
      const connected = await sync.checkInviteWifi();
      setWifi(connected);
      if (!connected) return;
      if ((replace || !invite) && !(await sync.createInvite())) return;
      const generated = await sync.makeInviteQr();
      if (generated) setQr(generated);
    } catch {
      setWifi(false);
    }
  };
  const recheck = useEffectEvent(() => {
    if (!invite || familyInviteAvailable(invite, Date.now())) prepare();
  });
  useEffect(() => {
    recheck();
    const network = DeviceEventEmitter.addListener(
      'growFamilyWifiStatusChanged',
      (ready: boolean) => {
        if (ready && AppState.currentState === 'active') recheck();
        if (!ready) setWifi(false);
      },
    );
    return () => network.remove();
  }, []);
  const shared = data.babies.filter(baby =>
    prefs?.familyGroup?.babyIds.includes(baby.id),
  );
  const remaining = `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  const steps = [
    '邀请已就绪',
    previewed ? '家人正在查看邀请' : '等待家人查看邀请',
    '等待家人确认加入',
  ];
  const copy = async () => {
    if (!invite || !(await sync.copyInvite())) return;
    setCopied(invite.token);
    if (shareOpen) onShareClose();
  };
  if (shareOpen) {
    if (!available || wifi === false)
      return (
        <Card tone="cream">
          {joined && <Words strong>{joinedMessage}</Words>}
          <Words strong>
            {wifi === false ? '请先连接家庭 Wi-Fi' : '邀请码已失效'}
          </Words>
          <Button label="返回邀请页" tone="primary" onPress={onShareClose} />
        </Card>
      );
    return (
      <FamilyShareOptions
        name={prefs?.familyGroup?.name || '我的家庭'}
        remaining={remaining}
        targets={destinations?.targets}
        busy={sync.busy}
        error={sync.error}
        onCopy={copy}
        onShare={async targetId => {
          if (await sync.shareInvite(targetId)) onShareClose();
        }}
      />
    );
  }
  return (
    <>
      <Card tone="summary">
        <View style={layout.row}>
          <Image source={appIcon} style={styles.logo} />
          <View style={layout.grow}>
            <Words strong size={20}>
              {prefs?.familyGroup?.name || '我的家庭'}
            </Words>
            {!!shared.length && (
              <Words muted size={13}>
                共享宝宝 · {shared.map(babyName).join('、')}
              </Words>
            )}
          </View>
        </View>
        <Words size={13} color={theme.green}>
          {wifi
            ? '本机 Wi-Fi 已就绪，请家人连同一网络。'
            : '请两台手机连接同一 Wi-Fi。'}
        </Words>
      </Card>
      {invite && available && wifi !== false ? (
        <>
          {showCopied && (
            <View
              accessibilityLiveRegion="polite"
              style={[styles.copiedNotice, { backgroundColor: theme.green }]}
            >
              <View style={[styles.shareReminder, layout.grow]}>
                <Glyph name="check" size={16} color={theme.onGreen} />
                <View style={layout.grow}>
                  <Words strong size={13} color={theme.onGreen}>
                    {destinations?.canOpenWeChat
                      ? '已复制邀请口令，去微信粘贴即可'
                      : '已复制邀请口令，可以发给家人'}
                  </Words>
                </View>
              </View>
              {destinations?.canOpenWeChat && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="打开微信"
                  disabled={sync.busy}
                  onPress={sync.openInviteWeChat}
                  style={({ pressed }) => [styles.openWeChat, { opacity: pressed || sync.busy ? 0.6 : 1 }]}
                >
                  <Words strong size={12} color={theme.onGreen}>打开微信 ›</Words>
                </Pressable>
              )}
            </View>
          )}
          <Card style={styles.qrCard}>
            <Words strong>用家人的伴宝成长扫码</Words>
            {!!currentQr && (
              <Image
                accessibilityLabel="家庭邀请二维码"
                source={{ uri: currentQr }}
                style={styles.qr}
                resizeMode="contain"
              />
            )}
            {!!currentQr && (
              <Words strong size={13}>
                剩余 {remaining}
              </Words>
            )}
            {!currentQr && (
              <Words muted size={13}>
                {sync.busy ? '正在生成二维码…' : '也可以复制邀请码发给家人。'}
              </Words>
            )}
            <View style={layout.wrap}>
              <Button
                label="复制邀请口令"
                tone="primary"
                disabled={sync.busy}
                onPress={copy}
              />
              <Button label="分享" disabled={sync.busy} onPress={onShareOpen} />
            </View>
          </Card>
          <Card tone="summary">
            <View accessibilityLiveRegion="polite" style={layout.stack}>
              <Words heading strong size={17}>
                {joined
                  ? joinedMessage
                  : previewed
                  ? '家人已打开邀请'
                  : '等待对方加入'}
              </Words>
              {joined ? (
                <Words size={13}>其他家人仍可用这份邀请加入。</Words>
              ) : (
                <View
                  style={[
                    styles.steps,
                    { backgroundColor: theme.card, borderColor: theme.line },
                  ]}
                >
                  {steps.map((step, index) => {
                    const reached = index === 0 || (index === 1 && previewed);
                    return (
                      <View key={index} style={layout.row}>
                        <View
                          style={[
                            styles.step,
                            {
                              backgroundColor: reached
                                ? theme.green
                                : theme.surfaceSoft,
                            },
                          ]}
                          importantForAccessibility="no-hide-descendants"
                        >
                          <Words
                            strong
                            size={12}
                            color={reached ? theme.onGreen : theme.muted}
                          >
                            {index + 1}
                          </Words>
                        </View>
                        <Words strong={reached} muted={!reached} size={13}>
                          {step}
                        </Words>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
            <Words muted size={12}>
              请保持 Wi-Fi 在线，并打开伴宝成长。
            </Words>
          </Card>
          <Button
            label="重新生成邀请码"
            disabled={sync.busy}
            onPress={() => prepare(true)}
          />
        </>
      ) : (
        <Card tone="cream">
          {joined && <Words strong>{joinedMessage}</Words>}
          <Words strong>
            {wifi === false
              ? '请先连接家庭 Wi-Fi'
              : invite
              ? '邀请码已失效'
              : '准备家庭邀请'}
          </Words>
          <Button
            label={wifi === false || !invite ? '重试' : '重新生成邀请码'}
            tone="primary"
            disabled={sync.busy}
            onPress={() => prepare(!!invite && !available)}
          />
        </Card>
      )}
      {!!sync.error && <Words color={theme.danger}>{sync.error}</Words>}
    </>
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
  const currentText = useRef('');
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [name, setName] = useState('');
  const [confirmedInvite, setConfirmedInvite] = useState<{
    text: string;
    info: Extract<FamilyResponse, { status: 'preview' }>;
  }>();
  const [invalid, setInvalid] = useState('');
  const [connectionHelp, setConnectionHelp] = useState<{ wifi?: boolean }>();
  const preview = confirmedInvite?.text === text ? confirmedInvite.info : undefined;
  const seconds = useRemaining(preview?.expiresAt);
  const expired = !!preview?.expiresAt && seconds === 0;

  const editInvite = (value: string) => {
    currentText.current = value;
    setText(value);
    setInvalid('');
    setConnectionHelp(undefined);
    sync.clearError();
  };
  const inspect = async (invite: FamilyInvite, source: string) => {
    const info = await sync.inspectInvite(invite);
    if (currentText.current !== source) return;
    if (info) {
      setConfirmedInvite({ text: source, info });
      setConnectionHelp(undefined);
      return info;
    }
    const wifi = await sync.checkInviteWifi().catch(() => undefined);
    if (currentText.current === source) setConnectionHelp({ wifi });
  };
  const inspectAfterEdit = useEffectEvent(inspect);
  useEffect(() => {
    const invite = readFamilyInvitationCode(text);
    if (!invite) return;
    // Let the paste or edit finish before attempting a single read-only preview.
    previewTimer.current = setTimeout(() => inspectAfterEdit(invite, text), 400);
    return () => clearTimeout(previewTimer.current);
  }, [text]);

  const joinFamily = async () => {
    clearTimeout(previewTimer.current);
    const invite = readFamilyInvitationCode(text);
    if (!invite) {
      setInvalid('请扫码或粘贴完整的家庭邀请码');
      return;
    }
    const info = preview ?? (await inspect(invite, text));
    if (
      info &&
      currentText.current === text &&
      (await sync.join(invite, info, name))
    )
      onJoined();
  };

  return (
    <>
      <Card tone="summary">
        <Words muted size={13}>
          与邀请人连接同一 Wi-Fi，并请对方保持 App 打开。
        </Words>
        <View style={styles.joinInputRow}>
          <View style={layout.grow}>
            <Field
              label="家庭邀请码"
              placeholder="粘贴家人发来的邀请"
              value={text}
              onChangeText={editInvite}
              editable={!sync.busy}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={400}
              multiline
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="扫家人的二维码"
            disabled={sync.busy}
            onPress={async () => {
              clearTimeout(previewTimer.current);
              setInvalid('');
              setConnectionHelp(undefined);
              const code = await sync.scanInvite();
              if (code) editInvite(code);
            }}
            style={({ pressed }) => [
              styles.joinScan,
              {
                backgroundColor: theme.card,
                borderColor: theme.line,
                opacity: pressed || sync.busy ? 0.6 : 1,
              },
            ]}
          >
            <Glyph name="scan" color={theme.green} size={22} />
          </Pressable>
        </View>
      </Card>

      {preview && (
        <Card tone="summary">
          <Words heading strong size={19}>{preview.name}</Words>
          {!!preview.inviter && <Words size={13}>{preview.inviter}邀请你加入</Words>}
          <Words muted size={13}>
            共享宝宝 · {preview.babies.join('、') || '暂无档案'}
          </Words>
          <Words muted size={13}>
            加入后可同步照护、成长、计划和待办，也可合并本机旧记录。
          </Words>
        </Card>
      )}

      {!!(invalid || sync.error || expired) && (
        <Card tone="cream">
          <Words strong color={theme.danger}>
            {invalid || sync.error || '邀请已过期，请家人重新发一份。'}
          </Words>
          {!!connectionHelp && !!sync.error && sync.error !== familyInvitationUnavailable && (
            <Words size={13}>
              {connectionHelp.wifi === false
                ? '请连接家庭 Wi-Fi 后重试。'
                : '请让邀请人打开「邀请家人」，再点「加入家庭组」重试。'}
            </Words>
          )}
        </Card>
      )}

      <Card>
        <CaregiverChoices
          label="我在家庭里的称呼"
          value={name}
          onChange={setName}
          required
        />
        <Words muted size={12}>称呼会显示给其他家人，加入后可以修改。</Words>
      </Card>
      <Button
        label="加入家庭组"
        tone="primary"
        disabled={sync.busy || !text.trim() || !readCaregiverName(name) || expired}
        onPress={joinFamily}
      />
    </>
  );
}

const styles = StyleSheet.create({
  logo: { width: 50, height: 50, borderRadius: 13 },
  shareCard: { padding: 13, gap: 9, borderRadius: 19 },
  shareLogo: { width: 44, height: 44, borderRadius: 12 },
  shareTimer: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20, borderWidth: 1,
  },
  shareReminder: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sharePreview: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderRadius: 12,
  },
  maskedCode: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  shareSection: { gap: 7 },
  shareTargets: { flexDirection: 'row', gap: 6 },
  shareTarget: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
    gap: 3,
  },
  shareTargetCard: { minHeight: 80, borderWidth: 1, borderRadius: 14, paddingVertical: 7 },
  targetIcon: {
    width: 43, height: 43, borderRadius: 13, marginBottom: 2,
    borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center',
  },
  targetImage: { width: 37, height: 37 },
  copiedNotice: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingLeft: 11, paddingRight: 8, paddingVertical: 3, minHeight: 44, borderRadius: 13,
  },
  openWeChat: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  joinInputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  joinScan: {
    width: 48, height: 48, borderWidth: 1, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  qrCard: { alignItems: 'center' },
  steps: {
    gap: 8,
    padding: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  step: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qr: { width: 214, height: 214, maxWidth: '100%', backgroundColor: '#FFFFFF' },
});
