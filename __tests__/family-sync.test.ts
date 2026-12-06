import {
  acknowledgeFamilyDepartures,
  familyChanges,
  dayImportId,
  familyDayRows,
  familyDayVersion,
  legacyFamilyChanges,
  matchFamilyBabies,
  receiveFamily,
  revokeFamilyMember,
  refreshFromAdministrator,
  resolveFamilyConflict,
  resolveFamilyDays,
  serveFamily,
  withFamilyDepartures,
  withFamilySettings,
  type FamilyGuest,
} from '../src/domain/family-sync';
import {
  defaultSettings,
  emptyData,
  type Baby,
  type CareEvent,
  type Data,
  type Reminder,
} from '../src/domain/records';
import { pendingSupplement, supplementRingsOnDevice } from '../src/domain/supplement';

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

test('a new family member receives a supplement silently and can sync its completion', () => {
  const administrator = host();
  const reminder: Reminder = {
    id: 'supplement-shared',
    babyId: 'shared',
    title: '补奶提醒',
    supplement: {
      at: 1790000000000,
      token: 'shared-schedule',
      deviceId: 'owner-phone',
      mode: 'alarm',
      expectedAmount: 60,
      feedId: 'family-milk',
    },
  };
  administrator.reminders = [
    reminder,
    { ...reminder, id: 'supplement-private', babyId: 'private' },
  ];
  const snapshot = serveFamily(administrator, { action: 'sync', member, changes: [] }, 1).response;
  const device = receiveFamily(emptyData, guest(), snapshot, 1);
  expect(device.reminders).toEqual([reminder]);
  const pending = device.reminders.find(pendingSupplement);
  expect(pending).toBeDefined();
  expect(supplementRingsOnDevice({
    deviceId: 'new-phone', notifications: true, exactAlarms: true,
  }, pending)).toBe(false);
  const complete = { ...reminder, completed: true };
  const updated = serveFamily(administrator, {
    action: 'sync',
    member,
    changes: familyChanges({ ...device, reminders: [complete] }, device.settings[0].familyGuest!),
  }, 2);
  expect(updated.data.reminders.find(row => row.id === reminder.id)).toEqual(complete);
});

test('an approved member can share a new baby and its offline records in one sync', () => {
  const administrator = host();
  const joined = serveFamily(administrator, { action: 'sync', member, changes: [] }, 1).response;
  let device = receiveFamily(emptyData, guest(), joined, 1);
  const profile = baby('new-baby', '米粒');
  const feed = milk('new-baby-feed', profile.id, 120);
  device = withFamilySettings({
    ...device,
    babies: [...device.babies, profile],
    events: [...device.events, feed],
  }, {
    familyGuest: { ...device.settings[0].familyGuest!, pendingBabyIds: [profile.id] },
  });
  const memberState = device.settings[0].familyGuest!;
  const request = {
    action: 'sync',
    member,
    newBabyIds: [profile.id, 'private'],
    changes: [
      ...familyChanges(device, memberState),
      { table: 'babies', id: 'private', row: baby('private', '不应被共享') },
    ],
  };
  const oldReply = serveFamily(administrator, { ...request, newBabyIds: undefined }, 2).response;
  if (oldReply.status !== 'joined') throw new Error('Expected a family snapshot');
  delete oldReply.supportsSharedBabyCreation;
  const waiting = receiveFamily(device, memberState, oldReply, 2);
  expect(waiting.settings[0].familyGuest).toMatchObject({
    pendingBabyIds: [profile.id],
    supportsSharedBabyCreation: false,
  });
  expect(waiting.events).toContainEqual(feed);

  for (const blocked of [host(false), withFamilySettings(administrator, {
    familyHost: {
      ...administrator.settings[0].familyHost!,
      members: [{ id: memberId, name: '奶奶', secret, approved: false }],
    },
  })]) {
    expect(serveFamily(blocked, request, 3).data.babies).not.toContainEqual(profile);
  }
  const published = serveFamily(administrator, request, 4);
  expect(published.data.settings[0].familyGroup?.babyIds).toEqual(['shared', profile.id]);
  expect(published.data.babies.find(baby => baby.id === 'private')?.name).toBe('小雨');
  expect(published.data.events).toContainEqual(feed);
  const retried = serveFamily(published.data, request, 5);
  expect(retried.data.babies.filter(baby => baby.id === profile.id)).toHaveLength(1);
  expect(retried.data.events.filter(event => event.id === feed.id)).toHaveLength(1);
  const lateFeed = milk('late-feed', profile.id, 90);
  const received = receiveFamily(
    { ...waiting, events: [...waiting.events, lateFeed] },
    waiting.settings[0].familyGuest!,
    published.response,
    5,
    waiting,
  );
  expect(received.settings[0].familyGuest?.pendingBabyIds).toBeUndefined();
  expect(received.settings[0].familyGuest?.babyIds).toContain(profile.id);
  expect(familyChanges(received, received.settings[0].familyGuest!)).toMatchObject([
    { table: 'events', row: lateFeed },
  ]);
});

