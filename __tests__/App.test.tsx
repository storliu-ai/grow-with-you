import { useState, type ComponentProps } from 'react';
import {
  Image,
  Modal,
  NativeModules,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import {
  ageLabel,
  defaultSettings,
  dateKey,
  emptyData,
  offsetDate,
  timeLabel,
  type CareEvent,
  type Settings,
} from '../src/domain/records';
import { checklistTemplate } from '../src/domain/child-checklist';
import { supplementTime } from '../src/domain/supplement';
import {
  emptyFamilyHost,
} from '../src/domain/family-sync';
import { BabyAvatar } from '../src/features/baby-avatar';
import { FamilyInvitePanel } from '../src/features/family-invitation';
import { EventForm, toDraft } from '../src/features/forms';
import { BabyProfiles, LiveSleepBanner } from '../src/features/home';
import { NightGlow } from '../src/features/night-sleep';
import { dateHeading } from '../src/features/overview';
import {
  ReminderDetails,
  ReminderForm,
  TodayReminders,
} from '../src/features/reminders';
import {
  Statistics,
  type StatisticsSelection,
} from '../src/features/statistics';
import { DateCalendar } from '../src/features/date-calendar';
import {
  Button,
  darkTheme,
  lightTheme,
  pandaBambooTheme,
  Sheet,
  Words,
} from '../src/ui/components';
import { DaylightBackdrop } from '../src/ui/daylight-glass';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: import('react').ReactNode }) =>
    children,
  SafeAreaView: jest.requireActual('react-native').View,
}));

function findPressable(
  root: ReactTestRenderer.ReactTestInstance,
  label: string,
) {
  const byButton = root
    .findAllByType(Button)
    .find(
      item =>
        item.props.label === label || item.props.accessibilityLabel === label,
    );
  if (byButton) {
    return byButton;
  }
  return root
    .findAll(
      node =>
        node.props?.accessibilityLabel === label &&
        typeof node.props?.onPress === 'function',
    )
    .at(0);
}

function hasTabBar(root: ReactTestRenderer.ReactTestInstance) {
  return root.findAllByProps({ accessibilityRole: 'tablist' }).length > 0;
}

test('invitation stays shareable after a member joins and hides sharing when unavailable', async () => {
  jest.useFakeTimers();
  const originalFamilyPeer = NativeModules.GrowFamilyPeer;
  NativeModules.GrowFamilyPeer = {
    familyShareTargets: jest.fn().mockResolvedValue({
      targets: [{ id: 'qa/Receiver', name: '微信', subtitle: '发给朋友' }],
      canOpenWeChat: true,
    }),
  };
  let screen: ReactTestRenderer.ReactTestRenderer | undefined;
  try {
    const invite = { token: 'i'.repeat(43), expiry: Date.now() + 1000 };
    const onShareOpen = jest.fn();
    const onShareClose = jest.fn();
    const controls: ComponentProps<typeof FamilyInvitePanel>['sync'] = {
      busy: false, error: '', clearError: jest.fn(), createInvite: jest.fn(),
      makeInviteQr: jest.fn().mockResolvedValue({ token: invite.token, uri: 'test-qr' }),
      checkInviteWifi: jest.fn().mockResolvedValue(true),
      inviteActivity: undefined, scanInvite: jest.fn(),
      shareInvite: jest.fn().mockResolvedValue(true),
      openInviteWeChat: jest.fn(),
      copyInvite: jest.fn().mockResolvedValue(true),
      renameCaregiver: jest.fn(), memberRefresh: undefined, memberConnectionIssues: new Map(), changeMember: jest.fn(),
      inspectInvite: jest.fn(), join: jest.fn(), sync: jest.fn(), didSave: jest.fn(),
      refreshMembers: jest.fn(), closeMembership: jest.fn(), deleteFamily: jest.fn(), resolve: jest.fn(),
      dayImportResult: undefined, resolveDays: jest.fn(),
    };
    const view = (familyHost: NonNullable<Settings['familyHost']>, inviteActivity?: typeof controls.inviteActivity, shareOpen = false) => (
      <FamilyInvitePanel data={{ ...emptyData, settings: [{ ...defaultSettings, familyHost }] }} sync={{ ...controls, inviteActivity }} shareOpen={shareOpen} onShareOpen={onShareOpen} onShareClose={onShareClose} />
    );
    await ReactTestRenderer.act(async () => { screen = ReactTestRenderer.create(view({ ...emptyFamilyHost, invite })); });
    const hasText = (label: string) => screen!.root.findAllByType(Words).some(node => node.props.children === label);
    const press = (label: string) => ReactTestRenderer.act(async () => {
      await findPressable(screen!.root, label)!.props.onPress();
    });
    expect(hasText('等待对方加入')).toBe(true);
    expect(screen!.root.findAllByType(Modal)).toHaveLength(0);
    await press('分享');
    expect(onShareOpen).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => screen!.update(view({ ...emptyFamilyHost, invite }, undefined, true)));
    expect(hasText('直接发给家人')).toBe(true);
    expect(hasText('GW1:•••')).toBe(true);
    await press('微信');
    expect(controls.shareInvite).toHaveBeenCalledWith('qa/Receiver');
    expect(onShareClose).toHaveBeenCalledTimes(1);
    await press('更多应用');
    expect(controls.shareInvite).toHaveBeenLastCalledWith(undefined);
    await press('复制邀请口令');
    expect(onShareClose).toHaveBeenCalledTimes(3);
    await ReactTestRenderer.act(async () => screen!.update(view({ ...emptyFamilyHost, invite })));
    expect(hasText('已复制邀请口令，去微信粘贴即可')).toBe(true);
    await press('打开微信');
    expect(controls.openInviteWeChat).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => screen!.update(view({ ...emptyFamilyHost, invite }, { token: invite.token, phase: 'preview' })));
    expect(hasText('家人已打开邀请')).toBe(true);
    const joined = { token: invite.token, phase: 'joined', name: '奶奶' } as const;
    await ReactTestRenderer.act(async () => screen!.update(view({ ...emptyFamilyHost, invite: { ...invite, acceptedCount: 1 } }, joined)));
    expect(hasText('等待对方加入')).toBe(false);
    expect(hasText('奶奶已加入家庭组')).toBe(true);
    expect(findPressable(screen!.root, '分享')).toBeDefined();
    await ReactTestRenderer.act(async () => screen!.update(view({ ...emptyFamilyHost, invite: { ...invite, acceptedCount: 10 } }, joined, true)));
    expect(hasText('邀请码已失效')).toBe(true);
    expect(findPressable(screen!.root, '复制邀请口令')).toBeUndefined();
    expect(findPressable(screen!.root, '返回邀请页')).toBeDefined();
    await ReactTestRenderer.act(async () => screen!.update(view({ ...emptyFamilyHost, invite })));
    await ReactTestRenderer.act(async () => { jest.advanceTimersByTime(1000); });
    expect(hasText('邀请码已失效')).toBe(true);
    expect(findPressable(screen!.root, '复制邀请口令')).toBeUndefined();
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    NativeModules.GrowFamilyPeer = originalFamilyPeer;
    jest.useRealTimers();
  }
});

async function enterClockTime(
  root: ReactTestRenderer.ReactTestInstance,
  label: string,
  hour: string,
  minute: string,
) {
  for (const [part, value] of [
    ['小时', hour],
    ['分钟', minute],
  ]) {
    const input = root
      .findAllByType(TextInput)
      .find(node => node.props.accessibilityLabel === `${label} ${part}`)!;
    await ReactTestRenderer.act(async () => input.props.onChangeText(value));
  }
}

async function chooseCalendarDay(
  root: ReactTestRenderer.ReactTestInstance,
  from: string,
  to: string,
) {
  const calendar = root.findByType(DateCalendar);
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [year, month, day] = to.split('-').map(Number);
  const delta = (year - fromYear) * 12 + month - fromMonth;
  for (let i = 0; i < Math.abs(delta); i += 1) {
    const step = findPressable(calendar, delta < 0 ? '上个月' : '下个月')!;
    expect(step.props.disabled).toBe(false);
    await ReactTestRenderer.act(async () => step.props.onPress());
  }
  const suffix = to === dateKey() ? '，今天' : '';
  const button = findPressable(calendar, `${year} 年 ${month} 月 ${day} 日${suffix}`)!;
  expect(button.props.disabled).toBe(false);
  await ReactTestRenderer.act(async () => button.props.onPress());
}

test('first-run onboarding saves the chosen animal and sex', async () => {
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify(emptyData)),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const field = (label: string) =>
    screen.root
      .findAllByType(TextInput)
      .find(item => item.props.accessibilityLabel === label)!;
  const button = (label: string) =>
    screen.root.findAllByType(Button).find(item => item.props.label === label)!;
  expect(button('熊猫').props.selected).toBe(true);
  expect(button('小狗')).toBeDefined();
  expect(button('小马')).toBeDefined();
  await ReactTestRenderer.act(async () => {
    field('小名').props.onChangeText('点点');
    field('出生日期').props.onChangeText(dateKey());
    button('女').props.onPress();
    button('小猫').props.onPress();
  });
  expect(button('小猫').findByType(BabyAvatar).props.sex).toBe('female');
  await ReactTestRenderer.act(async () => button('保存档案').props.onPress());
  expect(applyChanges).not.toHaveBeenCalled();
  expect(screen.root.findAllByType(Words).some(node => node.props.children === '请填写宝宝姓名')).toBe(true);
  await ReactTestRenderer.act(async () => field('姓名').props.onChangeText('  林点点  '));
  await ReactTestRenderer.act(async () => button('小马').props.onPress());
  await ReactTestRenderer.act(async () => button('保存档案').props.onPress());
  expect(JSON.parse(applyChanges.mock.calls[0][0])[0]).toMatchObject({
    table: 'babies',
    value: { name: '林点点', nickname: '点点', avatar: 'horse', sex: 'female' },
  });
  expect(screen.root.findByType(BabyAvatar).props).toMatchObject({
    avatar: 'horse',
    sex: 'female',
  });
  await ReactTestRenderer.act(async () => screen.unmount());
});

test('an album photo replaces an animal avatar and can be replaced by an animal again', async () => {
  const photo = 'ZmFrZS1qcGVn';
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            birth: dateKey(),
            sex: 'female',
            avatar: 'redPanda',
            checklistAdded: true,
          },
        ],
      }),
    ),
    selectAvatarPhoto: jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(photo),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const button = (label: string) =>
    screen.root.findAllByType(Button).find(item => item.props.label === label)!;
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  await press('我的');
  await press('编辑 宝宝');
  await press('从相册选照片');
  expect(button('熊猫').props.selected).toBe(true);
  await press('从相册选照片');
  expect(button('更换照片').props.selected).toBe(true);
  await press('保存档案');
  expect(JSON.parse(applyChanges.mock.calls[0][0])[0].value).toMatchObject({
    avatarPhoto: photo,
  });
  expect(screen.root.findByType(BabyAvatar).props).toMatchObject({
    avatarPhoto: photo,
    sex: 'female',
  });
  await press('我的');
  await press('编辑 宝宝');
  expect(button('更换照片').props.selected).toBe(true);
  await press('小猫');
  await press('保存档案');
  const saved = JSON.parse(applyChanges.mock.calls[1][0])[0].value;
  expect(saved.avatar).toBe('kitten');
  expect(saved).not.toHaveProperty('avatarPhoto');
  await ReactTestRenderer.act(async () => screen.unmount());
});

