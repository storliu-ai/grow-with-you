import {
  familyChanges,
  legacyFamilyChanges,
  matchFamilyBabies,
  receiveFamily,
  refreshFromAdministrator,
  resolveFamilyConflict,
  serveFamily,
  type FamilyGuest,
} from '../src/domain/family-sync';
import {
  defaultSettings,
  emptyData,
  type Baby,
  type CareEvent,
  type Data,
} from '../src/domain/records';

const token = 'i'.repeat(43);
const memberId = 'm'.repeat(43);
const secret = 's'.repeat(43);
const member = { memberId, secret };
const date = '2026-11-15';

function baby(id: string, name: string, nickname = ''): Baby {
  return { id, name, nickname, birth: '2026-05-01', sex: 'unknown' };
}

function milk(
  id: string,
  babyId: string,
  amount: number,
  minute = 600,
): CareEvent {
  return {
    id,
    babyId,
    kind: 'formula',
    date,
    minute,
    precision: 'minute',
    source: 'actual',
    amount,
  };
}

function host(approved = true): Data {
  return {
    ...emptyData,
    babies: [baby('shared', '李团团', '团团'), baby('private', '小雨')],
    events: [
      milk('family-milk', 'shared', 120),
      milk('private-milk', 'private', 110),
    ],
    settings: [
      {
        ...defaultSettings,
        familyGroup: { name: '家', babyIds: ['shared'] },
        familyHost: {
          invite: { token, expiry: 100 },
          members: approved
            ? [{ id: memberId, name: '奶奶', secret, approved }]
            : [],
          conflicts: [],
        },
      },
    ],
  };
}

function guest(localBabyIds: string[] = []): FamilyGuest {
  return {
    ...member,
    endpoint: { address: '192.168.1.11', port: 39742, pin: 'p'.repeat(43) },
    status: 'pending',
    name: '家',
    caregiverName: '奶奶',
    babyIds: [],
    revisions: {},
    localBabyIds,
  };
}

test('consumes an invitation once and authorizes only selected data after approval', () => {
  const initial = host(false);
  expect(
    serveFamily(initial, { action: 'preview', token }, 105).response.status,
  ).toBe('invalid');
  const joined = serveFamily(
    initial,
    { action: 'join', token, member: { ...member, name: '奶奶' } },
    10,
  );
  expect(joined.response.status).toBe('pending');
  expect(
    serveFamily(joined.data, { action: 'preview', token }, 15).response.status,
  ).toBe('invalid');
  expect(
    serveFamily(joined.data, { action: 'sync', member, changes: [] }, 20)
      .response.status,
  ).toBe('pending');

  const approved = host();
  const unauthorized = milk('secret-change', 'private', 200);
  const shared = serveFamily(
    approved,
    {
      action: 'sync',
      member,
      changes: [{ table: 'events', id: unauthorized.id, row: unauthorized }],
    },
    50,
  );
  expect(shared.response).toMatchObject({
    status: 'joined',
    data: { babies: [approved.babies[0]], events: [approved.events[0]] },
  });
  expect(shared.data.events).toEqual(approved.events);
  approved.settings[0].familyHost!.members = [];
  expect(
    serveFamily(approved, { action: 'sync', member, changes: [] }, 50).response
      .status,
  ).toBe('removed');
});

test('accepting a new invitation authorizes the member and returns the first snapshot', () => {
  const initial = host(false);
  initial.settings[0].familyHost!.invite = {
    token,
    expiry: 100,
    approveOnAccept: true,
  };
  const request = {
    action: 'join',
    token,
    member: { ...member, name: '奶奶' },
    includeSnapshot: true,
  };
  const result = serveFamily(initial, request, 10);
  expect(result.data.settings[0].familyHost).toMatchObject({
    members: [{ id: memberId, approved: true, lastSync: 10 }],
  });
  expect(result.response).toMatchObject({
    status: 'joined',
    data: { babies: [initial.babies[0]], events: [initial.events[0]] },
  });
  expect(serveFamily(result.data, request, 20).response).toEqual(
    result.response,
  );
  expect(
    serveFamily(
      result.data,
      {
        ...request,
        member: { ...request.member, memberId: 'x'.repeat(43) },
      },
      20,
    ).response.status,
  ).toBe('invalid');
  expect(serveFamily(host(false), request, 10).response.status).toBe('pending');
});

test('automatically maps unique names and nicknames and asks about ambiguous or absent matches', () => {
  expect(
    matchFamilyBabies(
      [
        baby('a', '李团团'),
        baby('b', '平平'),
        baby('c', '小花'),
        baby('d', '豆豆'),
      ],
      [
        baby('x', '团团', '李团团'),
        baby('y', '陈平', '平平'),
        baby('z', '丁平', '平平'),
        baby('w', 'Ｘ', '豆豆'),
      ],
    ),
  ).toEqual({ a: 'x', d: 'w' });
});