test('keeps a legacy invitation valid and authorizes only selected data after approval', () => {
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
  ).toBe('preview');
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
  ).toBe('joined');
  expect(serveFamily(host(false), request, 10).response.status).toBe('pending');
});

test('a single invitation admits ten new members before expiry and keeps retries idempotent', () => {
  let owner = host();
  owner.settings[0].familyHost!.invite!.approveOnAccept = true;
  const preview = { action: 'preview', token };
  const request = (index: number, invitationToken = token) => ({
    action: 'join',
    token: invitationToken,
    member: {
      memberId: `device${index}`.padEnd(43, 'x'),
      secret,
      name: `家人 ${index}`,
    },
    includeSnapshot: true,
  });
  expect(serveFamily(owner, request(1), 100).response.status).toBe('invalid');
  for (let index = 1; index <= 10; index++) {
    expect(serveFamily(owner, preview, 50).response.status).toBe('preview');
    const result = serveFamily(owner, request(index), 50);
    expect(result.response.status).toBe('joined');
    owner = result.data;
    expect(serveFamily(owner, request(index), 51).data).toBe(owner);
  }
  owner = JSON.parse(JSON.stringify(owner));
  expect(owner.settings[0].familyHost?.members).toHaveLength(11);
  expect(serveFamily(owner, request(9), 100).response.status).toBe('joined');
  expect(serveFamily(owner, preview, 60).response.status).toBe('invalid');
  expect(serveFamily(owner, request(11), 60)).toEqual({
    data: owner,
    response: { status: 'invalid' },
  });
  owner = serveFamily(owner, { action: 'leave', member: request(1).member }, 65).data;
  expect(serveFamily(owner, request(11), 70).response.status).toBe('invalid');
  const newToken = 'j'.repeat(43);
  owner.settings[0].familyHost!.invite = {
    token: newToken,
    expiry: 150,
    approveOnAccept: true,
  };
  expect(serveFamily(owner, request(11), 75).response.status).toBe('invalid');
  expect(serveFamily(owner, request(11, newToken), 75).response.status).toBe('joined');
});

test('an invitation that becomes unavailable after preview can be retried with a new code', () => {
  const memberWaiting = { ...guest(), joinToken: token };
  const result = receiveFamily(emptyData, memberWaiting, { status: 'invalid' }, 50);
  expect(result.settings[0].familyGuest).toMatchObject({
    status: 'removed',
    removalReason: 'invitationUnavailable',
    joinToken: undefined,
  });
  expect(result.settings[0].familyDepartures).toBeUndefined();
});