test('sleep quick records ignore repeated taps and confirm a short timer before cancelling', async () => {
  jest.useFakeTimers({
    doNotFake: [
      'setImmediate',
      'clearImmediate',
      'queueMicrotask',
      'nextTick',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
    ],
  });
  const start = new Date();
  start.setSeconds(5, 0);
  jest.setSystemTime(start);
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            nickname: '',
            birth: dateKey(),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const button = (label: string) =>
    screen.root.findAllByType(Button).find(item => item.props.label === label)!;
  const color = (label: string) =>
    StyleSheet.flatten(
      button(label)
        .findAllByType(View)
        .find(item => item.props.accessibilityLabel === label)!.props.style,
    ).backgroundColor;
  const press = (label: string) =>
    ReactTestRenderer.act(async () => button(label).props.onPress());
  try {
    expect(color('睡着了')).toBe(lightTheme.sleepButton);
    await ReactTestRenderer.act(async () => {
      const startSleep = button('睡着了').props.onPress;
      await Promise.all([startSleep(), startSleep()]);
    });
    expect(applyChanges).toHaveBeenCalledTimes(1);
    expect(color('醒了')).toBe(lightTheme.wakeButton);

    jest.setSystemTime(start.getTime() + 2000);
    await press('醒了');
    expect(
      screen.root
        .findAllByType(Words)
        .some(item => item.props.children === '睡眠刚开始'),
    ).toBe(true);
    expect(applyChanges).toHaveBeenCalledTimes(1);
    expect(button('继续计时').props.tone).toBe('primary');
    expect(button('取消计时').props.tone).toBe('danger');
    expect(hasTabBar(screen.root)).toBe(false);
    await press('继续计时');
    expect(hasTabBar(screen.root)).toBe(true);
    expect(color('醒了')).toBe(lightTheme.wakeButton);

    jest.setSystemTime(start.getTime() + 3000);
    await press('醒了');
    await ReactTestRenderer.act(async () =>
      screen.root.findByType(Modal).props.onRequestClose(),
    );
    expect(button('取消计时')).toBeUndefined();
    expect(applyChanges).toHaveBeenCalledTimes(1);

    jest.setSystemTime(start.getTime() + 4000);
    await press('醒了');
    await ReactTestRenderer.act(async () => {
      const cancelTimer = button('取消计时').props.onPress;
      cancelTimer();
      cancelTimer();
    });
    expect(applyChanges).toHaveBeenCalledTimes(2);
    const cancelled = JSON.parse(applyChanges.mock.calls[1][0])[0].value;
    expect(cancelled).toMatchObject({ kind: 'sleep', deleted: true });
    expect(cancelled.endMinute).toBeUndefined();
    expect(color('睡着了')).toBe(lightTheme.sleepButton);

    jest.setSystemTime(start.getTime() + 5000);
    await press('睡着了');
    jest.setSystemTime(start.getTime() + 70_000);
    await press('醒了');
    const finished = JSON.parse(applyChanges.mock.calls[3][0])[0].value;
    expect(finished).toMatchObject({ kind: 'sleep', running: false });
    expect(finished.endMinute).toEqual(expect.any(Number));
    expect(color('睡着了')).toBe(lightTheme.sleepButton);
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
    jest.useRealTimers();
  }
});

test('reminders move between pending and confirmed while keeping urgency counts current', async () => {
  const today = dateKey();
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            birth: today,
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
        reminders: [
          { id: 'late1', title: '首条逾期', date: offsetDate(today, -2) },
          { id: 'late2', title: '第二条逾期', date: offsetDate(today, -1) },
          { id: 'due', title: '当日体检', date: today },
          { id: 'future', title: '下周预约', date: offsetDate(today, 7) },
          { id: 'done', title: '完成事项', date: today, completed: true },
        ].map(item => ({ ...item, babyId: 'baby' })),
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const hasText = (label: string) =>
    screen.root.findAll(node => node.props.children === label).length > 0;
  const button = (label: string, root = screen.root) =>
    root.findAllByType(Button).find(item => item.props.label === label)!;
  const press = (label: string, root = screen.root) =>
    ReactTestRenderer.act(async () =>
      findPressable(root, label)!.props.onPress(),
    );
  expect(hasText('已逾期 2 项')).toBe(true);
  expect(hasText('今天到期 1 项')).toBe(true);
  expect(hasText('首条逾期')).toBe(true);
  expect(hasText('当日体检')).toBe(true);
  expect(hasText('第二条逾期')).toBe(false);
  expect(hasText('下周预约')).toBe(false);

  expect(hasTabBar(screen.root)).toBe(true);
  await press('全部待办');
  expect(hasTabBar(screen.root)).toBe(false);
  expect(button('待处理 4').props.selected).toBe(true);
  expect(button('已完成 1').props.selected).toBe(false);
  await press('0–6 岁推荐');
  expect(
    findPressable(screen.root, '0–6 岁推荐')?.props.accessibilityState.selected,
  ).toBe(true);
  expect(hasText('官方来源')).toBe(true);
  await press('待处理 4');
  expect(findPressable(screen.root, '选择 当日体检')).toBeUndefined();
  expect(findPressable(screen.root, '确认完成')).toBeUndefined();
  await press('多选');
  await press('选择 当日体检');
  expect(applyChanges).not.toHaveBeenCalled();
  await press('确认完成');
  await press('撤销');
  expect(hasText('当日体检')).toBe(true);
  await press('多选');
  await press('选择 当日体检');
  await press('确认完成');
  expect(hasText('当日体检')).toBe(false);
  expect(hasText('今天到期 1 项')).toBe(false);
  await press('已完成 2');
  expect(hasText('完成事项')).toBe(true);
  expect(hasText('当日体检')).toBe(true);
  expect(hasText('首条逾期')).toBe(false);
  await press('返回');
  expect(hasTabBar(screen.root)).toBe(true);
  await press('我的');
  expect(findPressable(screen.root, '宝宝待办，2 项待处理')).toBeDefined();
  await press('宝宝待办，2 项待处理');
  expect(hasTabBar(screen.root)).toBe(false);
  expect(hasText('首条逾期')).toBe(true);
  expect(hasText('当日体检')).toBe(false);
  await press('已完成 2');
  await press('多选');
  await press('选择 当日体检');
  await press('确认移回');
  expect(hasText('当日体检')).toBe(false);
  await press('待处理 4');
  expect(hasText('当日体检')).toBe(true);
  expect(hasText('今天到期')).toBe(true);
  await ReactTestRenderer.act(async () => screen.unmount());
});

test('home previews two reminders above the sleep timer and shows the full count', async () => {
  const today = dateKey();
  const measure = jest
    .spyOn(View.prototype, 'measureInWindow')
    .mockImplementation(callback => callback(0, 0, 360, 700))
    .mockImplementationOnce(callback => callback(18, 32, 139, 46));
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  const babies = ['团子', '米粒', '豆豆'].map((name, index) => ({
    id: String(index),
    name,
    birth: offsetDate(today, -40),
    sex: 'unknown',
    checklistAdded: true,
  }));
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies,
        reminders: [
          ...babies.map(({ id, name }) => ({
            id: `reminder-${id}`,
            title: `${name}体检`,
            babyId: id,
            date: today,
          })),
          ...Array.from({ length: 5 }, (_, index) => ({
            id: `future-${index}`,
            title: `下周待办 ${index + 1}`,
            babyId: babies[0].id,
            date: offsetDate(today, 7),
          })),
        ],
        events: [
          {
            id: 'sleep',
            babyId: '0',
            kind: 'sleep',
            date: today,
            minute: 0,
            precision: 'minute',
            source: 'actual',
            running: true,
          },
        ],
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const homeSections = () =>
    screen.root.findAll(
      node => node.type === TodayReminders || node.type === LiveSleepBanner,
    );
  const hasWord = (words: string) =>
    screen.root
      .findAllByType(Words)
      .some(node => node.props.children === words);
  try {
    expect(homeSections().map(node => node.type)).toEqual([
      TodayReminders,
      LiveSleepBanner,
    ]);
    expect(findPressable(screen.root, '宝宝待办，3 项到期')).toBeDefined();
    expect(
      screen.root
        .findByType(TodayReminders)
        .findAllByType(BabyAvatar)
        .map(node => node.props.name),
    ).toEqual(['团子', '米粒']);
    expect(hasWord('全部 8 项 ›')).toBe(true);
    expect(hasWord('豆豆体检')).toBe(false);

    await press('切换宝宝，当前团子，另有 2 位');
    await press(`米粒，${ageLabel(babies[1].birth, today)}`);
    expect(homeSections().map(node => node.type)).toEqual([TodayReminders]);
    expect(hasWord('团子体检')).toBe(true);
    expect(hasWord('米粒体检')).toBe(true);
    expect(hasWord('豆豆体检')).toBe(false);
    await press('全部待办');
    await press('查看 豆豆体检，豆豆');
    expect(hasWord('待办详情')).toBe(true);
    await press('编辑');
    expect(hasWord('编辑待办')).toBe(true);
    await press('保存提醒');
    const writes = applyChanges.mock.calls.flatMap(([value]) =>
      JSON.parse(value),
    );
    expect(writes.find(row => row.id === 'reminder-2')?.value.babyId).toBe('2');
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
    measure.mockRestore();
  }
});

test('the new supplement form saves the current feed and links its reminder in one write', async () => {
  const today = dateKey();
  const feed: CareEvent = {
    id: 'nursing', babyId: 'baby', kind: 'breast', source: 'actual',
    date: offsetDate(today, -1), minute: 1200, precision: 'minute', duration: 15,
  };
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify({
      ...emptyData,
      babies: [{ id: 'baby', name: '团子', birth: offsetDate(today, -30), sex: 'unknown', checklistAdded: true }],
      events: [feed],
    })),
    applyChanges,
    getSupplementDevice: jest.fn().mockResolvedValue({
      deviceId: 'this-phone', notifications: true, exactAlarms: true,
    }),
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  const press = (label: string) =>
    ReactTestRenderer.act(async () => findPressable(screen.root, label)!.props.onPress());
  try {
    await ReactTestRenderer.act(async () => { screen = ReactTestRenderer.create(<App />); });
    await press('喂养');
    await press('配方奶（奶粉）');
    const supplementSwitch = screen.root.findAllByType(Switch).find(
      node => node.props.accessibilityLabel === '设置这次补奶提醒',
    );
    expect(supplementSwitch?.props.value).toBe(false);
    await ReactTestRenderer.act(async () => {
      await supplementSwitch!.props.onValueChange(true);
    });
    await press('修改精确时间和备注');
    const note = screen.root.findAllByType(TextInput).find(
      input => input.props.accessibilityLabel === '备注（选填）',
    );
    expect(note).toBeDefined();
    await ReactTestRenderer.act(async () => note!.props.onChangeText('本次喂养'));
    await press('修改精确时间和备注');
    await press('闹钟');
    await press('选择喂养时段，可多选');
    expect(screen.root.findAllByType(Sheet).some(
      sheet => sheet.props.title === '选择喂养时段',
    )).toBe(true);
    await press('返回单笔');
    expect(findPressable(screen.root, '闹钟')?.props.accessibilityState.checked).toBe(true);
    const presets = screen.root.findAllByType(ScrollView).find(node =>
      node.props.horizontal && findPressable(node, '不记奶量'),
    );
    expect(presets).toBeDefined();
    for (const amount of [90, 120, 150, 180]) {
      expect(findPressable(presets!, `${amount} mL`)).toBeDefined();
    }
    await press('不记奶量');
    const saveButton = () => screen.root.findAllByType(Button).find(node =>
      node.props.label?.startsWith('保存 · ') && node.props.label.endsWith('补奶提醒'),
    )!;
    expect(saveButton().props.label).not.toContain('mL');
    expect(screen.root.findByType(Sheet).props.footer).toBeDefined();
    await press('闹钟');
    expect(findPressable(screen.root, '闹钟')?.props.accessibilityState.checked).toBe(true);
    expect(findPressable(screen.root, '通知提醒')?.props.accessibilityState.checked).toBe(false);
    await press('90 mL');
    const before = Date.now();
    expect(saveButton().props.label).toMatch(/^保存 · 90 mL · .+ 补奶提醒$/);
    await ReactTestRenderer.act(async () => saveButton().props.onPress());
    expect(applyChanges).toHaveBeenCalledTimes(1);
    const written = JSON.parse(applyChanges.mock.calls[0][0]);
    const actual = written.find((row: { table: string }) => row.table === 'events').value;
    const reminder = written.find((row: { table: string }) => row.table === 'reminders').value;
    expect(actual).toMatchObject({ kind: 'formula', source: 'actual', amount: 90, note: '本次喂养' });
    expect(reminder).toMatchObject({
      babyId: feed.babyId, supplement: {
        feedId: actual.id, mode: 'alarm', deviceId: 'this-phone',
      },
    });
    expect(reminder.supplement.expectedAmount).toBeUndefined();
    expect(reminder.supplement.at).toBeGreaterThanOrEqual(before + 20 * 60000);
    expect(reminder.supplement.at).toBeLessThanOrEqual(Date.now() + 20 * 60000);
    expect(findPressable(screen.root, '开启提醒')).toBeUndefined();
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
  }
});

