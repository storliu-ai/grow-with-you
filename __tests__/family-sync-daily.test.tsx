import {
  AppState,
  DeviceEventEmitter,
  Linking,
  Modal,
  NativeModules,
  Text,
  TextInput,
} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import {
  emptyFamilyHost,
  dayImportId,
  legacyFamilyChanges,
  receiveFamily,
  serveFamily,
  type FamilyGuest,
} from '../src/domain/family-sync';
import {
  dateKey,
  defaultSettings,
  emptyData,
  offsetDate,
  type Data,
} from '../src/domain/records';
import { familyInvitationCode, familyInvitationLink } from '../src/storage/family-peer';
import { Button, Words } from '../src/ui/components';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: import('react').ReactNode }) =>
    children,
  SafeAreaView: jest.requireActual('react-native').View,
}));

function findPressable(
  root: ReactTestRenderer.ReactTestInstance,
  label: string,
) {
  return (
    root
      .findAllByType(Button)
      .find(
        item =>
          item.props.label === label || item.props.accessibilityLabel === label,
      ) ??
    root
      .findAll(
        item =>
          item.props.accessibilityLabel === label &&
          typeof item.props.onPress === 'function',
      )
      .at(0)
  );
}

test('merging an already imported same-name baby keeps one profile on the member device', async () => {
  const member = { memberId: 'm'.repeat(43), secret: 's'.repeat(43) };
  const endpoint = { address: '192.168.1.20', port: 39742, pin: 'p'.repeat(43) };
  const today = dateKey();
  const baby = { name: '李团团', nickname: '团团', birth: offsetDate(today, -30), sex: 'unknown', checklistAdded: true } as const;
  const shared = { ...baby, id: 'shared' };
  const local = { ...baby, id: 'old' };
  const event = {
    id: 'member-feed', babyId: local.id, kind: 'formula', date: today,
    precision: 'minute', minute: 600, amount: 120, source: 'actual',
  } as const;
  let host: Data = {
    ...emptyData,
    babies: [shared],
    settings: [{
      ...defaultSettings,
      familyGroup: { name: '家', babyIds: [shared.id] },
      familyHost: {
        ...emptyFamilyHost,
        members: [{ id: member.memberId, secret: member.secret, name: '妈妈', approved: true }],
      },
    }],
  };
  const pending: FamilyGuest = {
    ...member, endpoint, status: 'pending', name: '家', caregiverName: '妈妈',
    babyIds: [], localBabyIds: [], revisions: {},
  };
  const first = serveFamily(host, { action: 'sync', member, changes: [] }, 1);
  const device = receiveFamily({ ...emptyData, babies: [local], events: [event] }, pending, first.response, 1);
  const guest = device.settings[0].familyGuest!;
  const changes = legacyFamilyChanges(device, guest, { [local.id]: shared.id });
  const earlier = serveFamily(first.data, { action: 'import', member, changes, dayImportId: dayImportId(changes) }, 2);
  host = earlier.data;
  const oldState = receiveFamily(device, guest, earlier.response, 2);
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify(oldState)),
    applyChanges,
  };
  NativeModules.GrowFamilyPeer = {
    start: jest.fn().mockResolvedValue(JSON.stringify(endpoint)),
    request: jest.fn(async (_endpoint: string, raw: string) => {
      const result = serveFamily(host, JSON.parse(raw), Date.now());
      host = result.data;
      return JSON.stringify(result.response);
    }),
    stop: jest.fn(), pause: jest.fn(), reply: jest.fn(),
  };
  let screen: ReactTestRenderer.ReactTestRenderer | undefined;
  try {
    await ReactTestRenderer.act(async () => { screen = ReactTestRenderer.create(<App />); });
    const press = (label: string) => ReactTestRenderer.act(async () => {
      await findPressable(screen!.root, label)!.props.onPress();
    });
    await press('我的');
    await press('家庭组');
    await press('合并档案与旧记录');
    expect(findPressable(screen!.root, '合并档案与旧记录')).toBeUndefined();
    expect(host.babies).toEqual([shared]);
    expect(host.events).toEqual([{ ...event, babyId: shared.id }]);
    expect(host.settings[0].familyHost?.dayImports?.flatMap(batch => batch.days)).toEqual([]);
    expect(applyChanges.mock.calls.flatMap(([raw]) => JSON.parse(raw))).toContainEqual({
      table: 'babies', id: local.id,
    });
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    delete NativeModules.GrowFamilyPeer;
  }
});

