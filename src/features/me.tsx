import { Image, Pressable, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import {
  ageLabel,
  dateKey,
  formatMinute,
  minuteOf,
  babyName,
  groupMembers,
  groupName,
  type Appearance,
  type Baby,
  type BabyGroup,
  type Measurement,
  type Plan,
  type Settings,
} from '../domain/records';
import { Button, Card, layout, useTheme, Words } from '../ui/components';
import { installedAppVersion } from '../storage/local';
import { GlassTint, glassStyles } from '../ui/daylight-glass';
import { Glyph } from '../ui/icons';
import { BabyAvatar } from './baby-avatar';
import { GroupAvatars } from './baby-groups';
import { FamilyMemberAvatar } from './family-members';
import { dateHeading } from './overview';

const settingsTitleSize = 14.5;

export function MeView({
  babies,
  activeBaby,
  today,
  lastWeight,
  dueReminderCount,
  plans,
  settings,
  onSelectBaby,
  onOpenBabyPicker,
  onAddBaby,
  onEditBaby,
  onManageBabies,
  groups,
  activeGroupId,
  onManageGroups,
  onOpenReminders,
  onOpenFamilyGroup,
  onCreateFamilyGroup,
  onJoinFamilyGroup,
  onInviteFamily,
  onOpenPlans,
  onChangeAppearance,
  onChangePrecision,
  onOpenPerKindPrecision,
  onOpenData,
  onOpenVersion,
  supplementEnabled,
  onToggleSupplement,
  familyDiagnosticsEnabled,
  onTapVersionNumber,
  onFamilyDiagnosticsLayout,
  onOpenFamilyDiagnostics,
  onDismissFamilyNotice,
}: {
  babies: Baby[];
  activeBaby: Baby;
  today: string;
  lastWeight?: Measurement;
  dueReminderCount: number;
  plans: Plan[];
  settings: Settings;
  onSelectBaby: (id: string) => void;
  onOpenBabyPicker: () => void;
  onAddBaby: () => void;
  onEditBaby: (baby: Baby) => void;
  onManageBabies: () => void;
  groups: BabyGroup[];
  activeGroupId?: string;
  onManageGroups: () => void;
  onOpenReminders: () => void;
  onOpenFamilyGroup: () => void;
  onCreateFamilyGroup: () => void;
  onJoinFamilyGroup: () => void;
  onInviteFamily: () => void;
  onOpenPlans: () => void;
  onChangeAppearance: (appearance: Appearance) => void;
  onChangePrecision: (precision: 'hour' | 'minute') => void;
  onOpenPerKindPrecision: () => void;
  onOpenData: () => void;
  onOpenVersion: () => void;
  supplementEnabled?: boolean;
  onToggleSupplement?: (enabled: boolean) => void;
  familyDiagnosticsEnabled: boolean;
  onTapVersionNumber: () => void;
  onFamilyDiagnosticsLayout: () => void;
  onOpenFamilyDiagnostics: () => void;
  onDismissFamilyNotice: () => void;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const appVersion = installedAppVersion();
  const settingsRow = [
    styles.settingsRow,
    { minHeight: 64 + Math.max(0, fontScale - 1) * 72, borderTopColor: theme.line },
  ];
  const pendingDepartures = settings.familyDepartures?.filter(item => !item.noticeDismissed).length ?? 0;
  const currentAppearance: Appearance = settings.appearance ?? 'system';

  const familyGuest = settings.familyGuest;
  const familyGroup = familyGuest ?? settings.familyGroup;
  const familyBabies = familyGroup ? babies.filter(baby => familyGroup.babyIds.includes(baby.id)) : [];
  const familyNames = familyGuest
    ? [familyGuest.caregiverName, ...(familyGuest.people ?? []).filter(person => !person.self).map(person => person.name)]
    : [settings.familyGroup?.caregiverName || '我', ...(settings.familyHost?.members ?? []).filter(member => member.approved).map(member => member.name)];
  const lastFamilySync = familyGuest?.lastSync ?? Math.max(0, ...(settings.familyHost?.members ?? []).filter(member => member.approved).map(member => member.lastSync ?? 0));
  const syncedAt = lastFamilySync ? new Date(lastFamilySync) : undefined;
  const familyActive = !familyGuest || familyGuest.status === 'joined';
  const familyCount = familyGuest && !familyGuest.people
    ? '家庭成员'
    : `${familyNames.length} 位家人`;
  const familySummary = familyGuest?.status === 'removed'
    ? '已结束共享 · 宝宝记录仍保存在本机'
    : familyGuest?.status === 'pending'
    ? familyGuest.joinToken ? '等待连接管理员' : '等待管理员确认'
    : familyGroup
    ? `${familyCount}${familyBabies.length ? ` · 共享${familyBabies.map(babyName).join('、')}` : ''}`
    : '与家人共享宝宝的照护和成长记录';
  const previewGroup =
    groups.find(group => group.id === activeGroupId) ?? groups[0];
  const previewMembers = previewGroup ? groupMembers(previewGroup, babies) : [];
  const groupSummary = [
    '多宝同记',
    previewGroup && groupName(previewGroup, previewMembers),
    groups.length > 1 && `共 ${groups.length} 组`,
  ].filter(Boolean).join(' · ');
  const activeName = babyName(activeBaby);
  const isSingle = babies.length === 1;
  const hasMore = babies.length >= 3;
  const visibleBabies = !hasMore
    ? babies
    : babies.slice(0, 2).some(baby => baby.id === activeBaby.id)
    ? babies.slice(0, 2)
    : [babies[0], activeBaby];
  const hiddenBabyCount = babies.length - visibleBabies.length;

  const renderEqualBabyCard = (baby: Baby) => {
    const name = babyName(baby);
    const selected = baby.id === activeBaby.id;
    return (
      <View
        key={baby.id}
        style={[
          styles.equalCard,
          hasMore && styles.equalCardThree,
          {
            backgroundColor: selected ? theme.greenSoft : theme.card,
            borderColor: selected ? theme.green : theme.line,
          },
          theme.glass
            ? glassStyles.raised
            : !theme.isDark &&
              (selected ? styles.activeCardShadow : styles.idleCardShadow),
        ]}
      >
        {selected && theme.glass && <GlassTint tone="mint" radius={14} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            selected ? `${name}，当前宝宝` : `${name}，点击切换`
          }
          accessibilityHint={ageLabel(baby.birth, today)}
          accessibilityState={{ selected }}
          onPress={() =>
            (!selected || !!activeGroupId) && onSelectBaby(baby.id)
          }
          style={({ pressed }) => [
            styles.equalCardBody,
            hasMore && styles.equalCardBodyThree,
            { opacity: pressed && !selected ? 0.78 : 1 },
          ]}
        >
          <View style={[
            styles.avatarStage,
            { backgroundColor: selected ? theme.card : theme.greenSoft },
          ]}>
            <BabyAvatar
              avatar={baby.avatar}
              avatarPhoto={baby.avatarPhoto}
              sex={baby.sex}
              name={name}
              size={38}
            />
            {selected && (
              <View
                style={[
                  styles.avatarCheck,
                  hasMore && styles.avatarCheckThree,
                  {
                    backgroundColor: theme.green,
                    borderColor: theme.greenSoft,
                  },
                ]}
              >
                <Glyph
                  name="check"
                  size={hasMore ? 9 : 10}
                  color={theme.onGreen}
                />
              </View>
            )}
          </View>
          <View style={[styles.equalTextBlock, hasMore && styles.equalTextBlockThree]}>
            <Words
              strong
              size={hasMore ? 13.5 : 15}
              color={selected ? theme.green : theme.ink}
              numberOfLines={1}
            >
              {name}
            </Words>
            <Words muted size={hasMore ? 11.5 : 12} numberOfLines={1}>
              {ageLabel(baby.birth, today, 'short')}
            </Words>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`编辑 ${name}`}
          hitSlop={8}
          onPress={() => onEditBaby(baby)}
          style={({ pressed }) => [
            styles.cardEditBtn,
            hasMore && styles.cardEditBtnThree,
            {
              backgroundColor: selected ? theme.card : theme.surfaceSoft,
              opacity: pressed ? 0.68 : 1,
            },
          ]}
        >
          <Glyph
            name="edit"
            size={hasMore ? 11.5 : 12.5}
            color={selected ? theme.green : theme.muted}
          />
        </Pressable>
      </View>
    );
  };

  const renderMoreBabyCard = () => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`切换宝宝，另有 ${hiddenBabyCount} 位`}
      onPress={onOpenBabyPicker}
      style={({ pressed }) => [
        styles.equalCard,
        styles.equalCardThree,
        styles.moreBabyCard,
        {
          backgroundColor: theme.tinted,
          borderColor: theme.summaryBorder,
          opacity: pressed ? 0.78 : 1,
        },
      ]}
    >
      <View style={[styles.equalCardBody, styles.equalCardBodyThree]}>
        <View style={[styles.moreAvatarCircle, { backgroundColor: theme.card, borderColor: theme.line }]}>
          <Words strong size={15.5} color={theme.green}>+{hiddenBabyCount}</Words>
        </View>
        <View style={styles.equalTextBlockThree}>
          <Words strong size={13.5} color={theme.green} numberOfLines={1}>
            更多宝宝
          </Words>
          <Words muted size={11.5} numberOfLines={1}>
            共 {babies.length} 位 ›
          </Words>
        </View>
      </View>
    </Pressable>
  );

  return (
    <View style={layout.stack}>
      <View style={[layout.row, layout.space]}>
        <Words heading strong size={24}>
          我的
        </Words>
        <Button label="添加宝宝" pill onPress={onAddBaby} />
      </View>

      <View style={styles.sectionBlock}>
        <View style={[layout.row, layout.space]}>
          <View style={styles.babySectionHeading}>
            <Words strong size={15}>
              我的宝宝
            </Words>
            {babies.length > 1 && (
              <Words muted size={12}>
                共 {babies.length} 位
              </Words>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="管理档案"
            hitSlop={8}
            onPress={onManageBabies}
            style={({ pressed }) => [
              styles.manageBabies,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Words strong size={12.5} color={theme.green}>
              管理档案
            </Words>
          </Pressable>
        </View>

        {isSingle ? (
          <Card
            glassTone="mint"
            style={[
              styles.singleBabyCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.line,
              },
              !theme.isDark && !theme.glass && styles.idleCardShadow,
            ]}
          >
            <View
              style={[
                styles.singleAvatarHalo,
                { backgroundColor: theme.greenSoft },
              ]}
            >
              <BabyAvatar
                avatar={activeBaby.avatar}
                avatarPhoto={activeBaby.avatarPhoto}
                sex={activeBaby.sex}
                name={activeName}
                size={40}
              />
            </View>
            <View
              style={styles.singleBabyText}
              accessibilityLiveRegion="polite"
            >
              <Words strong size={18} numberOfLines={1}>
                {activeName}
              </Words>
              <Words muted size={12.5}>
                {ageLabel(activeBaby.birth, today, 'short')}
              </Words>
              {lastWeight && (
                <Words muted size={11.5} numberOfLines={1}>
                  最近体重 {lastWeight.weight} kg（
                  {dateHeading(lastWeight.date)}）
                </Words>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`编辑 ${activeName}`}
              onPress={() => onEditBaby(activeBaby)}
              style={({ pressed }) => [
                styles.inlineControl,
                { opacity: pressed ? 0.72 : 1 },
              ]}
            >
              <View
                style={[
                  styles.editPill,
                  {
                    backgroundColor: theme.surfaceSoft,
                    borderColor: theme.line,
                  },
                ]}
              >
                <Glyph name="edit" size={13} color={theme.green} />
                <Words strong size={12} color={theme.green}>
                  编辑
                </Words>
              </View>
            </Pressable>
          </Card>
        ) : (
          <View style={[styles.equalRow, hasMore && styles.equalRowThree]}>
            {visibleBabies.map(renderEqualBabyCard)}
            {hasMore && renderMoreBabyCard()}
          </View>
        )}
      </View>

      <Card tone={familyGroup ? 'summary' : 'card'} glassTone="mint">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="家庭组"
          accessibilityHint={familySummary}
          onPress={onOpenFamilyGroup}
          style={layout.row}
        >
          <View style={[styles.relationshipIcon, { backgroundColor: theme.card }]}>
            <Glyph name="home" size={18} color={theme.green} />
          </View>
          <View style={layout.grow}>
            <Words strong size={17}>{familyGroup?.name ?? '家庭组'}</Words>
            {familyGroup && familyActive ? (
              <View style={styles.familySummaryRow}>
                <Words size={12} muted>{familyCount}</Words>
                {!!familyBabies.length && (
                  <View style={styles.sharedBabyAvatars} importantForAccessibility="no-hide-descendants">
                    <Words size={11} muted>共享</Words>
                    {familyBabies.slice(0, 4).map(baby => (
                      <View key={baby.id} style={[styles.sharedBabyAvatar, { backgroundColor: theme.card }]}>
                        <BabyAvatar {...baby} name={babyName(baby)} size={24} />
                      </View>
                    ))}
                    {familyBabies.length > 4 && (
                      <Words size={11} muted>+{familyBabies.length - 4}</Words>
                    )}
                  </View>
                )}
              </View>
            ) : (
              <Words size={12} muted>{familySummary}</Words>
            )}
          </View>
          {!!familyGroup && <Words strong size={12} color={theme.green}>进入 ›</Words>}
        </Pressable>
        {familyGroup ? familyActive && (
          <View style={[layout.row, layout.space]}>
            <View style={layout.grow}>
              <View style={layout.wrap}>
                {familyNames.slice(0, 4).map((name, index) => (
                  <FamilyMemberAvatar key={`${name}-${index}`} name={name} color={index} compact />
                ))}
              </View>
              <Words muted size={12}>{syncedAt ? `上次成功同步 · ${dateHeading(dateKey(syncedAt))} ${formatMinute(minuteOf(syncedAt))}` : '等待首次同步'}</Words>
            </View>
            {!settings.familyGuest && <Button label="邀请家人" tone="primary" compact pill onPress={onInviteFamily} />}
          </View>
        ) : (
          <View style={layout.wrap}>
            <Button label="创建家庭组" tone="primary" onPress={onCreateFamilyGroup} />
            <Button label="加入家庭组" onPress={onJoinFamilyGroup} />
          </View>
        )}
      </Card>

      <View style={styles.bentoRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            dueReminderCount
              ? `宝宝待办，${dueReminderCount} 项待处理`
              : '宝宝待办'
          }
          onPress={onOpenReminders}
          style={({ pressed }) => [
            layout.grow,
            { opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <Card tone="cream" glassTone="cream" style={styles.bentoCard}>
            <View style={[layout.row, layout.space]}>
              <View style={[styles.bentoIco, { backgroundColor: theme.card }]}>
                <Glyph name="bell" color={theme.amber} />
              </View>
              {dueReminderCount > 0 && (
                <View
                  style={[styles.bentoBadge, { backgroundColor: theme.danger }]}
                >
                  <Text style={styles.bentoBadgeText}>
                    {dueReminderCount} 待办
                  </Text>
                </View>
              )}
            </View>
            <Words strong size={15}>
              宝宝待办
            </Words>
            <Words muted size={11.5}>
              儿保 · 疫苗 · 医保清单
            </Words>
          </Card>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="每日自动计划"
          onPress={onOpenPlans}
          style={({ pressed }) => [
            layout.grow,
            { opacity: pressed ? 0.78 : 1 },
          ]}
        >
          <Card tone="tinted" style={styles.bentoCard}>
            <View style={[layout.row, layout.space]}>
              <View style={[styles.bentoIco, { backgroundColor: theme.card }]}>
                <Glyph name="repeat" color={theme.green} />
              </View>
              <View
                style={[
                  styles.bentoBadge,
                  { backgroundColor: theme.greenSoft },
                ]}
              >
                <Words size={10.5} strong color={theme.green}>
                  {plans.length} 启用
                </Words>
              </View>
            </View>
            <Words strong size={15}>
              每日自动计划
            </Words>
            <Words muted size={11.5}>
              {activeGroupId ? '按当前分组生效' : '按当前宝宝生效'}
            </Words>
          </Card>
        </Pressable>
      </View>

      <Card style={styles.themeCard}>
        <View style={[layout.row, layout.space]}>
          <Words heading strong size={15.5}>
            主题与护眼外观
          </Words>
          <Words muted size={11.5}>
            可随时切换
          </Words>
        </View>
        <View style={styles.themeGrid}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="跟随系统"
            accessibilityState={{ selected: currentAppearance === 'system' }}
            onPress={() => onChangeAppearance('system')}
            style={[
              styles.themeTile,
              currentAppearance === 'system'
                ? styles.themeTileSelected
                : styles.themeTileIdle,
              {
                backgroundColor: theme.surfaceSoft,
                borderColor:
                  currentAppearance === 'system' ? theme.green : theme.line,
              },
            ]}
          >
            <View style={[styles.swatchCircle, styles.swatchSystem]} />
            <Words
              size={11.5}
              strong={currentAppearance === 'system'}
              color={currentAppearance === 'system' ? theme.green : theme.ink}
            >
              跟随系统
            </Words>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="暖白浅色"
            accessibilityState={{ selected: currentAppearance === 'light' }}
            onPress={() => onChangeAppearance('light')}
            style={[
              styles.themeTile,
              styles.themeTileLight,
              currentAppearance === 'light'
                ? styles.themeTileSelected
                : styles.themeTileIdle,
              {
                borderColor:
                  currentAppearance === 'light' ? theme.green : theme.line,
              },
            ]}
          >
            <View style={[styles.swatchCircle, styles.swatchLight]} />
            <Words
              size={11.5}
              strong={currentAppearance === 'light'}
              color="#1B2E26"
            >
              暖白浅色
            </Words>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="熊猫竹子"
            accessibilityState={{
              selected: currentAppearance === 'pandaBamboo',
            }}
            onPress={() => onChangeAppearance('pandaBamboo')}
            style={[
              styles.themeTile,
              styles.themeTilePanda,
              currentAppearance === 'pandaBamboo'
                ? styles.themeTilePandaSelected
                : styles.themeTilePandaIdle,
            ]}
          >
            <Image
              source={require('../assets/panda-bamboo.png')}
              resizeMode="contain"
              style={styles.themeTilePandaImage}
            />
            <Words
              size={11.5}
              strong={currentAppearance === 'pandaBamboo'}
              color="#1F5838"
            >
              熊猫竹子
            </Words>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="夜间暗色"
            accessibilityState={{ selected: currentAppearance === 'dark' }}
            onPress={() => onChangeAppearance('dark')}
            style={[
              styles.themeTile,
              styles.themeTileDark,
              currentAppearance === 'dark'
                ? styles.themeTileDarkSelected
                : styles.themeTileDarkIdle,
            ]}
          >
            <Glyph name="moon" color={theme.plum} />
            <Words
              size={11.5}
              strong={currentAppearance === 'dark'}
              color="#EDF3EE"
            >
              夜间暗色
            </Words>
          </Pressable>
        </View>
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="宝宝分组"
        accessibilityHint={groupSummary}
        onPress={onManageGroups}
        style={({ pressed }) => ({ opacity: pressed ? 0.76 : 1 })}
      >
        <Card tone="lilac" glassTone="lilac" style={styles.relationshipCard}>
          {previewMembers.length > 0 ? (
            <GroupAvatars members={previewMembers} size={24} maxVisible={2} />
          ) : (
            <View
              style={[styles.relationshipIcon, { backgroundColor: theme.card }]}
            >
              <Glyph name="group" size={18} color={theme.plum} />
            </View>
          )}
          <View style={styles.relationshipText}>
            <Words strong size={14.5}>
              宝宝分组
            </Words>
            <Words size={12} muted numberOfLines={1}>
              {groupSummary}
            </Words>
          </View>
          <Words strong size={12} color={theme.plum}>
            管理 ›
          </Words>
        </Card>
      </Pressable>

      <Card style={styles.settingsListCard}>
        {onToggleSupplement && (
          <View style={[settingsRow, styles.settingsFirstRow]}>
            <View style={layout.grow}>
              <Words strong size={14.5}>本机补奶提醒</Words>
              <Words muted size={11.5}>仅控制这台手机的通知和闹钟</Words>
            </View>
            <Switch
              accessibilityLabel="本机补奶提醒"
              value={supplementEnabled}
              onValueChange={onToggleSupplement}
              trackColor={{ false: theme.line, true: theme.green }}
            />
          </View>
        )}
        <View style={[settingsRow, !onToggleSupplement && styles.settingsFirstRow]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="按类别设置时间精度"
            accessibilityHint="默认值用于新增记录，睡眠计时始终按分钟"
            onPress={onOpenPerKindPrecision}
            style={({ pressed }) => [
              layout.grow,
              styles.inlineControl,
              { opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <Words strong size={14.5}>
              默认照护时间精度{' '}
              <Words muted size={14}>
                ›
              </Words>
            </Words>
            <Words muted size={11.5}>
              睡眠计时始终按分钟
            </Words>
          </Pressable>
          <View style={styles.precisionInline}>
            {(['hour', 'minute'] as const).map(precision => {
              const selected = settings.precision === precision;
              const label = precision === 'hour' ? '按小时' : '按分钟';
              return (
                <Pressable
                  key={precision}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  onPress={() => onChangePrecision(precision)}
                  style={({ pressed }) => [
                    styles.inlineControl,
                    { opacity: pressed ? 0.72 : 1 },
                  ]}
                >
                  <View
                    style={[
                      styles.precisionPill,
                      {
                        backgroundColor: selected
                          ? theme.green
                          : theme.surfaceSoft,
                      },
                    ]}
                  >
                    <Words
                      strong={selected}
                      size={12}
                      color={selected ? theme.onGreen : theme.ink}
                    >
                      {label}
                    </Words>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onOpenData}
          style={({ pressed }) => [
            settingsRow,
            { opacity: pressed ? 0.72 : 1 },
          ]}
        >
          <View style={layout.grow}>
            <Words strong size={settingsTitleSize}>
              加密备份、数据管理与隐私
            </Words>
            <Words muted size={11.5}>
              离线导出 · 从备份恢复 · 清除数据
            </Words>
          </View>
          <Words muted size={17}>
            ›
          </Words>
        </Pressable>
        {!!appVersion && (
          <View style={settingsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="版本信息"
              onPress={onOpenVersion}
              style={layout.grow}
            >
              <Words strong size={settingsTitleSize}>版本信息</Words>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="版本号"
              accessibilityHint={appVersion.version}
              onPress={onTapVersionNumber}
              hitSlop={10}
            >
              <Words muted size={13}>v{appVersion.version}</Words>
            </Pressable>
          </View>
        )}
        {familyDiagnosticsEnabled && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="家庭网络日志"
            onPress={onOpenFamilyDiagnostics}
            onLayout={onFamilyDiagnosticsLayout}
            style={({ pressed }) => [
              settingsRow,
              { opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <View style={layout.grow}>
              <Words strong size={settingsTitleSize}>家庭网络日志</Words>
            </View>
            <Words muted size={12}>记录中</Words>
            <Words muted size={17}>›</Words>
          </Pressable>
        )}
      </Card>
      {!!pendingDepartures && (
        <Card tone="cream">
          <View style={layout.row}>
            <View style={styles.familyNoticeText}>
              <Words strong size={13}>有 {pendingDepartures} 条家庭变更通知待送达</Words>
              <Words muted size={12}>请双方连同一 Wi-Fi 并打开伴宝成长。</Words>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="关闭家庭变更提示"
              onPress={onDismissFamilyNotice}
              style={({ pressed }) => [styles.dismissFamilyNotice, { opacity: pressed ? 0.55 : 1 }]}
            >
              <Glyph name="close" size={18} color={theme.muted} />
            </Pressable>
          </View>
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  familyNoticeText: { flex: 1, gap: 8 },
  dismissFamilyNotice: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  familySummaryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 7, rowGap: 3, marginTop: 3 },
  sharedBabyAvatars: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 3 },
  sharedBabyAvatar: { borderRadius: 14, padding: 1 },
  sectionBlock: { gap: 9 },
  babySectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  manageBabies: { paddingVertical: 5, justifyContent: 'center' },
  singleBabyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 17,
    borderWidth: 1,
  },
  singleAvatarHalo: {
    padding: 3,
    borderRadius: 999,
  },
  singleBabyText: { flex: 1, minWidth: 0, gap: 2 },
  inlineControl: { minHeight: 44, justifyContent: 'center' },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  equalRow: { flexDirection: 'row', gap: 10 },
  equalRowThree: { gap: 8 },
  equalCard: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 17,
    position: 'relative',
  },
  equalCardThree: { borderRadius: 15 },
  moreBabyCard: { borderStyle: 'dashed' },
  activeCardShadow: {
    boxShadow: '0 6px 16px #23614C1A',
  },
  idleCardShadow: {
    boxShadow: '0 3px 10px #1B2E260D',
  },
  equalCardBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 74,
    paddingVertical: 10,
    paddingHorizontal: 10,
    gap: 8,
  },
  equalCardBodyThree: {
    flexDirection: 'column',
    justifyContent: 'center',
    minHeight: 92,
    paddingVertical: 9,
    paddingHorizontal: 6,
    gap: 2,
  },
  avatarStage: { position: 'relative', padding: 2, borderRadius: 24 },
  avatarCheck: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCheckThree: { width: 17, height: 17, borderRadius: 9 },
  equalTextBlock: {
    flex: 1,
    minWidth: 0,
    paddingRight: 18,
    gap: 2,
  },
  equalTextBlockThree: {
    flex: 0,
    marginTop: 4,
    paddingRight: 0,
    alignItems: 'center',
    maxWidth: '100%',
    gap: 2,
  },
  cardEditBtn: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardEditBtnThree: { top: 6, right: 6, width: 24, height: 24, borderRadius: 12 },
  moreAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoRow: { flexDirection: 'row', gap: 10 },
  bentoCard: { padding: 13, gap: 6 },
  bentoIco: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoBadge: { paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 999 },
  bentoBadgeText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  themeCard: { gap: 10 },
  themeGrid: { flexDirection: 'row', gap: 7 },
  themeTile: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 74,
  },
  themeTileSelected: { borderWidth: 2 },
  themeTileIdle: { borderWidth: 1 },
  themeTileLight: { backgroundColor: '#FAF8F4' },
  themeTilePanda: { backgroundColor: '#EBF6E8' },
  themeTilePandaImage: { width: '100%', height: 44 },
  themeTilePandaSelected: { borderWidth: 2, borderColor: '#2A6A47' },
  themeTilePandaIdle: { borderWidth: 1, borderColor: '#D4E6D1' },
  themeTileDark: { backgroundColor: '#18241F' },
  themeTileDarkSelected: { borderWidth: 2, borderColor: '#A6DFC0' },
  themeTileDarkIdle: { borderWidth: 1, borderColor: '#2D4037' },
  swatchCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  swatchSystem: { backgroundColor: '#E6EFE8', borderColor: '#23614C' },
  swatchLight: { backgroundColor: '#FFF5E2', borderColor: '#C7771E' },
  relationshipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
    gap: 10,
    borderRadius: 16,
    minHeight: 58,
  },
  relationshipIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  relationshipText: { flex: 1, minWidth: 0, gap: 1 },
  settingsListCard: { padding: 0, gap: 0, overflow: 'hidden' },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  settingsFirstRow: { borderTopColor: 'transparent' },
  precisionInline: { flexDirection: 'row', gap: 6 },
  precisionPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
});