test.each([
  ['scheduled', '取消提醒'],
  ['elapsed', '关闭提醒'],
  ['elapsed', '再次提醒'],
] as const)(
  'the home supplement editor handles a %s reminder with %s',
  async (state, action) => {
    const scheduled = state === 'scheduled';
    const today = dateKey();
    const at = Date.now() + (scheduled ? 600_000 : -600_000);
    const applyChanges = jest.fn().mockResolvedValue(undefined);
    const reminder = {
      id: 'supplement-baby',
      babyId: 'baby',
      title: '补奶提醒',
      supplement: {
        at,
        mode: 'notification',
        expectedAmount: scheduled ? undefined : 60,
        deviceId: 'this-phone',
        token: 'old-schedule',
      },
    };
    NativeModules.GrowLocalData = {
      read: jest.fn().mockResolvedValue(JSON.stringify({
        ...emptyData,
        babies: [{ id: 'baby', name: '团子', birth: offsetDate(today, -30), sex: 'unknown', checklistAdded: true }],
        events: [{ id: 'last-bottle', babyId: 'baby', kind: 'bottle', date: today, minute: 0, precision: 'minute', source: 'actual', amount: 70 }],
        reminders: [reminder],
      })),
      applyChanges,
      getSupplementDevice: jest.fn().mockResolvedValue({
        deviceId: 'this-phone', notifications: true, exactAlarms: true,
      }),
    };
    let screen!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => { screen = ReactTestRenderer.create(<App />); });
      const homeLabel = `${supplementTime(at)} 补奶提醒${scheduled ? '' : '，已提醒'}`;
      const switchControl = () => screen.root.findAllByType(Switch).find(
        node => node.props.accessibilityLabel === '设置这次补奶提醒',
      )!;
      const milkAmount = () => screen.root.findAllByProps({ accessibilityLabel: '奶量滑条' })
        .find(node => node.props.accessibilityValue)?.props.accessibilityValue.text;
      await ReactTestRenderer.act(async () => findPressable(screen.root, '喂养')!.props.onPress());
      expect(switchControl().props.value).toBe(false);
      expect(milkAmount()).toBe('70 mL');
      await ReactTestRenderer.act(async () => switchControl().props.onValueChange(true));
      expect(milkAmount()).toBe('70 mL');
      await ReactTestRenderer.act(async () => switchControl().props.onValueChange(false));
      expect(switchControl().props.value).toBe(false);
      expect(milkAmount()).toBe('70 mL');
      expect(applyChanges).not.toHaveBeenCalled();
      await ReactTestRenderer.act(async () => screen.root.findByType(Sheet).props.onClose());
      await ReactTestRenderer.act(async () => findPressable(screen.root, homeLabel)!.props.onPress());
      expect(switchControl().props.value).toBe(true);
      expect(milkAmount()).toBe(scheduled ? '0 mL' : '60 mL');
      expect(findPressable(screen.root, '已补完')).toBeUndefined();
      const cancel = findPressable(screen.root, '取消提醒');
      const dismiss = findPressable(screen.root, '关闭提醒');
      const repeat = screen.root.findAllByType(Button).find(node => node.props.label.startsWith('再次提醒 · '));
      if (scheduled) {
        expect(repeat).toBeUndefined();
        expect(dismiss).toBeUndefined();
        expect(findPressable(screen.root, '保存修改')).toBeDefined();
      } else {
        expect(cancel).toBeUndefined();
        expect(dismiss).toBeDefined();
        expect(repeat).toBeDefined();
      }
      if (action === '再次提醒') {
        await ReactTestRenderer.act(async () => repeat!.props.onPress());
        const changes = JSON.parse(applyChanges.mock.calls[0][0]);
        const next = changes.find((row: { table: string }) => row.table === 'reminders').value;
        expect(next).toMatchObject({ id: reminder.id, supplement: { mode: 'notification', expectedAmount: 60 } });
        expect(next.supplement.token).not.toBe(reminder.supplement.token);
        expect(next.supplement.at).toBeGreaterThan(Date.now());
        expect(changes.some((row: { table: string }) => row.table === 'events')).toBe(false);
      } else {
        await ReactTestRenderer.act(async () => findPressable(screen.root, action)!.props.onPress());
        expect(JSON.parse(applyChanges.mock.calls[0][0])).toEqual([{ table: 'reminders', id: reminder.id }]);
        expect(findPressable(screen.root, homeLabel)).toBeUndefined();
      }
      expect(applyChanges).toHaveBeenCalledTimes(1);
      expect(screen.root.findAllByType(Sheet)).toHaveLength(0);
    } finally {
      await ReactTestRenderer.act(async () => screen?.unmount());
    }
  },
);

test('a synced supplement is quiet by default and a linked feed completes it with the actual milk kind', async () => {
  const today = dateKey();
  const device = { deviceId: 'new-phone', notifications: true, exactAlarms: true };
  const setSupplementEnabled = jest.fn().mockResolvedValue({ ...device, enabled: true });
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  const feed: CareEvent = {
    id: 'first-milk', babyId: 'baby', kind: 'formula', source: 'actual',
    date: today, minute: 0, precision: 'minute', amount: 120,
  };
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify({
      ...emptyData,
      babies: [{ id: 'baby', name: '团子', birth: offsetDate(today, -30), sex: 'unknown', checklistAdded: true }],
      events: [feed],
      reminders: [{
        id: 'supplement-baby', babyId: 'baby', title: '补奶提醒',
        supplement: {
          at: Date.now() + 20 * 60000, feedId: feed.id, mode: 'notification',
          expectedAmount: 60, deviceId: 'other-phone', token: 'family-schedule',
        },
      }],
    })),
    applyChanges,
    getSupplementDevice: jest.fn().mockResolvedValue(device),
    setSupplementEnabled,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  const press = (label: string) =>
    ReactTestRenderer.act(async () => findPressable(screen.root, label)!.props.onPress());
  try {
    await ReactTestRenderer.act(async () => { screen = ReactTestRenderer.create(<App />); });
    await press('开启提醒');
    expect(setSupplementEnabled).toHaveBeenCalledWith(true);
    expect(findPressable(screen.root, '开启提醒')).toBeUndefined();
    await press('我的');
    expect(screen.root.findAllByType(Switch).find(node =>
      node.props.accessibilityLabel === '本机补奶提醒',
    )?.props.value).toBe(true);
    await press('首页');
    await press('喂养');
    await press('本次是补奶');
    await press('瓶装母乳');
    await press('90 mL');
    await press('保存 · 90 mL');
    const written = JSON.parse(applyChanges.mock.calls[0][0]);
    expect(written.find((row: { table: string }) => row.table === 'events').value).toMatchObject({
      kind: 'bottle', amount: 90, supplement: { feedId: feed.id },
    });
    expect(written.find((row: { table: string }) => row.table === 'reminders').value).toMatchObject({
      id: 'supplement-baby', completed: true,
    });
    await press('记录');
    expect(screen.root.findAllByType(Words).map(node => node.props.children)).toContain('同一顿喂养');
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
  }
});

test('a to-do can be sent to the calendar and saved with a notification time', async () => {
  const today = dateKey();
  const dueDate = offsetDate(today, 7);
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  const addReminderToCalendar = jest.fn().mockResolvedValue(true);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            birth: today,
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
      }),
    ),
    addReminderToCalendar,
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () => {
      await findPressable(screen.root, label)!.props.onPress();
    });
  await press('设置提醒');
  await press('添加待办');
  await press('儿童体检');
  await press('选择提醒日期');
  await chooseCalendarDay(screen.root, today, dueDate);
  await press('提前 3 天');
  await enterClockTime(screen.root, '通知时间', '08', '30');
  await press('添加到手机日历');
  expect(addReminderToCalendar).toHaveBeenCalledWith('儿童体检', dueDate, -1);
  expect(applyChanges).not.toHaveBeenCalled();
  await press('保存提醒');
  expect(JSON.parse(applyChanges.mock.calls[0][0])[0]).toMatchObject({
    table: 'reminders',
    value: {
      title: '儿童体检',
      date: dueDate,
      notification: { daysBefore: 3, minute: 510 },
    },
  });
  await ReactTestRenderer.act(async () => screen.unmount());
});

