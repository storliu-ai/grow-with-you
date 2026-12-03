import {
  AppState,
  DeviceEventEmitter,
  NativeModules,
  TextInput,
} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import {
  emptyFamilyHost,
  receiveFamily,
  serveFamily,
  type FamilyGuest,
} from '../src/domain/family-sync';
import {
  dateKey,
  defaultSettings,
  emptyData,
  offsetDate,
} from '../src/domain/records';
import { familyInvitationCode } from '../src/storage/family-peer';
import { Button } from '../src/ui/components';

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

test('a member can confirm a new invitation and receive records before the inviter disconnects', async () => {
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
        familyGroup: { name: '家', babyIds: ['baby'] },
        familyHost: {
          ...emptyFamilyHost,
          invite: { token, expiry: Date.now() + 60_000, approveOnAccept: true },
        },
      },
    ],
  };
  let online = true;
  const calls: string[] = [];
  const request = jest.fn(async (_peer: string, raw: string) => {
    const action = JSON.parse(raw).action;
    calls.push(action);
    if (!online) throw new Error('邀请端已离线');
    const result = serveFamily(
      host,
      JSON.parse(raw),
      Date.now(),
      '192.168.1.21',
    );
    host = result.data;
    if (action === 'join') online = false;
    return JSON.stringify(result.response);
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
    await press('加入家庭组');
    await type('家庭邀请码', familyInvitationCode({ endpoint, token }));
    await press('查看邀请');
    expect(calls).toEqual(['preview']);
    expect(host.settings[0].familyHost?.members).toHaveLength(0);
    await type('我在家庭里的称呼', '妈妈');
    await press('同意加入');
    await ReactTestRenderer.act(async () => {
      await jest.advanceTimersByTimeAsync(3001);
    });
    expect(calls).toEqual(['preview', 'join']);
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
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    delete NativeModules.GrowFamilyPeer;
    AppState.currentState = previousAppState;
    jest.useRealTimers();
  }
});

test('a day of baby care saves immediately, batches updates and catches up after an offline morning', async () => {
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
  const request = jest.fn(async (_peer: string, raw: string) => {
    if (!available) throw new Error('管理员离线');
    const result = serveFamily(
      hostData,
      JSON.parse(raw),
      Date.now(),
      listener.address,
    );
    hostData = result.data;
    return JSON.stringify({
      ...result.response,
      peerAddress: administrator.address,
      peerPort: administrator.port,
    });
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
    setTime(13, 55);
    const attemptsBeforeReturn = request.mock.calls.length;
    expect(attemptsBeforeReturn).toBe(3);
    await ReactTestRenderer.act(async () => {
      DeviceEventEmitter.emit('growFamilyRequest', {
        id: 'administrator-online',
        body: JSON.stringify({ action: 'refresh', member }),
        peerAddress: administrator.address,
      });
    });
    await tick();
    expect(request.mock.calls).toHaveLength(attemptsBeforeReturn + 1);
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
  const request = jest
    .fn()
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
                  endpoint: address,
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
    expect(request).toHaveBeenCalledTimes(1);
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
  } finally {
    await ReactTestRenderer.act(async () => screen?.unmount());
    delete NativeModules.GrowFamilyPeer;
    AppState.currentState = previousAppState;
    jest.useRealTimers();
  }
});