test('day review aligns records and confirms or changes a whole-day choice', async () => {
  const date = dateKey();
  const sameDate = offsetDate(date, -1);
  const feed = {
    id: 'family-feed',
    babyId: 'baby',
    date,
    kind: 'formula',
    amount: 120,
    minute: 555,
    precision: 'minute',
    source: 'actual',
  } as const;
  const diaper = { ...feed, id: 'family-diaper', kind: 'pee', amount: undefined, minute: 625 } as const;
  const shared = { ...feed, id: 'family-wake', kind: 'wake', amount: undefined, minute: 680 } as const;
  const incoming = { ...feed, id: 'member-feed', minute: 540, precision: 'hour', note: '喝完拍嗝' } as const;
  const duplicate = { ...feed, id: 'family-yesterday', date: sameDate };
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify({
      ...emptyData,
      babies: [{ id: 'baby', name: '小宝', nickname: '', birth: offsetDate(date, -30), sex: 'unknown' }],
      events: [feed, diaper, shared, duplicate],
      settings: [{
        ...defaultSettings,
        active: 'baby',
        familyGroup: { name: '我的小窝', caregiverName: '妈妈', babyIds: ['baby'] },
        familyHost: {
          ...emptyFamilyHost,
          dayImports: [{
            id: 'first-import',
            member: '爸爸',
            mergedDays: 1,
            days: [
              { key: JSON.stringify(['baby', date]), babyId: 'baby', date, rows: [
                { table: 'events', row: incoming },
                { table: 'events', row: { ...shared, id: 'member-wake' } },
              ] },
              { key: JSON.stringify(['baby', sameDate]), babyId: 'baby', date: sameDate, rows: [
                { table: 'events', row: { ...duplicate, id: 'member-yesterday' } },
              ] },
            ],
          }],
        },
      }],
    })),
    applyChanges,
  };
  let screen: ReactTestRenderer.ReactTestRenderer | undefined;
  try {
    await ReactTestRenderer.act(async () => { screen = ReactTestRenderer.create(<App />); });
    const press = (label: string) =>
      ReactTestRenderer.act(async () => {
        await findPressable(screen!.root, label)!.props.onPress();
      });
    const shows = (text: string) =>
      screen!.root.findAllByType(Words).some(item =>
        [item.props.children].flat().join('').includes(text),
      );
    await press('我的');
    await press('家庭组');
    expect(shows('1 个日期待核对')).toBe(true);
    await press('去核对');
    expect(screen!.root.findByType(Modal).findAllByProps({ accessibilityRole: 'tablist' })).toHaveLength(0);
    expect(shows('妈妈（家庭）')).toBe(true);
    expect(shows('09:15')).toBe(true);
    expect(shows('爸爸未记')).toBe(true);
    expect(shows('相同记录 · 已合并')).toBe(false);
    await press('展开 1 条已合并记录');
    expect(shows('相同记录 · 已合并')).toBe(true);
    await press('收起已合并记录');
    expect(shows('相同记录 · 已合并')).toBe(false);
    expect(shows('喝完拍嗝')).toBe(true);
    await press('全用爸爸');
    await press('确认所选（1 天）');
    expect(shows('已采用')).toBe(true);
    await press(`${date} 改选`);
    await press('采用 妈妈（家庭）');
    await press('确认所选（1 天）');
    const saved = applyChanges.mock.calls.flatMap(([raw]) => JSON.parse(raw));
    expect(saved.some(item => item.table === 'events' &&
      ['family-yesterday', 'member-yesterday', 'family-wake', 'member-wake'].includes(item.id))).toBe(false);
    expect(saved).toEqual(expect.arrayContaining([
      expect.objectContaining({ table: 'events', value: expect.objectContaining({ id: 'member-feed' }) }),
      expect.objectContaining({ table: 'events', value: expect.objectContaining({ id: 'family-diaper' }) }),
    ]));
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
  }
});