test('a shared to-do is saved in one write and completes independently for each baby', async () => {
  const today = dateKey();
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        settings: [
          {
            ...defaultSettings,
            active: '0',
            activeGroup: 'twins',
            babyGroups: [{ id: 'twins', name: '双胞胎', babyIds: ['0', '1'] }],
          },
        ],
        babies: ['团子', '米粒', '豆豆'].map((name, index) => ({
          id: String(index),
          name,
          birth: today,
          sex: 'unknown',
          checklistAdded: true,
        })),
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () => {
      await findPressable(screen.root, label)!.props.onPress();
    });
  const writes = (index: number) =>
    JSON.parse(applyChanges.mock.calls[index][0]);
  try {
    await press('设置提醒');
    await press('添加待办');
    const form = screen.root.findByType(ReminderForm);
    expect(findPressable(form, '双胞胎')).toBeUndefined();
    const selected = (label: string) =>
      findPressable(form, label)?.props.accessibilityState.selected;
    expect(selected('米粒')).toBe(true);
    expect(selected('豆豆')).toBe(false);
    await press('儿童体检');
    await press('选择提醒日期');
    await chooseCalendarDay(screen.root, today, offsetDate(today, 7));
    await press('提前 3 天');
    await press('保存提醒');
    const [first, second] = writes(0);
    expect(writes(0)).toHaveLength(2);
    expect(first.value.batchId).toBeTruthy();
    expect(second.value).toMatchObject({
      batchId: first.value.batchId,
      babyId: '1',
      notification: first.value.notification,
    });
    expect(findPressable(screen.root, '查看 儿童体检')).toBeDefined();
    expect(findPressable(screen.root, '儿童体检，团子')).toBeUndefined();
    await press('多选');
    await press('儿童体检，团子');
    expect(
      findPressable(screen.root, '选择 儿童体检')?.props.accessibilityState
        .checked,
    ).toBe('mixed');
    expect(applyChanges).toHaveBeenCalledTimes(1);
    await press('确认完成');
    expect(writes(1)).toHaveLength(1);
    expect(writes(1)[0].value).toMatchObject({ babyId: '0', completed: true });
    expect(findPressable(screen.root, '确认完成')).toBeUndefined();
    await press('米粒');
    await press('多选');
    await press('选择 儿童体检');
    await press('确认完成');
    expect(writes(2)).toHaveLength(1);
    expect(writes(2)[0].value).toMatchObject({ babyId: '1', completed: true });
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('to-do details can complete one baby or finish the remaining babies in one action', async () => {
  const today = dateKey();
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  const babies = ['团子', '米粒', '豆豆'].map((name, index) => ({
    id: String(index),
    name,
    birth: today,
    sex: 'unknown',
  }));
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies,
        reminders: babies.map(baby => ({
          id: `outing-${baby.id}`,
          babyId: baby.id,
          batchId: 'outing',
          title: '儿童体检',
          date: today,
        })),
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string, root = screen.root) =>
    ReactTestRenderer.act(async () =>
      findPressable(root, label)!.props.onPress(),
    );
  const writes = (
    index: number,
  ): Array<{ value: { babyId: string; completed: boolean } }> =>
    JSON.parse(applyChanges.mock.calls[index][0]);
  try {
    await press('全部待办');
    await press('完成 团子，儿童体检');
    expect(writes(0).map(row => row.value.babyId)).toEqual(['0']);
    await press('全部完成，儿童体检');
    expect(writes(1).map(row => row.value.babyId)).toEqual(['1', '2']);
    await press('撤销');
    expect(writes(2).map(row => row.value.babyId)).toEqual(['1', '2']);
    await press('查看 儿童体检');
    const details = screen.root.findByType(ReminderDetails);
    await press('移回待处理 团子', details);
    applyChanges.mockClear();
    await press('完成 团子', details);
    expect(writes(0).map(row => row.value.babyId)).toEqual(['0']);
    expect(findPressable(screen.root, '移回待处理 团子')).toBeDefined();
    expect(findPressable(screen.root, '完成 米粒')).toBeDefined();
    await press('全部完成', details);
    expect(writes(1).map(row => row.value.babyId)).toEqual(['1', '2']);
    expect(writes(1).every(row => row.value.completed)).toBe(true);
    expect(findPressable(screen.root, '全部完成')).toBeUndefined();
    await press('撤销');
    expect(writes(2).map(row => row.value.babyId)).toEqual(['1', '2']);
    expect(writes(2).every(row => !row.value.completed)).toBe(true);
    expect(findPressable(screen.root, '移回待处理 团子')).toBeDefined();
    expect(findPressable(screen.root, '完成 米粒')).toBeDefined();
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('home previews a shared to-do once and opens the full participant list from the count', async () => {
  const today = dateKey();
  const babies = ['团子', '米粒', '豆豆', '果果'].map((name, index) => ({
    id: String(index),
    name,
    birth: today,
    sex: 'unknown',
    checklistAdded: true,
  }));
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies,
        reminders: babies.map(baby => ({
          id: `outing-${baby.id}`,
          babyId: baby.id,
          batchId: 'outing',
          title: '带小零食',
          date: today,
        })),
      }),
    ),
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  try {
    const preview = screen.root.findByType(TodayReminders);
    expect(
      preview.findAllByType(BabyAvatar).map(node => node.props.name),
    ).toEqual(['团子']);
    expect(
      preview
        .findAllByType(Words)
        .filter(word => word.props.children === '带小零食'),
    ).toHaveLength(1);
    await ReactTestRenderer.act(async () => {
      findPressable(preview, '查看参与宝宝，共 4 位')!.props.onPress();
    });
    const text = screen.root
      .findAllByType(Words)
      .map(word => word.props.children);
    expect(text).toContain('参与宝宝 · 共 4 位');
    expect(text).toContain('团子、米粒、豆豆、果果');
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('recommendations are opt-in and a shared completion updates all babies from a single-baby filter', async () => {
  const today = dateKey();
  const babies = ['团子', '米粒'].map((name, index) => ({
    id: String(index),
    name,
    nickname: '',
    birth: today,
    sex: 'unknown' as const,
  }));
  const template = checklistTemplate('first-insurance')!;
  const unplanned = {
    id: `0-checklist-${template.key}`,
    babyId: '0',
    templateKey: template.key,
    title: template.title,
    note: template.note,
  };
  const plannedTemplate = checklistTemplate('birth-certificate')!;
  const planned = {
    id: `1-checklist-${plannedTemplate.key}`,
    babyId: '1',
    templateKey: plannedTemplate.key,
    title: plannedTemplate.title,
    note: plannedTemplate.note,
    date: offsetDate(today, 2),
  };
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies,
        reminders: [unplanned, planned],
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string, root = screen.root) =>
    ReactTestRenderer.act(async () => {
      await findPressable(root, label)!.props.onPress();
    });
  try {
    expect(applyChanges).not.toHaveBeenCalled();
    await press('全部待办');
    expect(
      findPressable(screen.root, `查看 ${unplanned.title}，团子`),
    ).toBeUndefined();
    expect(
      findPressable(screen.root, `查看 ${planned.title}，米粒`),
    ).toBeDefined();
    await press('0–6 岁推荐');
    await press('医保');
    expect(
      findPressable(screen.root, `${planned.title}，添加`),
    ).toBeUndefined();
    await press(`${template.title}，添加`);
    const form = screen.root.findByType(ReminderForm);
    expect(
      form
        .findAllByType(Words)
        .some(word => word.props.children === '官方参考'),
    ).toBe(true);
    expect(
      findPressable(form, '官方参考 · 国家医保局 · 基本医保参保长效机制'),
    ).toBeUndefined();
    await press('米粒', form);
    await press('一起完成', form);
    await press('保存提醒', form);
    const created = JSON.parse(applyChanges.mock.calls[0][0]).filter(
      (row: { value?: { templateKey: string } }) =>
        row.value?.templateKey === template.key,
    );
    expect(created).toHaveLength(2);
    expect(created[0].value).toMatchObject({
      completionMode: 'shared',
      userAdded: true,
    });
    expect(created[1].value.batchId).toBe(created[0].value.batchId);
    await press('米粒');
    await press('多选');
    await press('全选');
    await press('确认完成');
    const completed = JSON.parse(applyChanges.mock.calls[1][0]);
    expect(completed).toHaveLength(3);
    expect(
      completed.every(
        (row: { value: { completed: boolean } }) => row.value.completed,
      ),
    ).toBe(true);
    await press('撤销');
    const undone = JSON.parse(applyChanges.mock.calls[2][0]);
    expect(undone).toHaveLength(3);
    expect(
      undone.every(
        (row: { value: { completed: boolean } }) => !row.value.completed,
      ),
    ).toBe(true);
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('editing a timed to-do replaces participants while retaining their independent completion', async () => {
  const today = dateKey();
  const dueDate = offsetDate(today, 2);
  const note =
    '到门诊后先取号。\n带上两位宝宝的健康手册，登记时核对预约时间。\n结束后将检查报告放回随身包。';
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  const addReminderToCalendar = jest.fn().mockResolvedValue(true);
  const babies = ['团子', '米粒', '豆豆'].map((name, index) => ({
    id: String(index),
    name,
    birth: today,
    sex: 'unknown',
  }));
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies,
        reminders: babies.slice(0, 2).map((baby, index) => ({
          id: `outing-${baby.id}`,
          babyId: baby.id,
          batchId: 'outing',
          title: '儿童体检',
          note,
          date: dueDate,
          completed: index === 0,
        })),
      }),
    ),
    addReminderToCalendar,
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string, root = screen.root) =>
    ReactTestRenderer.act(async () => {
      await findPressable(root, label)!.props.onPress();
    });
  try {
    await press('全部待办');
    await press('查看 儿童体检');
    const details = screen.root.findByType(ReminderDetails);
    const detailNote = details
      .findAllByType(Words)
      .find(word => word.props.children === note);
    expect(detailNote).toBeDefined();
    expect(detailNote?.props.numberOfLines).toBeUndefined();
    expect(screen.root.findAllByType(ReminderForm)).toHaveLength(0);
    await press('编辑', details);
    const form = screen.root.findByType(ReminderForm);
    await press('米粒', form);
    await press('豆豆', form);
    await enterClockTime(form, '提醒时间（选填）', '24', '30');
    await press('保存提醒', form);
    expect(applyChanges).not.toHaveBeenCalled();
    await enterClockTime(form, '提醒时间（选填）', '15', '30');
    await press('到期当天', form);
    await press('添加到手机日历', form);
    expect(addReminderToCalendar).toHaveBeenCalledWith(
      '儿童体检',
      dueDate,
      930,
    );
    await press('保存提醒', form);
    const writes = JSON.parse(applyChanges.mock.calls[0][0]);
    expect(writes).toHaveLength(3);
    expect(writes).toContainEqual({ table: 'reminders', id: 'outing-1' });
    expect(
      writes.find((row: { id: string }) => row.id === 'outing-0').value,
    ).toMatchObject({
      babyId: '0',
      completed: true,
      date: dueDate,
      minute: 930,
    });
    expect(
      writes.find(
        (row: { value?: { babyId: string } }) => row.value?.babyId === '2',
      ).value,
    ).toMatchObject({
      batchId: 'outing',
      date: dueDate,
      minute: 930,
      notification: { daysBefore: 0, minute: 930 },
    });
    await press('多选');
    expect(
      findPressable(screen.root, '儿童体检，团子，已完成')?.props.disabled,
    ).toBe(true);
    expect(findPressable(screen.root, '儿童体检，豆豆')?.props.disabled).toBe(
      false,
    );
    expect(findPressable(screen.root, '儿童体检，米粒')).toBeUndefined();
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('the panda bamboo and night dark themes apply across pages and survive reopening', async () => {
  let settings: Settings = {
    id: 'preferences',
    precision: 'minute',
    perKind: {},
  };
  NativeModules.GrowLocalData = {
    read: async () =>
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            nickname: '宝宝',
            birth: dateKey(),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
        settings: [settings],
      }),
    applyChanges: async (payload: string) => {
      settings = JSON.parse(payload)[0].value;
    },
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  const open = () =>
    ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const hasBackdrop = () =>
    screen.root
      .findAllByType(Image)
      .some(item => item.props.testID === 'panda-bamboo-backdrop');

  await open();
  await press('我的');
  expect(
    findPressable(screen.root, '跟随系统')!.props.accessibilityState.selected,
  ).toBe(true);
  expect(hasBackdrop()).toBe(false);
  await press('暖白浅色');
  expect(screen.root.findByType(DaylightBackdrop).props.panda).toBe(false);
  await press('熊猫竹子');
  expect(settings).toMatchObject({
    appearance: 'pandaBamboo',
    precision: 'minute',
  });
  expect(
    findPressable(screen.root, '熊猫竹子')!.props.accessibilityState.selected,
  ).toBe(true);
  await press('记录');
  expect(hasBackdrop()).toBe(true);
  expect(screen.root.findByType(DaylightBackdrop).props.panda).toBe(true);
  expect(
    screen.root
      .findAllByType(View)
      .some(
        item =>
          StyleSheet.flatten(item.props.style)?.backgroundColor ===
          pandaBambooTheme.background,
      ),
  ).toBe(true);
  await ReactTestRenderer.act(async () => screen.unmount());

  await open();
  expect(hasBackdrop()).toBe(true);
  await press('切换夜间暗色模式');
  expect(settings.appearance).toBe('dark');
  expect(screen.root.findAllByType(DaylightBackdrop)).toHaveLength(0);
  expect(
    screen.root
      .findAllByType(View)
      .some(
        item =>
          StyleSheet.flatten(item.props.style)?.backgroundColor ===
          darkTheme.background,
      ),
  ).toBe(true);
  await press('切换日间浅色模式');
  expect(settings.appearance).toBe('pandaBamboo');
  expect(hasBackdrop()).toBe(true);

  await press('我的');
  await press('跟随系统');
  expect(settings.appearance).toBe('system');
  expect(hasBackdrop()).toBe(false);
  await ReactTestRenderer.act(async () => screen.unmount());
});

test('the night sleep home shows the wake action and closes the active timer', async () => {
  const today = dateKey();
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            nickname: '宝宝',
            birth: offsetDate(today, -90),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
        settings: [{ ...defaultSettings, active: 'baby', appearance: 'dark' }],
        events: [
          {
            id: 'sleep',
            babyId: 'baby',
            kind: 'sleep',
            title: '夜觉',
            date: offsetDate(today, -1),
            minute: 22 * 60,
            precision: 'minute',
            source: 'actual',
            running: true,
          },
        ],
        reminders: [
          { id: 'visit', babyId: 'baby', title: '儿童体检', date: today },
        ],
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const control = (label: string) => findPressable(screen.root, label);
  const press = (label: string) =>
    ReactTestRenderer.act(async () => control(label)!.props.onPress());

  const timer = jest.spyOn(globalThis, 'setTimeout');
  try {
    expect(screen.root.findAllByType(NightGlow)).toHaveLength(2);
    expect(control('宝宝待办，1 项到期，儿童体检 · 今天到期')).toBeDefined();
    expect(control('记夜奶')).toBeDefined();
    expect(control('醒了')).toBeUndefined();
    await press('记录');
    expect(screen.root.findAllByType(NightGlow)).toHaveLength(0);
    await press('首页');
    timer.mockClear();
    await press('醒了，结束本次睡眠');
    expect(JSON.parse(applyChanges.mock.calls.at(-1)![0])).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: 'events',
          value: expect.objectContaining({ id: 'sleep', running: false }),
        }),
      ]),
    );
    expect(screen.root.findAllByType(NightGlow)).toHaveLength(0);
    expect(control('睡着了')).toBeDefined();
    expect(control('撤销')).toBeDefined();
    expect(timer).toHaveBeenCalledWith(expect.any(Function), 3500);
  } finally {
    timer.mockRestore();
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test.each([
  ['2020-01-01', false],
  [dateKey(), true],
])(
  'shows breast milk options by baby age in quick feed at %s',
  async (birth, available) => {
    NativeModules.GrowLocalData = {
      read: jest.fn().mockResolvedValue(
        JSON.stringify({
          ...emptyData,
          babies: [
            {
              id: 'baby',
              name: '宝宝',
              nickname: '',
              birth,
              sex: 'unknown',
              checklistAdded: true,
            },
          ],
        }),
      ),
    };
    let screen!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
    const press = async (label: string) =>
      ReactTestRenderer.act(async () => {
        findPressable(screen.root, label)!.props.onPress();
      });
    await press('喂养');
    const options = screen.root
      .findAllByType(Button)
      .map(button => button.props.accessibilityLabel ?? button.props.label);
    expect(options.includes('母乳')).toBe(available);
    expect(options.includes('瓶装母乳')).toBe(available);
    expect(options).toContain('配方奶（奶粉）');
    await ReactTestRenderer.act(async () => screen.unmount());
  },
);

test('quick feed supports ±10 stepper and on-demand precision numeric input', async () => {
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '团子',
            nickname: '团子',
            birth: dateKey(),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );

  await press('喂养');
  // Default layer has no keyboard TextInput visible yet
  expect(
    screen.root
      .findAllByType(TextInput)
      .some(i => i.props.accessibilityLabel === '实际喝下的奶量（mL）'),
  ).toBe(false);
  await press('增加 10 毫升');
  expect(findPressable(screen.root, '保存 · 160 mL')).toBeDefined();

  // Tapping the big number reveals on-demand precision numeric entry
  await press('轻点数字精准输入奶量');
  const input = screen.root
    .findAllByType(TextInput)
    .find(i => i.props.accessibilityLabel === '实际喝下的奶量（mL）')!;
  await ReactTestRenderer.act(async () => {
    input.props.onChangeText('135');
  });
  await press('保存 · 135 mL');

  const savedEvent = applyChanges.mock.calls
    .flatMap(([payload]) => JSON.parse(payload))
    .find((row: { table: string }) => row.table === 'events');
  expect(savedEvent.value).toMatchObject({
    kind: 'formula',
    amount: 135,
    source: 'actual',
  });
  await ReactTestRenderer.act(async () => screen.unmount());
});

test('home shows one baby and a counted menu for larger families', async () => {
  const today = dateKey();
  const babies = ['团子', '米粒', '豆豆'].map((name, index) => ({
    id: String(index),
    name,
    nickname: name,
    birth: offsetDate(today, [-105, -4, -430][index]),
    sex: 'unknown',
    checklistAdded: true,
  }));
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify({ ...emptyData, babies })),
    applyChanges,
  };
  const measure = jest
    .spyOn(View.prototype, 'measureInWindow')
    .mockImplementation(callback => callback(0, 0, 360, 700))
    .mockImplementationOnce(callback => callback(18, 32, 139, 46));
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const menuLabel = (name: string) => `切换宝宝，当前${name}，另有 2 位`;
  try {
    const trigger = findPressable(screen.root, menuLabel('团子'))!;
    expect(trigger.props.accessibilityState.expanded).toBe(false);
    expect(
      trigger.findAllByType(Words).some(item => item.props.children === '+2'),
    ).toBe(true);
    expect(findPressable(screen.root, '米粒')).toBeUndefined();
    await press(menuLabel('团子'));
    expect(
      findPressable(screen.root, menuLabel('团子'))!.props.accessibilityState
        .expanded,
    ).toBe(true);
    const [first, second, third] = babies.map(
      item => `${item.name}，${ageLabel(item.birth, today)}`,
    );
    expect(
      findPressable(screen.root, `${first}，当前宝宝`)!.props.accessibilityState
        .selected,
    ).toBe(true);
    await press(second);
    expect(
      findPressable(screen.root, menuLabel('米粒'))!.props.accessibilityState
        .expanded,
    ).toBe(false);
    expect(findPressable(screen.root, second)).toBeUndefined();
    expect(
      screen.root
        .findAllByProps({ accessibilityLabel: '出生 4 天' })
        .some(item => item.props.children === '4天'),
    ).toBe(true);
    expect(JSON.parse(applyChanges.mock.calls[0][0])[0]).toMatchObject({
      table: 'settings',
      value: { active: '1' },
    });

    await press('我的');
    const equalBabyOrder = () =>
      screen.root
        .findAll(
          node =>
            typeof node.props?.accessibilityLabel === 'string' &&
            (node.props.accessibilityLabel.endsWith('，当前宝宝') ||
              node.props.accessibilityLabel.endsWith('，点击切换')) &&
            typeof node.props?.onPress === 'function',
        )
        .map(node => node.props.accessibilityLabel.split('，')[0]);
    expect(equalBabyOrder()).toEqual(['团子', '米粒']);
    expect(findPressable(screen.root, '编辑 团子')).toBeDefined();
    expect(findPressable(screen.root, '编辑 米粒')).toBeDefined();
    expect(findPressable(screen.root, '团子，点击切换')).toBeDefined();
    expect(findPressable(screen.root, '豆豆，点击切换')).toBeUndefined();
    await press('切换宝宝，另有 1 位');
    await press(third);
    expect(equalBabyOrder()).toEqual(['团子', '豆豆']);
    expect(findPressable(screen.root, '团子，点击切换')).toBeDefined();
    expect(
      findPressable(screen.root, '豆豆，当前宝宝')!.props.accessibilityState
        .selected,
    ).toBe(true);
    await press('编辑 豆豆');
    expect(
      screen.root
        .findAllByType(TextInput)
        .find(item => item.props.accessibilityLabel === '小名')!.props.value,
    ).toBe('豆豆');
    await press('关闭');
    await press('管理档案');
    expect(
      screen.root
        .findAllByType(Words)
        .some(item => item.props.children === '宝宝档案管理'),
    ).toBe(true);
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
    measure.mockRestore();
  }
});