test('receiving family data preserves local history and opted-in duplicates await a decision', () => {
  const local: Data = {
    ...emptyData,
    babies: [baby('old', '团团')],
    events: [milk('old-milk', 'old', 150), milk('separate', 'old', 130, 900)],
  };
  const owner = host();
  const response = serveFamily(
    owner,
    { action: 'sync', member, changes: [] },
    50,
  ).response;
  const receiving = receiveFamily(local, guest(['old']), response, 50);
  expect(receiving.events.map(event => event.id)).toEqual([
    'old-milk',
    'separate',
    'family-milk',
  ]);
  const joined = receiving.settings[0].familyGuest!;
  expect(familyChanges(receiving, joined)).toEqual([]);

  const operation = {
    action: 'import',
    member,
    changes: legacyFamilyChanges(receiving, joined, { old: 'shared' }),
  };
  const imported = serveFamily(owner, operation, 60).data;
  expect(imported.events.map(event => event.id)).toEqual([
    'family-milk',
    'private-milk',
    'separate',
  ]);
  const conflict = imported.settings[0].familyHost!.conflicts[0];
  expect(conflict).toMatchObject({
    existingId: 'family-milk',
    incomingId: 'old-milk',
  });
  const decided = resolveFamilyConflict(imported, conflict.key, 'member');
  const retry = serveFamily(decided, operation, 70).data;
  expect(retry.settings[0].familyHost!.conflicts).toEqual([]);
  expect(retry.events.filter(event => event.babyId === 'shared')).toEqual([
    milk('separate', 'shared', 130, 900),
    milk('old-milk', 'shared', 150),
  ]);
});

test('normal sync accepts independent edits and preserves concurrent versions for review', () => {
  const owner = host();
  const initial = serveFamily(
    owner,
    { action: 'sync', member, changes: [] },
    50,
  ).response;
  const receiving = receiveFamily(emptyData, guest(), initial, 50);
  const edited = {
    ...receiving,
    events: [
      milk('family-milk', 'shared', 140),
      milk('new', 'shared', 50, 900),
    ],
  };
  owner.events[0] = milk('family-milk', 'shared', 160);
  const result = serveFamily(
    owner,
    {
      action: 'sync',
      member,
      changes: familyChanges(edited, receiving.settings[0].familyGuest!),
    },
    70,
  );
  expect(result.data.events).toContainEqual(milk('new', 'shared', 50, 900));
  expect(result.data.events).toContainEqual(milk('family-milk', 'shared', 160));
  expect(result.data.settings[0].familyHost!.conflicts).toMatchObject([
    { row: { amount: 140 } },
  ]);
});

test('an ongoing pull retains later edits and still detects a concurrent conflict', () => {
  const owner = host();
  const initial = serveFamily(
    owner,
    { action: 'sync', member, changes: [] },
    50,
  );
  const receiving = receiveFamily(emptyData, guest(), initial.response, 50);
  const joined = receiving.settings[0].familyGuest!;
  const sent = { ...receiving, events: [milk('family-milk', 'shared', 130)] };
  owner.events[0] = milk('family-milk', 'shared', 160);
  const reply = serveFamily(
    owner,
    { action: 'sync', member, changes: familyChanges(sent, joined) },
    60,
  );
  const latest = {
    ...sent,
    events: [
      milk('family-milk', 'shared', 140),
      milk('later', 'shared', 80, 700),
    ],
  };
  const merged = receiveFamily(latest, joined, reply.response, 60, sent);
  expect(merged.events).toHaveLength(latest.events.length);
  expect(merged.events).toEqual(expect.arrayContaining(latest.events));
  const retry = serveFamily(
    reply.data,
    {
      action: 'sync',
      member,
      changes: familyChanges(merged, merged.settings[0].familyGuest!),
    },
    70,
  );
  expect(retry.data.events).toContainEqual(milk('family-milk', 'shared', 160));
  expect(retry.data.events).toContainEqual(milk('later', 'shared', 80, 700));
  expect(
    retry.data.settings[0].familyHost!.conflicts.map(conflict => conflict.row),
  ).toContainEqual(milk('family-milk', 'shared', 140));
});

test('an approved device can register its authenticated address and verify a refresh request', () => {
  const listener = {
    address: '192.168.1.250',
    port: 39742,
    pin: 'l'.repeat(43),
  };
  const result = serveFamily(
    host(),
    { action: 'sync', member, changes: [], listener },
    60,
    '192.168.1.12',
  );
  expect(result.data.settings[0].familyHost!.members[0].endpoint).toEqual({
    ...listener,
    address: '192.168.1.12',
  });
  const local = receiveFamily(emptyData, guest(), result.response, 60);
  expect(refreshFromAdministrator(local, { action: 'refresh', member })).toBe(
    true,
  );
  expect(
    refreshFromAdministrator(local, {
      action: 'refresh',
      member: { ...member, secret: 'x'.repeat(43) },
    }),
  ).toBe(false);
});