test.each(['current', 'legacy'] as const)('a member can open an invitation and sync with a %s administrator', async administrator => {
  jest.useFakeTimers();
  const previousAppState = AppState.currentState;
  AppState.currentState = 'active';
  const token = 'i'.repeat(43);
  const memberId = 'm'.repeat(43);
  const endpoint = {
    address: '192.168.1.20',
    port: 39742,
    pin: 'a'.repeat(43),
  };
  const discoveredAddress = '192.168.1.22';
  const initialURL = jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(
    administrator === 'current' ? familyInvitationLink({ endpoint, token }) : null,
  );
  let host: import('../src/domain/records').Data = {
    ...emptyData,
    babies: [
      {
        id: 'baby',
        name: '宝宝',
        nickname: '',
        sex: 'unknown',
        birth: dateKey(),
        checklistAdded: true,
      },
    ],
    settings: [
      {
        ...defaultSettings,
        familyGroup: { name: '家', caregiverName: '爸爸', babyIds: ['baby'] },
        familyHost: {
          ...emptyFamilyHost,
          invite: { token, expiry: Date.now() + 60_000, approveOnAccept: true },
        },
      },
    ],
  };
  let online = true;
  const calls: string[] = [];
  let completePreview!: () => void;
  let completeSync!: () => void;
  const waitingForPreview = new Promise<void>(resolve => { completePreview = resolve; });
  const waitingForSync = new Promise<void>(resolve => { completeSync = resolve; });
  const request = jest.fn(async (peer: string, raw: string) => {
    const message = JSON.parse(raw);
    const { action } = message;
    calls.push(action);
    if (!online) throw new Error('邀请端已离线');
    if (action === 'preview') await waitingForPreview;
    else expect(JSON.parse(peer).address).toBe(discoveredAddress);
    if (administrator === 'legacy') delete message.deferSnapshot;
    if (administrator === 'current' && action === 'sync') await waitingForSync;
    const result = serveFamily(
      host,
      message,
      Date.now(),
      '192.168.1.21',
    );
    host = result.data;
    if (action === (administrator === 'legacy' ? 'join' : 'sync')) online = false;
    return JSON.stringify({ ...result.response, peerAddress: discoveredAddress, peerPort: endpoint.port });
  });
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify(emptyData)),
    applyChanges,
  };
  NativeModules.GrowFamilyPeer = {
    start: jest
      .fn()
      .mockResolvedValue(
        JSON.stringify({ ...endpoint, address: '192.168.1.21' }),
      ),
    newSecret: jest
      .fn()
      .mockResolvedValueOnce(memberId)
      .mockResolvedValueOnce('s'.repeat(43)),
    request,
    stop: jest.fn(),
    pause: jest.fn(),
    reply: jest.fn(),
  };
  let screen: ReactTestRenderer.ReactTestRenderer | undefined;
  try {
    await ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
    const press = (label: string) =>
      ReactTestRenderer.act(async () => {
        await findPressable(screen!.root, label)!.props.onPress();
      });
    const type = (label: string, value: string) =>
      ReactTestRenderer.act(async () => {
        screen!.root
          .findAllByType(TextInput)
          .find(item => item.props.accessibilityLabel === label)!
          .props.onChangeText(value);
      });
    const shows = (label: string) =>
      screen!.root
        .findAllByType(Words)
        .some(item => item.props.children === label);
    if (administrator === 'legacy') {
      await press('加入家庭组');
      await type('家庭邀请码', familyInvitationCode({ endpoint, token }));
    }
    const joinAction = () =>
      findPressable(screen!.root.findByType(Modal), '加入家庭组')!;
    expect(shows('已识别邀请，正在查找家庭…')).toBe(true);
    expect(joinAction().props.disabled).toBe(true);
    await ReactTestRenderer.act(async () => {
      completePreview();
    });
    expect(calls).toEqual(['preview']);
    expect(host.settings[0].familyHost?.members).toHaveLength(0);
    expect(joinAction().props.disabled).toBe(true);
    await press('自定义称呼');
    await type('我在家庭里的称呼', '   ');
    expect(joinAction().props.disabled).toBe(true);
    await press('妈妈');
    await ReactTestRenderer.act(async () => joinAction().props.onPress());
    await ReactTestRenderer.act(async () => {
      await jest.advanceTimersByTimeAsync(5);
    });
    if (administrator === 'current') {
      expect(calls).toEqual(['preview', 'join', 'sync']);
      expect(shows('已加入 · 首次同步')).toBe(true);
      expect(host.settings[0].familyHost?.members[0]?.lastSync).toBeUndefined();
      expect(applyChanges.mock.calls.flatMap(([raw]) => JSON.parse(raw)))
        .not.toContainEqual(expect.objectContaining({ table: 'babies', id: 'baby' }));
      await ReactTestRenderer.act(async () => { completeSync(); });
    } else {
      expect(calls).toEqual(['preview', 'join']);
    }
    expect(host.settings[0].familyHost?.members).toMatchObject([
      { id: memberId, approved: true },
    ]);
    expect(applyChanges.mock.calls.flatMap(([raw]) => JSON.parse(raw))).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          table: 'settings',
          value: expect.objectContaining({
            familyGuest: expect.objectContaining({ status: 'joined' }),
          }),
        }),
        expect.objectContaining({ table: 'babies', id: 'baby' }),
      ]),
    );
    expect(shows('爸爸')).toBe(true);
    expect(shows('妈妈')).toBe(true);
    expect(shows('同 Wi-Fi 自动同步')).toBe(true);
    expect(shows('局域网加密')).toBe(true);
    expect(shows('家庭成员 · 2 位')).toBe(true);
    expect(findPressable(screen!.root.findByType(Modal), '邀请家人')).toBeUndefined();
    await press('修改称呼');
    await type('我的称呼', '宝妈');
    await press('保存称呼');
    expect(shows('宝妈')).toBe(true);
    expect(shows('有更改待同步，已保存在本机。')).toBe(true);
    await press('家庭设置');
    const settings = screen!.root.findByType(Modal);
    await ReactTestRenderer.act(async () =>
      findPressable(settings, '添加宝宝')!.props.onPress(),
    );
    await type('姓名', '米粒');
    await type('出生日期', dateKey());
    await press('保存档案');
    expect(shows('等待共享')).toBe(true);
    expect(shows('米粒')).toBe(true);
    const saves = applyChanges.mock.calls.flatMap(([raw]) => JSON.parse(raw));
    const added = saves.find(change => change.table === 'babies' && change.value?.name === '米粒');
    expect(added).toBeDefined();
    expect(saves.some(change =>
      change.value?.familyGuest?.pendingBabyIds?.includes(added.id),
    )).toBe(true);
    expect(host.babies.some(baby => baby.id === added.id)).toBe(false);
    await press('关闭');
    expect(shows('1 位宝宝等待共享，档案已保存在本机。')).toBe(true);
    online = true;
    await press('立即同步');
    expect(host.settings[0].familyHost?.members[0].name).toBe('宝妈');
    expect(host.settings[0].familyGroup?.babyIds).toContain(added.id);
    expect(shows('米粒')).toBe(true);
    expect(shows('1 位宝宝等待共享，档案已保存在本机。')).toBe(false);
    expect(shows('有更改待同步，已保存在本机。')).toBe(false);
    expect(shows('家庭数据已同步')).toBe(true);
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    delete NativeModules.GrowFamilyPeer;
    AppState.currentState = previousAppState;
    initialURL.mockRestore();
    jest.useRealTimers();
  }
});