test.each([3, 4, 6])(
  'Me keeps 2 equal baby cards plus More for %i babies and can select the last baby',
  async count => {
    const today = dateKey();
    const babies = ['团子', '米粒', '豆豆', '果果', '沐沐', '点点']
      .slice(0, count)
      .map((name, index) => ({
        id: String(index),
        name,
        birth: offsetDate(today, -100 - index),
        sex: 'unknown',
        checklistAdded: true,
      }));
    const applyChanges = jest.fn().mockResolvedValue(undefined);
    NativeModules.GrowLocalData = {
      read: jest
        .fn()
        .mockResolvedValue(JSON.stringify({ ...emptyData, babies })),
      applyChanges,
    };
    let screen!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
    const control = (label: string) => findPressable(screen.root, label);
    const press = (label: string) =>
      ReactTestRenderer.act(async () => control(label)!.props.onPress());
    const menuItem = (baby: (typeof babies)[number]) =>
      `${baby.name}，${ageLabel(baby.birth, today)}`;
    const last = babies[count - 1];
    const more = `切换宝宝，另有 ${count - 2} 位`;

    try {
      await press('我的');
      expect(control('团子，当前宝宝')).toBeDefined();
      expect(control('米粒，点击切换')).toBeDefined();
      expect(control('豆豆，点击切换')).toBeUndefined();
      const row = control(more)!.parent!;
      expect(findPressable(row, '团子，当前宝宝')).toBeDefined();
      expect(findPressable(row, '米粒，点击切换')).toBeDefined();
      await press(more);
      expect(
        control(`${menuItem(babies[0])}，当前宝宝`)!.props.accessibilityState
          .selected,
      ).toBe(true);
      await press(menuItem(last));
      expect(control(menuItem(last))).toBeUndefined();
      expect(control(`编辑 ${last.name}`)).toBeDefined();
      expect(control('团子，点击切换')).toBeDefined();
      expect(control(more)).toBeDefined();
      expect(JSON.parse(applyChanges.mock.calls[0][0])[0]).toMatchObject({
        table: 'settings',
        value: { active: last.id },
      });
    } finally {
      await ReactTestRenderer.act(async () => screen.unmount());
    }
  },
);

test('a configured group records one feed per baby, adjusts only one, and undoes the next batch', async () => {
  const today = dateKey();
  const babies = ['团子', '米粒', '豆豆'].map((name, index) => ({
    id: String(index),
    name,
    nickname: name,
    birth: offsetDate(today, -90),
    sex: 'unknown',
    checklistAdded: true,
  }));
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify({ ...emptyData, babies })),
    applyChanges,
  };
  const measure = jest
    .spyOn(View.prototype, 'measureInWindow')
    .mockImplementation(callback => callback(0, 0, 410, 760))
    .mockImplementationOnce(callback => callback(18, 30, 145, 45));
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const control = (label: string) => findPressable(screen.root, label);
  const press = (label: string) =>
    ReactTestRenderer.act(async () => control(label)!.props.onPress());
  const change = (label: string, value: string) =>
    ReactTestRenderer.act(async () =>
      screen.root
        .findAllByType(TextInput)
        .find(item => item.props.accessibilityLabel === label)!
        .props.onChangeText(value),
    );
  const lastChanges = () => JSON.parse(applyChanges.mock.calls.at(-1)![0]);

  try {
    await press('我的');
    await press('宝宝分组');
    await press('新建分组');
    await press('团子');
    expect(control('保存分组（1 位）')!.props.disabled).toBe(true);
    await press('米粒');
    await change('分组名称（留空自动取小名组合）', '双胞胎');
    await press('保存分组（2 位）');
    expect(lastChanges()[0].value.babyGroups[0]).toMatchObject({
      name: '双胞胎',
      babyIds: ['0', '1'],
    });
    await press('关闭');

    await press('首页');
    await press('切换宝宝，当前团子，另有 2 位');
    await press('切换分组 双胞胎，同记 2 宝');
    expect(control('切换宝宝，当前分组双胞胎，同记 2 宝')).toBeDefined();
    await press('喂养');
    expect(control('团子')).toBeUndefined();
    await press('同记 2 宝 · 各 120 mL');
    const written = lastChanges().filter(
      (row: { table: string }) => row.table === 'events',
    );
    expect(written).toHaveLength(2);
    expect(written[0].value).toMatchObject({ babyId: '0', amount: 120 });
    expect(written[1].value).toMatchObject({
      babyId: '1',
      amount: 120,
      batchId: written[0].value.batchId,
    });
    expect(written[0].id).not.toBe(written[1].id);

    await press('单独微调');
    const edited = written[1].value;
    await press(`微调 米粒，${timeLabel(edited.minute, edited.precision)}`);
    await press('90 mL');
    await press('保存');
    expect(lastChanges()).toEqual([
      expect.objectContaining({
        id: written[1].id,
        value: expect.objectContaining({ amount: 90, babyId: '1' }),
      }),
    ]);
    await press('关闭');

    await press('嘘嘘');
    const diaperRows = lastChanges();
    expect(
      diaperRows.map((row: { value: CareEvent }) => row.value.babyId),
    ).toEqual(['0', '1']);
    await press('全撤');
    expect(lastChanges()).toEqual(
      diaperRows.map(({ id }: CareEvent) => ({ table: 'events', id })),
    );
    await press('切单人');
    expect(control('切换宝宝，当前团子，另有 2 位')).toBeDefined();

    await press('我的');
    await press('宝宝分组');
    await press('新建分组');
    await press('团子');
    await press('米粒');
    await press('豆豆');
    await press('保存分组（3 位）');
    expect(
      lastChanges()[0].value.babyGroups.map(
        (group: { babyIds: string[] }) => group.babyIds,
      ),
    ).toEqual([
      ['0', '1'],
      ['0', '1', '2'],
    ]);
    await press('切换分组 团子 + 米粒 + 豆豆，同记 3 宝');
    await press('首页');
    await press('便便');
    expect(
      lastChanges().map((row: { value: CareEvent }) => row.value.babyId),
    ).toEqual(['0', '1', '2']);
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
    measure.mockRestore();
  }
});