test('approved members see the roster and nickname sync preserves a newer local edit', () => {
  const owner = host();
  owner.settings[0].familyGroup!.caregiverName = '爸爸';
  owner.settings[0].familyHost!.members.push(
    {
      id: 'b'.repeat(43),
      secret: 'k'.repeat(43),
      name: '妈妈',
      approved: true,
    },
    {
      id: 'c'.repeat(43),
      secret: 'l'.repeat(43),
      name: '待确认成员',
      approved: false,
    },
  );
  const request = {
    action: 'sync',
    member,
    changes: [],
    caregiverName: '奶奶',
  };
  const first = serveFamily(owner, request, 50);
  expect(first.response).toMatchObject({
    people: [
      { name: '爸爸', role: 'administrator' },
      { name: '奶奶', role: 'member', self: true },
      { name: '妈妈', role: 'member', self: false },
    ],
  });
  const joined = receiveFamily(emptyData, guest(), first.response, 50);
  const sentGuest = joined.settings[0].familyGuest!;
  const edited = withFamilySettings(joined, {
    familyGuest: {
      ...sentGuest,
      caregiverName: '姥姥',
      caregiverNamePending: true,
    },
  });
  const received = receiveFamily(edited, sentGuest, first.response, 55, joined);
  expect(received.settings[0].familyGuest).toMatchObject({
    caregiverName: '姥姥',
    caregiverNamePending: true,
  });
  const forbidden = serveFamily(
    owner,
    {
      ...request,
      member: { ...member, secret: 'x'.repeat(43) },
      caregiverName: '姥姥',
    },
    60,
  );
  expect(forbidden.response).toEqual({ status: 'removed' });
  expect(forbidden.data).toBe(owner);
  const confirmed = serveFamily(
    first.data,
    { ...request, caregiverName: '姥姥' },
    60,
  );
  expect(confirmed.data.settings[0].familyHost?.members[0].name).toBe('姥姥');
  const active = received.settings[0].familyGuest!;
  expect(
    receiveFamily(received, active, confirmed.response, 60).settings[0]
      .familyGuest,
  ).toMatchObject({
    caregiverName: '姥姥',
    caregiverNamePending: false,
    people: expect.arrayContaining([
      { name: '姥姥', role: 'member', self: true },
    ]),
  });
});

test('only a unique normalized full name matches automatically', () => {
  expect(
    matchFamilyBabies(
      [
        baby('a', ' 李团团 '),
        baby('b', '平平'),
        baby('c', '', '小花'),
        baby('d', 'x'),
        baby('e', '朵朵'),
        baby('f', '朵朵'),
      ],
      [
        baby('x', '李团团', '团团'),
        baby('y', '平平', '小平'),
        baby('z', '平平', '大平'),
        baby('w', 'Ｘ', '豆豆'),
        baby('flower', '小花'),
        baby('duoduo', '朵朵'),
      ],
    ),
  ).toEqual({ a: 'x', d: 'w' });
});