test('daily care batches updates and catches up with an older administrator after an offline morning', async () => {
  jest.useFakeTimers();
  const previousAppState = AppState.currentState;
  AppState.currentState = 'active';
  const setTime = (hour: number, minute: number) =>
    jest.setSystemTime(new Date(2026, 11, 3, hour, minute, 15));
  setTime(2, 55);
  const member = { memberId: 'm'.repeat(43), secret: 's'.repeat(43) };
  const administrator = {
    address: '192.168.1.20',
    port: 39742,
    pin: 'a'.repeat(43),
  };
  const listener = {
    address: '192.168.1.21',
    port: 39742,
    pin: 'b'.repeat(43),
  };
  let hostData: import('../src/domain/records').Data = {
    ...emptyData,
    babies: [
      {
        id: 'baby',
        name: '宝宝',
        nickname: '',
        birth: '2026-08-03',
        sex: 'unknown',
        checklistAdded: true,
      },
    ],
    settings: [
      {
        ...defaultSettings,
        familyGroup: { name: '家', babyIds: ['baby'] },
        familyHost: {
          ...emptyFamilyHost,
          members: [
            {
              id: member.memberId,
              secret: member.secret,
              name: '妈妈',
              approved: true,
            },
          ],
        },
      },
    ],
  };
  const guest: FamilyGuest = {
    ...member,
    endpoint: administrator,
    name: '家',
    caregiverName: '妈妈',
    status: 'pending',
    babyIds: [],
    localBabyIds: [],
    revisions: {},
  };
  const initial = serveFamily(
    hostData,
    { action: 'sync', member, changes: [] },
    Date.now(),
  );
  const local = receiveFamily(emptyData, guest, initial.response, Date.now());
  let available = true;
  const newAddress = '192.168.8.20';
  let wifiChanged = false;
  const request = jest.fn(async (_peer: string, raw: string, _discover: boolean) => {
    if (!available) throw new Error('管理员离线');
    const result = serveFamily(
      hostData,
      JSON.parse(raw),
      Date.now(),
      listener.address,
    );
    hostData = result.data;
    const response = result.response;
    return JSON.stringify(response.status === 'joined'
      ? {
        status: 'joined', name: response.name, data: response.data,
        ...(wifiChanged && { peerAddress: newAddress, peerPort: administrator.port }),
      }
      : response);
  });
  const applyChanges = jest.fn().mockResolvedValue(undefined);
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(JSON.stringify(local)),
    applyChanges,
  };
  NativeModules.GrowFamilyPeer = {
    start: jest.fn().mockResolvedValue(JSON.stringify(listener)),
    request,
    stop: jest.fn(),
    pause: jest.fn(),
    reply: jest.fn(),
  };
  let screen: ReactTestRenderer.ReactTestRenderer | undefined;
  try {
    await ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
    const press = (label: string) =>
      ReactTestRenderer.act(async () => {
        await findPressable(screen!.root, label)!.props.onPress();
      });
    const tick = async (ms = 3001) => {
      await ReactTestRenderer.act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };
    const feedAndDiaper = async () => {
      await press('喂养');
      await press('120 mL');
      await press('保存 · 120 mL');
      await press('嘘嘘');
    };
    const eventWrites = () =>
      applyChanges.mock.calls.flatMap(([payload]) =>
        JSON.parse(payload).filter(
          (row: { table: string }) => row.table === 'events',
        ),
      );
    await tick();
    expect(request).toHaveBeenCalledTimes(1);

    setTime(3, 0);
    await feedAndDiaper();
    expect(eventWrites()).toHaveLength(2);
    expect(request).toHaveBeenCalledTimes(1);
    await tick();
    expect(request).toHaveBeenCalledTimes(2);
    expect(JSON.parse(request.mock.calls[1][1]).changes).toHaveLength(2);

    available = false;
    setTime(5, 45);
    await feedAndDiaper();
    await tick();
    expect(request).toHaveBeenCalledTimes(3);
    await press('睡着了');
    await tick();
    expect(request).toHaveBeenCalledTimes(3);
    await tick(15 * 60_000);
    expect(request).toHaveBeenCalledTimes(3);

    const morning = [
      [8, 5, '醒了'],
      [8, 10, 'feed'],
      [9, 50, '睡着了'],
      [10, 25, '醒了'],
      [11, 0, 'feed'],
      [12, 45, '睡着了'],
    ] as const;
    for (const [hour, minute, action] of morning) {
      setTime(hour, minute);
      if (action === 'feed') await feedAndDiaper();
      else await press(action);
      await tick();
      expect(request).toHaveBeenCalledTimes(3);
    }
    expect(hostData.events).toHaveLength(2);

    available = true;
    wifiChanged = true;
    setTime(13, 55);
    const attemptsBeforeReturn = request.mock.calls.length;
    expect(attemptsBeforeReturn).toBe(3);
    await ReactTestRenderer.act(async () => {
      DeviceEventEmitter.emit('growFamilyWifiAvailable');
    });
    await tick();
    expect(request.mock.calls).toHaveLength(attemptsBeforeReturn + 1);
    expect(JSON.parse(request.mock.calls[attemptsBeforeReturn][0]).address).toBe(administrator.address);
    expect(request.mock.calls[attemptsBeforeReturn][2]).toBe(true);
    expect(hostData.events).toHaveLength(11);

    const afternoon = [
      [14, 0, '醒了'],
      [14, 5, 'feed'],
      [16, 20, 'feed'],
      [17, 10, '睡着了'],
      [17, 40, '醒了'],
      [19, 10, 'feed'],
    ] as const;
    for (const [hour, minute, action] of afternoon) {
      setTime(hour, minute);
      if (action === 'feed') await feedAndDiaper();
      else await press(action);
      await tick();
    }
    expect(JSON.parse(request.mock.calls[attemptsBeforeReturn + 1][0]).address).toBe(newAddress);
    expect(
      hostData.events.filter(event => event.kind === 'formula'),
    ).toHaveLength(7);
    expect(
      hostData.events.filter(event => event.kind === 'diaper'),
    ).toHaveLength(7);
    expect(
      hostData.events.filter(event => event.kind === 'sleep' && !event.running),
    ).toHaveLength(4);
    expect(new Set(hostData.events.map(event => event.id)).size).toBe(18);
    expect(
      new Set(eventWrites().map((row: { id: string }) => row.id)).size,
    ).toBe(18);
    expect(eventWrites()).toHaveLength(22);
    expect(hostData.settings[0]?.familyHost?.conflicts).toEqual([]);
    const attemptsAfterCare = request.mock.calls.length;
    expect(attemptsAfterCare).toBe(10);
    await press('记录');
    await tick(60_000);
    expect(request.mock.calls).toHaveLength(attemptsAfterCare);
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    delete NativeModules.GrowFamilyPeer;
    AppState.currentState = previousAppState;
    jest.useRealTimers();
  }
});