test('group sleep wakes each baby independently and record forms keep their group scope', async () => {
  const today = dateKey();
  const babies = ['团子', '米粒', '豆豆'].map((name, index) => ({
    id: String(index),
    name,
    nickname: name,
    birth: offsetDate(today, -90),
    sex: 'unknown',
    checklistAdded: true,
  }));
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies,
        settings: [
          {
            ...defaultSettings,
            active: '2',
            activeGroup: 'twins',
            babyGroups: [{ id: 'twins', name: '双胞胎', babyIds: ['0', '1'] }],
          },
        ],
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const control = (label: string) => findPressable(screen.root, label);
  const press = (label: string) =>
    ReactTestRenderer.act(async () => control(label)!.props.onPress());
  const lastEvents = () =>
    JSON.parse(applyChanges.mock.calls.at(-1)![0])
      .filter((row: { table: string }) => row.table === 'events')
      .map((row: { value: CareEvent }) => row.value);
  try {
    await press('睡着了');
    expect(lastEvents()).toEqual([
      expect.objectContaining({ babyId: '0', running: true }),
      expect.objectContaining({ babyId: '1', running: true }),
    ]);
    await press('团子 醒了');
    expect(lastEvents()).toEqual([
      expect.objectContaining({ babyId: '0', running: false }),
    ]);
    expect(control('团子 醒了')).toBeUndefined();
    expect(control('米粒 醒了')).toBeDefined();
    await press('睡着了');
    expect(lastEvents()).toEqual([
      expect.objectContaining({ babyId: '0', running: true }),
    ]);
    await press('全部醒了');
    expect(lastEvents()).toHaveLength(2);
    expect(lastEvents().every((entry: CareEvent) => !entry.running)).toBe(true);

    const headerAvatarSizes = () =>
      control('切换宝宝，当前分组双胞胎，同记 2 宝')!
        .findAllByType(BabyAvatar)
        .map(avatar => avatar.props.size);
    const homeAvatarSizes = headerAvatarSizes();
    await press('记录');
    expect(headerAvatarSizes()).toEqual(homeAvatarSizes);
    await press('记一笔');
    await press('量体温');
    const change = (label: string, value: string) =>
      ReactTestRenderer.act(async () =>
        screen.root
          .findAllByType(TextInput)
          .find(item => item.props.accessibilityLabel === label)!
          .props.onChangeText(value),
      );
    await change('团子 · 实测体温（℃）', '36.6');
    await change('米粒 · 实测体温（℃）', '37.2');
    await press('同记 2 宝');
    expect(lastEvents()).toEqual([
      expect.objectContaining({
        babyId: '0',
        kind: 'temperature',
        amount: 36.6,
      }),
      expect.objectContaining({
        babyId: '1',
        kind: 'temperature',
        amount: 37.2,
      }),
    ]);
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('Me switches the current baby and Insights toggles between Statistics and Growth', async () => {
  const today = dateKey();
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'b1',
            name: '团子',
            nickname: '团子',
            birth: offsetDate(today, -120),
            sex: 'male',
            avatar: 'panda',
            checklistAdded: true,
          },
          {
            id: 'b2',
            name: '米粒',
            nickname: '米粒',
            birth: offsetDate(today, -400),
            sex: 'female',
            avatar: 'kitten',
            checklistAdded: true,
          },
        ],
        measurements: [
          {
            id: 'm1',
            babyId: 'b1',
            date: offsetDate(today, -30),
            weight: 6.8,
            height: 64,
            head: 41,
          },
          {
            id: 'm2',
            babyId: 'b1',
            date: today,
            weight: 7.4,
            height: 66.5,
            head: 42,
          },
        ],
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const hasWord = (text: string) =>
    screen.root.findAllByType(Words).some(w => w.props.children === text);

  expect(
    findPressable(screen.root, '团子')!.props.accessibilityState.selected,
  ).toBe(true);
  await press('米粒');
  expect(
    findPressable(screen.root, '米粒')!.props.accessibilityState.selected,
  ).toBe(true);
  await press('团子');
  await press('我的');
  expect(findPressable(screen.root, '编辑 团子')).toBeDefined();
  expect(findPressable(screen.root, '米粒，点击切换')).toBeDefined();
  await press('米粒，点击切换');
  expect(findPressable(screen.root, '编辑 米粒')).toBeDefined();
  await press('团子，点击切换');
  await press('按分钟');
  expect(
    findPressable(screen.root, '按分钟')!.props.accessibilityState.selected,
  ).toBe(true);
  await press('按小时');
  await press('按类别设置时间精度');
  expect(hasWord('各类别时间精度')).toBe(true);
  expect(hasTabBar(screen.root)).toBe(false);
  await press('关闭');
  expect(hasTabBar(screen.root)).toBe(true);

  await press('洞察');
  expect(hasWord('每日明细')).toBe(true);
  await press('自定义日期');
  expect(hasTabBar(screen.root)).toBe(false);
  await press('关闭');
  expect(hasTabBar(screen.root)).toBe(true);
  await press('近一月');
  await press('自定义日期');
  const [year, month, day] = today.split('-').map(Number);
  await press(`${year} 年 ${month} 月 ${day} 日，今天`);
  expect(hasWord('喂养明细')).toBe(true);
  expect(hasTabBar(screen.root)).toBe(false);
  await press('返回统计');
  expect(hasTabBar(screen.root)).toBe(true);
  expect(findPressable(screen.root, '近一月')?.props.selected).toBe(true);
  await press('成长');
  expect(hasWord('体重生长曲线（kg）')).toBe(true);
  expect(hasWord('+0.6 kg')).toBe(true);
  expect(hasWord('WHO 2006 参考带 · P15–P85')).toBe(true);
  await ReactTestRenderer.act(async () => screen.unmount());
});

test('the family group in Me persists its name, caregiver and selected babies', async () => {
  const today = dateKey();
  const babies = ['团子', '米粒'].map((name, index) => ({
    id: String(index),
    name,
    birth: today,
    sex: 'unknown',
  }));
  let settings: Settings = { ...defaultSettings };
  const applyChanges = jest.fn(async (changes: string) => {
    const preference = JSON.parse(changes).find(
      (change: { table: string }) => change.table === 'settings',
    );
    if (preference?.value) settings = preference.value;
  });
  NativeModules.GrowLocalData = {
    read: async () =>
      JSON.stringify({ ...emptyData, babies, settings: [settings] }),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  const launch = () =>
    ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const input = (label: string) =>
    screen.root
      .findAllByType(TextInput)
      .find(node => node.props.accessibilityLabel === label)!;
  await launch();
  try {
    await press('我的');
    await press('创建家庭组');
    expect(hasTabBar(screen.root)).toBe(false);
    expect(input('家庭名称').props.value).toBe('');
    expect(input('家庭名称').props.placeholder).toBe('我的家庭');
    await ReactTestRenderer.act(async () => input('家庭名称').props.onFocus({}));
    expect(input('家庭名称').props.placeholder).toBeUndefined();
    await ReactTestRenderer.act(async () => input('家庭名称').props.onBlur({}));
    expect(input('家庭名称').props.placeholder).toBe('我的家庭');
    expect(
      findPressable(screen.root, '团子')?.props.accessibilityState.selected,
    ).toBe(true);
    expect(
      findPressable(screen.root, '米粒')?.props.accessibilityState.selected,
    ).toBe(true);
    await ReactTestRenderer.act(async () => {
      input('家庭名称').props.onChangeText('竹叶之家');
    });
    await press('妈妈');
    await press('米粒');
    await press('创建并邀请家人');
    expect(settings.familyGroup).toEqual({
      name: '竹叶之家',
      caregiverName: '妈妈',
      babyIds: ['0'],
    });
    await ReactTestRenderer.act(async () => screen.unmount());
    await launch();
    await press('我的');
    await press('家庭组');
    expect(input('家庭名称')).toBeUndefined();
    await press('修改称呼');
    expect(input('我的称呼').props.value).toBe('妈妈');
    await ReactTestRenderer.act(async () => input('我的称呼').props.onChangeText('宝妈'));
    await press('保存称呼');
    expect(settings.familyGroup?.caregiverName).toBe('宝妈');
    await press('家庭设置');
    expect(input('家庭名称').props.value).toBe('竹叶之家');
    expect(
      findPressable(screen.root, '团子')?.props.accessibilityState.selected,
    ).toBe(true);
    expect(
      findPressable(screen.root, '米粒')?.props.accessibilityState.selected,
    ).toBe(false);
    await press('米粒');
    await ReactTestRenderer.act(async () =>
      input('家庭名称').props.onChangeText('竹叶小窝'),
    );
    const previousActive = settings.active;
    await ReactTestRenderer.act(async () =>
      findPressable(screen.root.findByType(Modal), '添加宝宝')!.props.onPress(),
    );
    await ReactTestRenderer.act(async () => {
      input('姓名').props.onChangeText('林小桃');
      input('小名').props.onChangeText('小桃');
      input('出生日期').props.onChangeText(today);
    });
    await press('保存档案');
    const added = applyChanges.mock.calls
      .flatMap(([raw]) => JSON.parse(raw))
      .find(change => change.table === 'babies' && change.value?.nickname === '小桃')
      .value;
    expect(settings.familyGroup?.babyIds).toEqual(['0']);
    expect(settings.active).toBe(previousActive);
    expect(input('家庭名称').props.value).toBe('竹叶小窝');
    expect(findPressable(screen.root, '米粒')?.props.accessibilityState.selected).toBe(true);
    expect(findPressable(screen.root, '小桃')?.props.accessibilityState.selected).toBe(true);
    await press('保存家庭组');
    expect(settings.familyGroup?.babyIds).toEqual(['0', '1', added.id]);
    expect(settings.familyGroup?.name).toBe('竹叶小窝');
    expect(settings.familyGroup?.caregiverName).toBe('宝妈');
    await press('关闭');
    const entry = findPressable(screen.root, '家庭组')!;
    expect(entry.findAllByType(BabyAvatar).map(avatar => avatar.props.name))
      .toEqual(['团子', '米粒', '小桃']);
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('the statistics calendar applies a cross-month date range and a single date', async () => {
  const today = '2026-03-01';
  let screen!: ReactTestRenderer.ReactTestRenderer;
  function CalendarFixture() {
    const [selection, setSelection] = useState<StatisticsSelection>({
      days: 7,
      metric: 'milk',
    });
    const [open, setOpen] = useState(false);
    return (
      <>
        <Statistics
          today={today}
          selection={selection}
          setSelection={setSelection}
          onOpenCalendar={() => setOpen(true)}
          events={[
            {
              id: 'feed-1',
              babyId: 'baby',
              date: today,
              kind: 'formula',
              precision: 'hour',
              source: 'actual',
              amount: 90,
            },
            {
              id: 'feed-2',
              babyId: 'baby',
              date: today,
              kind: 'bottle',
              precision: 'hour',
              source: 'actual',
              amount: 30,
            },
            {
              id: 'outside',
              babyId: 'baby',
              date: '2026-02-26',
              kind: 'formula',
              precision: 'hour',
              source: 'actual',
              amount: 150,
            },
            {
              id: 'estimate',
              babyId: 'baby',
              date: today,
              kind: 'formula',
              precision: 'hour',
              source: 'plan',
              planAmount: 150,
            },
          ]}
        />
        {open && (
          <DateCalendar
            selected={selection.picked ?? today}
            selectedRange={selection.range}
            today={today}
            onClose={() => setOpen(false)}
            onSelect={day => {
              setSelection(value => ({ ...value, picked: day, range: undefined }));
              setOpen(false);
            }}
            onSelectRange={range => {
              setSelection(value => ({ ...value, picked: undefined, range }));
              setOpen(false);
            }}
          />
        )}
      </>
    );
  }
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<CalendarFixture />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  try {
    const chartDay = findPressable(screen.root, '3 月 1 日，奶量 120 mL')!;
    expect(
      chartDay.findAllByType(Words).map(node => node.props.children),
    ).toContain('120');
    expect(findPressable(screen.root, '2 月 28 日，奶量 未记')).toBeDefined();
    expect(findPressable(screen.root, '2 月 26 日，奶量 150 mL')).toBeDefined();
    await press('自定义日期');
    expect(
      findPressable(screen.root, '2026 年 3 月 2 日')?.props.accessibilityState
        .disabled,
    ).toBe(true);
    await press('日期段');
    expect(findPressable(screen.root, '应用日期段')?.props.disabled).toBe(true);
    await press('2026 年 3 月 1 日，今天');
    await press('上个月');
    await press('2026 年 2 月 27 日');
    expect(
      findPressable(screen.root, '2026 年 2 月 28 日')?.props.accessibilityState.selected,
    ).toBe(true);
    await press('应用日期段');
    expect(findPressable(screen.root, '自定义日期')?.props.label).toBe('2/27–3/1');
    expect(findPressable(screen.root, '2 月 26 日，奶量 150 mL')).toBeUndefined();
    expect(findPressable(screen.root, '3 月 1 日，奶量 120 mL')).toBeDefined();
    await press('3 月 1 日，奶量 120 mL');
    for (const filter of ['近 7 天', '近一月', '自定义日期']) {
      expect(findPressable(screen.root, filter)).toBeUndefined();
    }
    await press('返回统计');
    expect(findPressable(screen.root, '自定义日期')?.props.label).toBe('2/27–3/1');
    await press('自定义日期');
    expect(findPressable(screen.root, '日期段')?.props.selected).toBe(true);
    await press('单日');
    await press('上个月');
    await press('2026 年 2 月 28 日');
    expect(
      screen.root.findAllByType(Words).map(node => node.props.children),
    ).toContainEqual(['2 月 28 日', '详情']);
    await press('返回统计');
    await press('自定义日期');
    await press('选择年份和月份');
    await press('上一年');
    await press('2025 年 1 月');
    await press('2025 年 1 月 2 日');
    expect(
      screen.root.findAllByType(Words).map(node => node.props.children),
    ).toContainEqual(['1 月 2 日', '详情']);
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('a timeline hour can fold and expand while retaining its record count', async () => {
  const today = dateKey();
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            nickname: '',
            birth: today,
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
        events: [
          {
            id: 'bath',
            babyId: 'baby',
            date: today,
            minute: 480,
            precision: 'hour',
            kind: 'bath',
            source: 'actual',
          },
          {
            id: 'diaper',
            babyId: 'baby',
            date: today,
            minute: 515,
            precision: 'minute',
            kind: 'diaper',
            source: 'actual',
          },
          {
            id: 'feed',
            babyId: 'baby',
            date: today,
            minute: 600,
            precision: 'hour',
            kind: 'formula',
            source: 'actual',
          },
          {
            id: 'sleep',
            babyId: 'baby',
            date: today,
            minute: 675,
            precision: 'minute',
            kind: 'sleep',
            source: 'actual',
            endDate: today,
            endMinute: 745,
            endPrecision: 'minute',
          },
        ],
      }),
    ),
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  await ReactTestRenderer.act(async () => {
    findPressable(screen.root, '记录')!.props.onPress();
  });
  const heading = () =>
    screen.root.findAllByProps({
      accessibilityLabel: '08:00–09:00，2 条记录',
    })[0];
  const hasText = (value: string) =>
    screen.root
      .findAllByType(Words)
      .some(node => node.props.children === value);
  expect(heading().props.accessibilityState.expanded).toBe(true);
  expect(
    heading()
      .findAllByType(Words)
      .map(node => node.props.children),
  ).toEqual(['08:00', '收起']);
  expect(hasText('08:35')).toBe(true);
  expect(hasText('11:00')).toBe(true);
  expect(hasText('11:15–12:25')).toBe(true);
  expect(hasText('收起')).toBe(true);
  expect(hasText('洗澡')).toBe(true);
  expect(
    screen.root.findAllByProps({ accessibilityLabel: '10:00–11:00，1 条记录' }),
  ).toHaveLength(0);
  await ReactTestRenderer.act(async () => heading().props.onPress());
  expect(heading().props.accessibilityState.expanded).toBe(false);
  expect(hasText('展开')).toBe(true);
  expect(hasText('洗澡')).toBe(false);
  await ReactTestRenderer.act(async () => heading().props.onPress());
  expect(hasText('洗澡')).toBe(true);
  await ReactTestRenderer.act(async () => screen.unmount());
});

test('timeline milk supplements show only the selected hours and save them together', async () => {
  jest
    .spyOn(View.prototype, 'measureInWindow')
    .mockImplementation(callback => callback(0, 0, 360, 46));
  const today = dateKey();
  const yesterday = offsetDate(today, -1);
  const todayControl = `${dateHeading(today).replace(/ /g, '')} ▾`;
  const calendarLabel = (date: string) => {
    const [year, month, day] = date.split('-').map(Number);
    return `${year} 年 ${month} 月 ${day} 日${date === today ? '，今天' : ''}`;
  };
  const yesterdayControl = `${
    yesterday.slice(0, 4) === today.slice(0, 4)
      ? dateHeading(yesterday).replace(/ /g, '')
      : yesterday
  } ▾`;
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    applyChanges,
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            nickname: '团团',
            birth: offsetDate(today, -30),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
        settings: [{ id: 'preferences', precision: 'minute', perKind: {} }],
      }),
    ),
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const button = (label: string) =>
    screen.root.findAllByType(Button).find(item => item.props.label === label);
  const press = (label: string) =>
    ReactTestRenderer.act(async () => {
      findPressable(screen.root, label)!.props.onPress();
    });
  const pressSlot = (label: string) =>
    ReactTestRenderer.act(async () => {
      screen.root
        .findAllByProps({ accessibilityLabel: label })
        .find(item => typeof item.props.onPress === 'function')!
        .props.onPress();
    });
  await press('记录');
  const activeProfile = screen.root.findByType(BabyProfiles);
  expect(activeProfile.findByType(BabyAvatar).props).toMatchObject({
    name: '团团',
    size: 36,
  });
  expect(
    screen.root
      .findAllByType(Words)
      .some(item => item.props.children === '记录时间轴'),
  ).toBe(false);
  expect(button('近 7 天')).toBeUndefined();
  await press(todayControl);
  expect(screen.root.findByType(DateCalendar).props.selected).toBe(today);
  expect(hasTabBar(screen.root)).toBe(false);
  expect(button('近 7 天')).toBeDefined();
  await press('日期段');
  await press(calendarLabel(today));
  if (today.slice(0, 7) !== yesterday.slice(0, 7)) await press('上个月');
  await press(calendarLabel(yesterday));
  await press('应用日期段');
  const customRangeControl = `${yesterday} 至 ${today}，日期范围`;
  expect(findPressable(screen.root, customRangeControl)).toBeDefined();
  await press('记一笔');
  expect(screen.root.findByType(DateCalendar).props).toMatchObject({
    minDate: yesterday,
    maxDate: today,
  });
  await press('关闭');
  await press(customRangeControl);
  expect(screen.root.findByType(DateCalendar).props.selectedRange).toEqual({
    start: yesterday,
    end: today,
  });
  await press('近 7 天');
  expect(button('近 7 天 ▾')).toBeDefined();
  expect(button('近一月')).toBeUndefined();
  await press('补记这个时段');
  expect(screen.root.findByType(DateCalendar).props.minDate).toBe(
    offsetDate(today, -6),
  );
  await press('关闭');
  await press('近 7 天 ▾');
  expect(button('近 7 天')!.props.selected).toBe(true);
  await press('近一月');
  expect(button('近一月 ▾')).toBeDefined();
  await press('近一月 ▾');
  expect(hasTabBar(screen.root)).toBe(false);
  if (today.slice(0, 7) !== yesterday.slice(0, 7)) await press('上个月');
  await press(calendarLabel(yesterday));
  expect(hasTabBar(screen.root)).toBe(true);
  expect(button('近 7 天')).toBeUndefined();
  const recordScroll = () =>
    screen.root
      .findAllByType(ScrollView)
      .find(item => item.props.contentOffset)!;
  await ReactTestRenderer.act(async () => {
    recordScroll().props.onScroll({
      nativeEvent: { contentOffset: { y: 240 } },
    });
  });
  await press('首页');
  await press('记录');
  expect(recordScroll().props.contentOffset.y).toBe(240);
  expect(button(yesterdayControl)).toBeDefined();
  await press('补记这个时段');
  await press('多选');
  expect(button('继续')!.props.disabled).toBe(true);
  expect(findPressable(screen.root, '08:00–09:00')).toBeUndefined();
  await pressSlot('00:00–01:00');
  await press('上午');
  expect(findPressable(screen.root, '00:00–01:00')).toBeUndefined();
  await pressSlot('08:00–09:00');
  expect(button('继续')!.props.disabled).toBe(false);
  await press('继续');
  await press('配方奶（奶粉）');
  const amount = (range: string) =>
    screen.root
      .findAllByType(TextInput)
      .find(item => item.props.accessibilityLabel === `${range} 奶量（mL）`)!;
  await ReactTestRenderer.act(async () => {
    amount('00:00–01:00').props.onChangeText('120');
  });
  expect(amount('08:00–09:00').props.value).toBe('');
  expect(amount('01:00–02:00')).toBeUndefined();
  expect(button('保存并继续')).toBeUndefined();
  expect(applyChanges).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async () => {
    amount('08:00–09:00').props.onChangeText('90');
  });
  await press('保存 2 笔');
  expect(applyChanges).toHaveBeenCalledTimes(1);
  const entries = JSON.parse(applyChanges.mock.calls[0][0])
    .filter((row: { table: string }) => row.table === 'events')
    .map((row: { value: unknown }) => row.value);
  expect(entries).toMatchObject([
    { date: yesterday, minute: 0, precision: 'hour', amount: 120 },
    { date: yesterday, minute: 480, precision: 'hour', amount: 90 },
  ]);
  await ReactTestRenderer.act(async () => screen.unmount());
  jest.restoreAllMocks();
});

test('the home feeding time opens multi-select with manual and calendar date entry', async () => {
  const today = dateKey();
  const yesterday = offsetDate(today, -1);
  const calendarDate = offsetDate(today, -2);
  const applyChanges = jest
    .fn()
    .mockRejectedValueOnce(new Error('disk'))
    .mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            nickname: '',
            birth: offsetDate(today, -30),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
      }),
    ),
    applyChanges,
  };
  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const amount = (range: string) =>
    screen.root
      .findAllByType(TextInput)
      .find(item => item.props.accessibilityLabel === `${range} 奶量（mL）`)!;
  const dateInput = () =>
    screen.root
      .findAllByType(TextInput)
      .find(item => item.props.accessibilityLabel === '喂养日期')!;

  try {
    await press('喂养');
    expect(findPressable(screen.root, '瓶喂记录')).toBeUndefined();
    await press('修改精确时间和备注');
    expect(screen.root.findAllByType(TextInput).some(
      input => input.props.accessibilityLabel === '备注（选填）',
    )).toBe(true);
    await press('修改精确时间和备注');
    await press('选择喂养时段，可多选');
    expect(dateInput().props.value).toBe(today);
    await press('选择喂养日期');
    const calendar = screen.root.findByType(DateCalendar);
    expect(calendar.props.selected).toBe(today);
    expect(findPressable(calendar, '下个月')?.props.disabled).toBe(true);
    await chooseCalendarDay(screen.root, today, calendarDate);
    expect(dateInput().props.value).toBe(calendarDate);
    await ReactTestRenderer.act(async () => {
      dateInput().props.onChangeText(yesterday);
    });
    expect(findPressable(screen.root, '00:00–01:00')).toBeUndefined();
    await press('08:00–09:00');
    await ReactTestRenderer.act(async () => {
      amount('08:00–09:00').props.onChangeText('105');
    });
    await press('下午');
    expect(findPressable(screen.root, '08:00–09:00')).toBeUndefined();
    await press('14:00–15:00');
    expect(amount('08:00–09:00').props.value).toBe('105');
    expect(amount('14:00–15:00').props.value).toBe('');
    await press('120 mL');
    expect(amount('08:00–09:00').props.value).toBe('120');
    await ReactTestRenderer.act(async () => {
      amount('14:00–15:00').props.onChangeText('135');
    });
    await ReactTestRenderer.act(async () => {
      dateInput().props.onChangeText(yesterday.slice(0, 7));
    });
    expect(findPressable(screen.root, '保存 2 笔')!.props.disabled).toBe(true);
    await ReactTestRenderer.act(async () => {
      dateInput().props.onChangeText(yesterday);
    });
    expect(amount('14:00–15:00').props.value).toBe('135');
    expect(applyChanges).not.toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      const save = findPressable(screen.root, '保存 2 笔')!.props.onPress;
      save();
      save();
    });
    expect(applyChanges).toHaveBeenCalledTimes(1);
    expect(amount('14:00–15:00').props.value).toBe('135');
    expect(
      screen.root
        .findAllByType(Words)
        .some(node => node.props.children === '保存失败，请重试'),
    ).toBe(true);
    await press('保存 2 笔');
    expect(applyChanges).toHaveBeenCalledTimes(2);
    const entries = JSON.parse(applyChanges.mock.calls[1][0]).filter(
      (row: { table: string }) => row.table === 'events',
    );
    expect(entries).toMatchObject([
      {
        value: { date: yesterday, minute: 480, amount: 120, precision: 'hour' },
      },
      {
        value: { date: yesterday, minute: 840, amount: 135, precision: 'hour' },
      },
    ]);
    expect(findPressable(screen.root, '保存 2 笔')).toBeUndefined();
    await press('撤销');
    expect(JSON.parse(applyChanges.mock.calls[2][0])).toEqual(
      entries.map((row: { id: string }) => ({ table: 'events', id: row.id })),
    );
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('sleep start and wake use grouped time controls with independent dates and precision', async () => {
  const date = offsetDate(dateKey(), -2);
  const endDate = offsetDate(date, 1);
  const onSave = jest.fn();
  const event: CareEvent = {
    id: 'sleep',
    babyId: 'baby',
    date,
    minute: 23 * 60,
    precision: 'hour',
    endDate,
    endMinute: 60,
    endPrecision: 'hour',
    kind: 'sleep',
    source: 'actual',
  };

  function SleepEditor() {
    const [draft, setDraft] = useState(toDraft(event));
    return (
      <EventForm
        birth={date}
        initial={event}
        draft={draft}
        change={setDraft}
        recent={[]}
        onSave={onSave}
      />
    );
  }

  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<SleepEditor />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  try {
    expect(
      findPressable(screen.root, '选择醒来日期')!.props.icon,
    ).toBeDefined();
    await press('睡着时间 23:00–24:00');
    expect(findPressable(screen.root, '08:00–09:00')).toBeUndefined();
    await press('22:00–23:00');
    await press('醒来时间（选填） 01:00–02:00');
    await press('00:00–01:00');
    await press('醒来时间（选填），按分钟');
    await press('醒来时间（选填） 00:00');
    await enterClockTime(screen.root, '醒来时间（选填）', '24', '15');
    expect(findPressable(screen.root, '确定')?.props.disabled).toBe(true);
    await press('关闭');
    await press('醒来时间（选填） 00:00');
    await enterClockTime(screen.root, '醒来时间（选填）', '00', '15');
    await press('确定');
    await press('保存');
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        date,
        minute: 22 * 60,
        precision: 'hour',
        endDate,
        endMinute: 15,
        endPrecision: 'minute',
      }),
    );
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('home custom records batch-save selected hours with the same title and note', async () => {
  const today = dateKey();
  const yesterday = offsetDate(today, -1);
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            nickname: '',
            birth: today,
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
      }),
    ),
    applyChanges,
  };

  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const type = (label: string, value: string) =>
    ReactTestRenderer.act(async () =>
      screen.root
        .findAllByType(TextInput)
        .find(item => item.props.accessibilityLabel === label)!
        .props.onChangeText(value),
    );
  try {
    await press('其他记录');
    const labels = screen.root
      .findAllByType(Button)
      .map(item => item.props.label);
    expect(labels.indexOf('自定义记录')).toBeGreaterThan(
      labels.indexOf('疫苗接种'),
    );
    await press('自定义记录');
    const titles = screen.root
      .findAllByType(Words)
      .map(item => item.props.children);
    expect(titles).toContain('自定义记录 · 宝宝');
    expect(titles).not.toContain('其他护理 · 宝宝');
    await type('记录标题', ' 抚触 ');
    await press('选择记录时段，可多选');
    await press('选择日期');
    await chooseCalendarDay(screen.root, today, yesterday);
    await press('上午');
    await press('08:00–09:00');
    await press('下午');
    await press('14:00–15:00');
    await type('备注（选填）', ' 睡前放松 ');
    expect(applyChanges).not.toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      const save = findPressable(screen.root, '保存 2 笔')!.props.onPress;
      save();
      save();
    });
    expect(applyChanges).toHaveBeenCalledTimes(1);
    const changes = JSON.parse(applyChanges.mock.calls[0][0]);
    expect(changes).toMatchObject(
      [480, 840].map(minute => ({
        table: 'events',
        value: {
          kind: 'other',
          date: yesterday,
          minute,
          precision: 'hour',
          title: '抚触',
          note: '睡前放松',
        },
      })),
    );
    expect(changes[0].id).not.toBe(changes[1].id);
    expect(findPressable(screen.root, '保存 2 笔')).toBeUndefined();
    await press('撤销');
    expect(JSON.parse(applyChanges.mock.calls[1][0])).toEqual(
      changes.map((change: { id: string }) => ({
        table: 'events',
        id: change.id,
      })),
    );
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});