test('acknowledged history import collapses matching profiles, including duplicates left by older imports', () => {
  const administrator = host();
  const snapshot = serveFamily(administrator, { action: 'sync', member, changes: [] }, 1).response;
  const localBaby = baby('old', '李团团');
  const sibling = baby('sibling', '李豆豆');
  const localEvent = { ...milk('earlier-milk', localBaby.id, 140), date: '2026-11-14' };
  const conflictingEvent = milk('other-milk', localBaby.id, 150);
  const local = receiveFamily({
    ...emptyData,
    babies: [localBaby, sibling],
    events: [localEvent, conflictingEvent],
  }, guest(), snapshot, 1);
  const sent = withFamilySettings(local, {
    active: localBaby.id,
    activeGroup: 'siblings',
    babyGroups: [{ id: 'siblings', babyIds: [localBaby.id, sibling.id] }],
  });
  const joined = sent.settings[0].familyGuest!;
  const mapping = matchFamilyBabies([localBaby, sibling], [administrator.babies[0]]);
  const changes = legacyFamilyChanges(sent, joined, mapping);
  const request = { action: 'import', member, changes, dayImportId: dayImportId(changes) } as const;
  const first = serveFamily(administrator, request, 2);
  const retry = serveFamily(first.data, request, 3);
  expect(retry.response).toMatchObject({ dayImport: { mergedDays: 1, reviewDays: 1 } });

  const concurrent = { ...sent, events: [...sent.events, milk('late', localBaby.id, 160)] };
  const preserved = receiveFamily(concurrent, joined, retry.response, 3, sent, mapping);
  expect(preserved.babies).toContainEqual(localBaby);
  expect(preserved.events).toContainEqual(milk('late', localBaby.id, 160));

  const merged = receiveFamily(sent, joined, retry.response, 3, sent, mapping);
  expect(merged.babies.map(profile => profile.id)).toEqual(['sibling', 'shared']);
  expect(merged.events).toContainEqual({ ...localEvent, babyId: 'shared' });
  expect(merged.events.some(event => event.babyId === localBaby.id)).toBe(false);
  expect(merged.settings[0]).toMatchObject({
    active: 'shared',
    activeGroup: 'siblings',
    babyGroups: [{ id: 'siblings', babyIds: ['shared', 'sibling'] }],
  });
  expect(retry.data.settings[0].familyHost?.dayImports?.[0].days[0].rows)
    .toContainEqual({ table: 'events', row: { ...conflictingEvent, babyId: 'shared' } });
  expect(familyChanges(merged, merged.settings[0].familyGuest!)).toEqual([]);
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

test('historical imports merge single-source days and resolve overlapping days as whole sets', () => {
  const day = (index: number) => `2026-11-0${index}`;
  const original = host();
  original.events = [
    ...[1, 2, 3, 4, 5].map(i => ({
      ...milk(`a${i}`, 'shared', 100),
      date: day(i),
    })),
    { ...milk('private4', 'private', 80), date: day(4) },
  ];
  original.measurements = [
    { id: 'a4-weight', babyId: 'shared', date: day(4), weight: 5 },
  ];
  const changes = [4, 5, 6, 7].map(i => ({
    table: 'events' as const,
    id: `b${i}`,
    row: { ...milk(`b${i}`, 'shared', 150, 730), date: day(i) },
  }));
  const request = {
    action: 'import',
    member,
    changes,
    dayImportId: dayImportId(changes),
  };
  const uploaded = serveFamily(original, request, 60);
  expect(uploaded.response).toMatchObject({
    dayImport: { mergedDays: 2, reviewDays: 2 },
  });
  const batch = uploaded.data.settings[0].familyHost!.dayImports![0];
  expect(batch.days.map(item => item.date)).toEqual([day(4), day(5)]);
  expect(uploaded.data.events.map(item => item.id)).toEqual([
    'a1',
    'a2',
    'a3',
    'a4',
    'a5',
    'private4',
    'b6',
    'b7',
  ]);
  const retry = serveFamily(uploaded.data, request, 65).data;
  expect(retry.events).toEqual(uploaded.data.events);
  expect(retry.settings[0].familyHost!.dayImports).toHaveLength(1);
  const selections = (choices: ('family' | 'member')[]) =>
    Object.fromEntries(
      batch.days.map((entry, index) => [
        entry.key,
        {
          choice: choices[index],
          version: familyDayVersion(
            familyDayRows(retry, entry.babyId, entry.date),
          ),
        },
      ]),
    );
  const mixed = resolveFamilyDays(
    retry,
    batch.id,
    selections(['family', 'member']),
  );
  expect(mixed.events.map(item => item.id).sort()).toEqual([
    'a1',
    'a2',
    'a3',
    'a4',
    'b5',
    'b6',
    'b7',
    'private4',
  ]);
  expect(mixed.measurements).toEqual(original.measurements);
  const bulk = resolveFamilyDays(
    retry,
    batch.id,
    selections(['member', 'member']),
  );
  expect(bulk.events.map(item => item.id).sort()).toEqual([
    'a1',
    'a2',
    'a3',
    'b4',
    'b5',
    'b6',
    'b7',
    'private4',
  ]);
  expect(bulk.measurements).toEqual([]);
  const four = batch.days[0];
  const restored = resolveFamilyDays(bulk, batch.id, {
    [four.key]: {
      choice: 'family',
      version: familyDayVersion(familyDayRows(bulk, four.babyId, four.date)),
    },
  });
  expect(restored.measurements).toEqual(original.measurements);
  expect(restored.events.some(item => item.id === 'a4')).toBe(true);
  const edited = {
    ...retry,
    events: [...retry.events, { ...milk('late4', 'shared', 80), date: day(4) }],
  };
  expect(() =>
    resolveFamilyDays(edited, batch.id, selections(['member', 'member'])),
  ).toThrow('当天的家庭记录有新变动');
});

test('identical legacy days are merged once and extra or changed records still require review', () => {
  const original = host();
  const differentDate = '2026-11-16';
  const repeatedDate = '2026-11-17';
  const feed = milk('family-feed', 'shared', 120);
  original.events = [
    feed,
    { ...feed, id: 'family-second-feed' },
    { ...feed, id: 'family-different', date: differentDate },
    { ...feed, id: 'family-repeated', date: repeatedDate },
  ];
  const changes = [
    { ...feed, id: 'member-feed', batchId: 'mobile-batch' },
    { ...feed, id: 'member-second-feed' },
    { ...feed, id: 'member-different', date: differentDate, note: '喝完拍嗝' },
    { ...feed, id: 'member-repeated', date: repeatedDate },
    { ...feed, id: 'member-extra', date: repeatedDate },
  ].map(row => ({ table: 'events' as const, id: row.id, row }));
  const request = { action: 'import', member, changes, dayImportId: dayImportId(changes) };
  const result = serveFamily(original, request, 60);
  expect(result.data.events).toEqual(original.events);
  expect(result.response).toMatchObject({ dayImport: { mergedDays: 1, reviewDays: 2 } });
  expect(result.data.settings[0].familyHost?.dayImports?.[0].days.map(day => day.date))
    .toEqual([differentDate, repeatedDate]);
  const retry = serveFamily(result.data, request, 65);
  expect(retry.response).toMatchObject({ dayImport: { mergedDays: 1, reviewDays: 2 } });
  expect(retry.data.events).toEqual(original.events);
});

test('leaving removes the right member once and keeps family records intact', () => {
  const original = host();
  const rejected = serveFamily(
    original,
    { action: 'leave', member: { ...member, secret: 'x'.repeat(43) } },
    55,
  );
  expect(rejected).toEqual({ data: original, response: { status: 'invalid' } });
  const first = serveFamily(original, { action: 'leave', member }, 60);
  expect(first.response).toEqual({ status: 'removed' });
  expect(first.data.settings[0].familyHost?.members).toEqual([]);
  expect(first.data.settings[0].familyHost?.lastDeparture).toEqual({
    name: '奶奶',
    kind: 'left',
    at: 60,
  });
  expect(first.data.events).toBe(original.events);
  expect(serveFamily(first.data, { action: 'leave', member }, 61).data).toBe(
    first.data,
  );
});

test('deleted families notify online members and still revoke a member reconnecting later', () => {
  const original = host();
  const active = { ...guest(), status: 'joined' as const };
  const receiver = withFamilySettings(original, {
    familyHost: undefined,
    familyGroup: undefined,
    familyGuest: active,
  });
  const notice = revokeFamilyMember(
    original.settings[0].familyHost!.members[0],
    'familyDeleted',
  );
  const deleted = withFamilyDepartures(
    original,
    { familyGroup: undefined, familyHost: undefined },
    [notice],
  );
  const bad = serveFamily(
    receiver,
    { action: 'revoke', member: { ...member, secret: 'x'.repeat(43) } },
    55,
  );
  expect(bad).toEqual({ data: receiver, response: { status: 'invalid' } });
  const pushed = serveFamily(
    receiver,
    { action: 'revoke', member, reason: notice.reason },
    60,
  );
  expect(pushed.response).toEqual({ status: 'removed' });
  expect(pushed.data.settings[0].familyGuest?.status).toBe('removed');
  expect(pushed.data.settings[0].familyGuest?.removalReason).toBe(
    'familyDeleted',
  );
  expect(pushed.data.events).toBe(receiver.events);
  expect(
    acknowledgeFamilyDepartures(deleted, [notice]).settings[0].familyDepartures,
  ).toBeUndefined();

  const pulled = serveFamily(
    deleted,
    { action: 'sync', member, changes: [] },
    70,
  );
  expect(pulled.response).toEqual({
    status: 'removed',
    confirmDeparture: true,
    reason: 'familyDeleted',
  });
  const next = receiveFamily(receiver, active, pulled.response, 70);
  expect(next.settings[0].familyGuest?.status).toBe('removed');
  expect(next.settings[0].familyGuest?.removalReason).toBe('familyDeleted');
  expect(next.events).toBe(receiver.events);
  const receipt = next.settings[0].familyDepartures![0];
  expect(receipt.action).toBe('leave');
  const acknowledged = serveFamily(
    deleted,
    { action: receipt.action, member: receipt.member },
    71,
  );
  expect(acknowledged.response).toEqual({ status: 'removed' });
  expect(acknowledged.data.settings[0].familyDepartures).toBeUndefined();
});