test('administrator saves wake members once, without discovery or echoing a completed sync', async () => {
  jest.useFakeTimers();
  const previousAppState = AppState.currentState;
  AppState.currentState = 'active';
  const member = { memberId: 'm'.repeat(43), secret: 's'.repeat(43) };
  const address = { address: '192.168.1.21', port: 39742, pin: 'b'.repeat(43) };
  const oldAddress = { ...address, address: '192.168.1.22' };
  const request = jest
    .fn()
    .mockResolvedValueOnce(
      JSON.stringify({
        status: 'ready',
        peerAddress: address.address,
        peerPort: address.port,
      }),
    )
    .mockResolvedValue(JSON.stringify({ status: 'ready' }));
  const reply = jest.fn();
  NativeModules.GrowLocalData = {
    read: jest.fn().mockResolvedValue(
      JSON.stringify({
        ...emptyData,
        babies: [
          {
            id: 'baby',
            name: '宝宝',
            nickname: '',
            birth: offsetDate(dateKey(), -90),
            sex: 'unknown',
            checklistAdded: true,
          },
        ],
        settings: [
          {
            ...defaultSettings,
            familyGroup: { name: '家', babyIds: ['baby'] },
            familyHost: {
              ...emptyFamilyHost,
              members: [
                {
                  id: member.memberId,
                  secret: member.secret,
                  name: '家人',
                  approved: true,
                  endpoint: oldAddress,
                },
              ],
            },
          },
        ],
      }),
    ),
    applyChanges: jest.fn().mockResolvedValue(undefined),
  };
  NativeModules.GrowFamilyPeer = {
    start: jest.fn().mockResolvedValue(''),
    request,
    reply,
    stop: jest.fn(),
    stopSharing: jest.fn(),
    pause: jest.fn(),
  };
  let screen: ReactTestRenderer.ReactTestRenderer | undefined;
  try {
    await ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
    const tick = async (ms = 3001) => {
      await ReactTestRenderer.act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };
    const press = (label: string) =>
      ReactTestRenderer.act(async () => {
        await findPressable(screen!.root, label)!.props.onPress();
      });
    await tick();
    expect(request.mock.calls).toEqual([
      [
        JSON.stringify(oldAddress),
        JSON.stringify({ action: 'refresh', member }),
        true,
      ],
    ]);
    request.mockClear();

    await press('嘘嘘');
    await press('喂养');
    await press('120 mL');
    await press('保存 · 120 mL');
    expect(request).not.toHaveBeenCalled();
    await tick();
    expect(request.mock.calls).toEqual([
      [
        JSON.stringify(address),
        JSON.stringify({ action: 'refresh', member }),
        false,
      ],
    ]);

    const pullFromMember = (id: string) =>
      ReactTestRenderer.act(async () => {
        DeviceEventEmitter.emit('growFamilyRequest', {
          id,
          peerAddress: address.address,
          body: JSON.stringify({
            action: 'sync',
            member,
            listener: address,
            changes: [],
          }),
        });
      });
    await pullFromMember('member-pull');
    expect(JSON.parse(reply.mock.calls[0][1]).data.events).toHaveLength(2);
    await tick(60_000);
    expect(request).toHaveBeenCalledTimes(1);

    request.mockRejectedValueOnce(new Error('成员已离线'));
    await press('便便');
    await tick();
    expect(request).toHaveBeenCalledTimes(2);
    await tick(10 * 60_000);
    await press('嘘嘘 + 便便');
    await tick();
    expect(request).toHaveBeenCalledTimes(2);

    await pullFromMember('member-back-online');
    expect(JSON.parse(reply.mock.calls[1][1]).data.events).toHaveLength(4);
    await press('嘘嘘');
    await tick();
    expect(request).toHaveBeenCalledTimes(3);

    request.mockRejectedValueOnce(new Error('连接超时'));
    await press('便便');
    await tick();
    await press('我的');
    await press('家庭组');
    const shows = (label: string) =>
      screen!.root
        .findAllByType(Words)
        .some(item => String(item.props.children).startsWith(label));
    expect(shows('暂未连接')).toBe(true);
    expect(findPressable(screen!.root, '管理 家人')).toBeDefined();
    request.mockResolvedValueOnce(JSON.stringify({ status: 'invalid' }));
    await press('发起家庭同步');
    expect(shows('暂未收到成员设备确认')).toBe(true);
    expect(shows('设备已响应 · 成员状态未确认')).toBe(true);
    expect(findPressable(screen!.root, '管理 家人')).toBeDefined();
    request.mockResolvedValueOnce(JSON.stringify({ status: 'ready' }));
    await press('发起家庭同步');
    expect(shows('有成员设备已收到同步请求')).toBe(true);
    await ReactTestRenderer.act(async () => {
      DeviceEventEmitter.emit('growFamilyRequest', {
        id: 'member-left',
        peerAddress: address.address,
        body: JSON.stringify({ action: 'leave', member }),
      });
    });
    expect(shows('家人已主动退出')).toBe(true);
    expect(findPressable(screen!.root, '管理 家人')).toBeUndefined();
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    delete NativeModules.GrowFamilyPeer;
    AppState.currentState = previousAppState;
    jest.useRealTimers();
  }
});