test('deleting the latest bottle feed refreshes the home timer immediately', async () => {
  jest.useFakeTimers({
    doNotFake: [
      'setImmediate',
      'clearImmediate',
      'queueMicrotask',
      'nextTick',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
    ],
  });
  jest.setSystemTime(new Date(2026, 11, 5, 20, 40, 55));
  const today = dateKey();
  const originalLocalData = NativeModules.GrowLocalData;
  const previousFeed: CareEvent = {
    id: 'earlier-feed',
    babyId: 'baby',
    date: today,
    minute: 20 * 60 + 10,
    precision: 'minute',
    kind: 'bottle',
    source: 'actual',
    amount: 90,
  };
  const latestFeed: CareEvent = {
    ...previousFeed,
    id: 'latest-feed',
    minute: 20 * 60 + 35,
    kind: 'formula',
    amount: 120,
  };
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            birth: offsetDate(today, -30),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
        events: [previousFeed, latestFeed],
      }),
    ),
    applyChanges,
  };

  let screen!: ReactTestRenderer.ReactTestRenderer;
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const elapsed = () =>
    screen.root
      .findAllByType(Words)
      .find(
        node =>
          typeof node.props.children === 'string' &&
          node.props.children.startsWith('距上次喂奶 '),
      )?.props.children;

  try {
    await ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
    expect(elapsed()).toBe('距上次喂奶 5 分钟前');
    await press('查看瓶喂记录');
    await press('修改奶量，20:35，120 mL');
    await press('时间、备注和删除');
    jest.setSystemTime(Date.now() + 5000);
    await press('删除记录');
    expect(JSON.parse(applyChanges.mock.calls[0][0])).toEqual([
      {
        table: 'events',
        id: latestFeed.id,
        value: { ...latestFeed, deleted: true },
      },
    ]);
    expect(elapsed()).toBe('距上次喂奶 31 分钟前');
    await press('撤销');
    expect(elapsed()).toBe('距上次喂奶 6 分钟前');
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    NativeModules.GrowLocalData = originalLocalData;
    jest.useRealTimers();
  }
});