test('dismissing an offline departure notice keeps delivery queued across restart', async () => {
  jest.useFakeTimers();
  const previousAppState = AppState.currentState;
  AppState.currentState = 'active';
  const memberId = 'm'.repeat(43);
  const secret = 's'.repeat(43);
  const endpoint = {
    address: '192.168.1.20',
    port: 39742,
    pin: 'a'.repeat(43),
  };
  const baby = {
    id: 'baby',
    name: '宝宝',
    nickname: '',
    sex: 'unknown' as const,
    birth: dateKey(),
    checklistAdded: true,
  };
  let deviceSettings = {
    ...defaultSettings,
    familyGuest: {
      endpoint,
      memberId,
      secret,
      name: '家',
      caregiverName: '妈妈',
      status: 'joined' as const,
      babyIds: ['baby'],
      revisions: {},
      localBabyIds: [],
    },
  } as import('../src/domain/records').Settings;
  let admin = {
    ...emptyData,
    babies: [baby],
    settings: [
      {
        ...defaultSettings,
        familyGroup: { name: '家', babyIds: [baby.id] },
        familyHost: {
          ...emptyFamilyHost,
          members: [{ id: memberId, secret, name: '妈妈', approved: true }],
        },
      },
    ],
  } as import('../src/domain/records').Data;
  let online = false;
  const copyAppVersion = jest.fn().mockResolvedValue(undefined);
  const report = [
    '伴宝成长 v1.0.1-rc.5 (Build 7)',
    '2026-12-04 21:20:01.000  管理员开始监听',
    '2026-12-04 21:21:02.000 +08:00  TCP 连接失败 · 192.168.3.5:51420 → 192.168.3.34:39742 · 原因 等待超时',
  ].join('\n');
  let diagnosticsEnabled = false;
  const setNetworkDiagnosticsEnabled = jest.fn(async (enabled: boolean) => {
    diagnosticsEnabled = enabled;
  });
  const readNetworkDiagnostics = jest.fn().mockResolvedValue(report);
  const copyNetworkDiagnostics = jest.fn().mockResolvedValue(undefined);
  const clearNetworkDiagnostics = jest.fn(async () => {
    readNetworkDiagnostics.mockResolvedValue('暂无家庭网络日志。');
  });
  NativeModules.GrowLocalData = {
    appVersion: '1.0.1-rc.5',
    appBuild: 7,
    copyAppVersion,
    read: async () =>
      JSON.stringify({
        ...emptyData,
        babies: [baby],
        settings: [deviceSettings],
      }),
    applyChanges: async (raw: string) => {
      const next = JSON.parse(raw).find(
        (change: { table: string }) => change.table === 'settings',
      );
      if (next?.value) deviceSettings = next.value;
    },
  };
  NativeModules.GrowFamilyPeer = {
    networkDiagnosticsEnabled: async () => diagnosticsEnabled,
    setNetworkDiagnosticsEnabled,
    readNetworkDiagnostics,
    clearNetworkDiagnostics,
    copyNetworkDiagnostics,
    start: jest.fn().mockResolvedValue(JSON.stringify(endpoint)),
    pause: jest.fn(),
    stop: jest.fn(),
    stopSharing: jest.fn(),
    reply: jest.fn(),
    request: jest.fn(async (_: string, raw: string) => {
      if (!online) throw new Error('offline');
      const { data, response } = serveFamily(
        admin,
        JSON.parse(raw),
        Date.now(),
      );
      admin = data;
      return JSON.stringify(response);
    }),
  };
  let screen: ReactTestRenderer.ReactTestRenderer | undefined;
  const launch = () =>
    ReactTestRenderer.act(async () => {
      screen = ReactTestRenderer.create(<App />);
    });
  const press = (label: string) =>
    ReactTestRenderer.act(async () => {
      await findPressable(screen!.root, label)!.props.onPress();
    });
  try {
    await launch();
    await press('我的');
    const words = screen!.root.findAllByType(Words);
    const backup = words.find(
      item => item.props.children === '加密备份、数据管理与隐私',
    )!;
    expect(words.find(item => item.props.children === '版本信息')?.props).toMatchObject({
      size: backup.props.size,
      strong: backup.props.strong,
    });
    await press('版本信息');
    const aboutWords = screen!.root.findByType(Modal).findAllByType(Words)
      .map(item => [item.props.children].flat().join(''));
    expect(aboutWords).toEqual(expect.arrayContaining([
      '伴宝成长', 'GroWithYou', 'v1.0.1-rc.5', '本地加密 · 局域网直连', '开源许可',
    ]));
    await press('复制版本信息');
    expect(copyAppVersion).toHaveBeenCalledTimes(1);
    expect(findPressable(screen!.root.findByType(Modal), '已复制版本')).toBeDefined();
    expect(findPressable(screen!.root, '家庭网络日志')).toBeUndefined();
    await press('当前版本的版本号');
    await press('当前版本的版本号');
    expect(setNetworkDiagnosticsEnabled).not.toHaveBeenCalled();
    await press('当前版本的版本号');
    expect(setNetworkDiagnosticsEnabled).toHaveBeenCalledWith(true);
    expect(screen!.root.findAllByType(Modal)).toHaveLength(0);
    expect(readNetworkDiagnostics).not.toHaveBeenCalled();
    await press('家庭网络日志');
    expect(readNetworkDiagnostics).toHaveBeenCalledTimes(1);
    const logText = screen!.root.findByType(Modal).findAllByType(Text)
      .map(item => [item.props.children].flat().join(''));
    expect(logText).toEqual(expect.arrayContaining([
      '共 2 条记录 · 仅保存在本机',
      '2026-12-04',
      '21:20:01.000',
      '21:21:02.000',
      '+08:00',
      '192.168.3.5:51420 → 192.168.3.34:39742 · 原因 等待超时',
    ]));
    expect(logText.indexOf('21:21:02.000')).toBeLessThan(logText.indexOf('21:20:01.000'));
    await press('复制日志');
    expect(copyNetworkDiagnostics).toHaveBeenCalledWith(report);
    await press('清空日志');
    expect(clearNetworkDiagnostics).toHaveBeenCalledTimes(1);
    await press('复制日志');
    expect(copyNetworkDiagnostics).toHaveBeenLastCalledWith('暂无家庭网络日志。');
    await press('关闭');
    expect(diagnosticsEnabled).toBe(true);
    await press('家庭网络日志');
    await press('关闭开发者模式');
    expect(setNetworkDiagnosticsEnabled).toHaveBeenLastCalledWith(false);
    expect(findPressable(screen!.root, '家庭网络日志')).toBeUndefined();
    await press('家庭组');
    await press('家庭设置');
    await press('退出家庭组');
    await press('确认退出');
    expect(deviceSettings.familyGuest).toBeUndefined();
    expect(deviceSettings.familyDepartures).toMatchObject([
      { action: 'leave', member: { memberId } },
    ]);
    expect(findPressable(screen!.root, '关闭家庭变更提示')).toBeDefined();
    await press('关闭家庭变更提示');
    expect(findPressable(screen!.root, '关闭家庭变更提示')).toBeUndefined();
    expect(deviceSettings.familyDepartures).toMatchObject([
      { action: 'leave', member: { memberId }, noticeDismissed: true },
    ]);
    expect(admin.settings[0].familyHost?.members).toHaveLength(1);
    await ReactTestRenderer.act(async () => screen?.unmount());
    screen = undefined;
    await launch();
    await press('我的');
    expect(findPressable(screen!.root, '家庭网络日志')).toBeUndefined();
    expect(findPressable(screen!.root, '关闭家庭变更提示')).toBeUndefined();
    online = true;
    await ReactTestRenderer.act(async () => {
      DeviceEventEmitter.emit('growFamilyWifiAvailable');
    });
    expect(admin.settings[0].familyHost?.members).toEqual([]);
    expect(deviceSettings.familyDepartures).toBeUndefined();
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    delete NativeModules.GrowFamilyPeer;
    AppState.currentState = previousAppState;
    jest.useRealTimers();
  }
});