test('home quick records update or undo the same event', async () => {
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  const confirmCareRecord = jest.fn();
  const today = dateKey();
  const yesterday = offsetDate(today, -1);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            nickname: '',
            birth: dateKey(),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
      }),
    ),
    applyChanges,
    confirmCareRecord,
  };

  let screen!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    screen = ReactTestRenderer.create(<App />);
  });
  const press = (label: string) =>
    ReactTestRenderer.act(async () =>
      findPressable(screen.root, label)!.props.onPress(),
    );
  const eventWrites = () =>
    applyChanges.mock.calls
      .flatMap(([payload]) => JSON.parse(payload))
      .filter((row: { table: string }) => row.table === 'events');

  try {
    await press('喂养');
    await press('120 mL');
    expect(eventWrites()).toHaveLength(0);
    expect(findPressable(screen.root, '保存并继续')).toBeUndefined();
    await press('保存 · 120 mL');
    const milk = eventWrites()[0];
    expect(milk.value).toMatchObject({ kind: 'formula', amount: 120 });
    await press('查看瓶喂记录');
    await press(
      `修改奶量，${timeLabel(milk.value.minute, milk.value.precision)}，120 mL`,
    );
    const amount = screen.root
      .findAllByType(TextInput)
      .find(item => item.props.accessibilityLabel === '实际喝下的奶量（mL）')!;
    expect(amount.props.value).toBe('120');
    await ReactTestRenderer.act(async () => amount.props.onChangeText('90'));
    await press('保存');
    expect(eventWrites()[1]).toMatchObject({
      id: milk.id,
      value: { amount: 90 },
    });
    await press('嘘嘘 + 便便');
    const diaper = eventWrites()[2];
    expect(diaper.value).toMatchObject({ kind: 'diaper', diaper: 'both' });
    expect(confirmCareRecord).toHaveBeenCalledTimes(1);
    expect(
      screen.root
        .findAllByType(Words)
        .some(
          node =>
            node.props.children?.join?.('') === '换尿布 1 次 · 嘘嘘 1 · 便便 1',
        ),
    ).toBe(true);
    await press('撤销');
    expect(eventWrites()[3]).toEqual({ table: 'events', id: diaper.id });
    expect(
      screen.root
        .findAllByType(Words)
        .some(
          node =>
            node.props.children?.join?.('') === '换尿布 0 次 · 嘘嘘 0 · 便便 0',
        ),
    ).toBe(true);
    await press('换尿布');
    await press('填写换尿布详情');
    expect(findPressable(screen.root, '选择日期')!.props.icon).toBeDefined();
    expect(findPressable(screen.root, '发生时间，按分钟')).toBeDefined();
    expect(
      screen.root
        .findAllByType(TextInput)
        .some(item => item.props.accessibilityLabel === '备注（选填）'),
    ).toBe(true);
    expect(findPressable(screen.root, '保存')).toBeDefined();
    expect(findPressable(screen.root, '保存并继续')).toBeUndefined();
    await press('关闭');

    await press('其他记录');
    expect(findPressable(screen.root, '量体温')).toBeDefined();
    await press('自定义记录');
    expect(findPressable(screen.root, '保存并继续')).toBeUndefined();
    await press('保存');
    expect(eventWrites()).toHaveLength(4);
    const title = screen.root
      .findAllByType(TextInput)
      .find(item => item.props.accessibilityLabel === '记录标题')!;
    await ReactTestRenderer.act(async () => title.props.onChangeText(' 抚触 '));
    await press('修改日期、时间或备注');
    const calendar = findPressable(screen.root, '选择日期')!;
    expect(calendar.props.icon).toBeDefined();
    await press('选择日期');
    await chooseCalendarDay(screen.root, today, yesterday);
    expect(
      screen.root
        .findAllByType(TextInput)
        .find(item => item.props.accessibilityLabel === '日期')!.props.value,
    ).toBe(yesterday);
    await press('发生时间，按小时');
    const timeButton = screen.root
      .findAllByType(Button)
      .find(item => item.props.label.startsWith('时段 '))!;
    await press(timeButton.props.label);
    await press('上午');
    expect(findPressable(screen.root, '14:00–15:00')).toBeUndefined();
    await press('08:00–09:00');
    expect(findPressable(screen.root, '上午')).toBeUndefined();
    await press('发生时间，按分钟');
    await press('时间 08:00');
    await enterClockTime(screen.root, '发生时间', '08', '17');
    await press('确定');
    await press('保存');
    expect(eventWrites()[4].value).toMatchObject({
      kind: 'other',
      title: '抚触',
      date: yesterday,
      minute: 497,
      precision: 'minute',
    });
    await press('记录');
    await press(dateHeading(yesterday));
    expect(
      screen.root
        .findAllByType(Words)
        .some(node => node.props.children === '抚触'),
    ).toBe(true);
  } finally {
    await ReactTestRenderer.act(async () => screen.unmount());
  }
});
