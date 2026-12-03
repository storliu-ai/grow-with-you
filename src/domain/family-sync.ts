import {
  babyName,
  defaultSettings,
  eventTitle,
  parseDate,
  kinds,
  newId,
  type Baby,
  type CareEvent,
  type Data,
  type FamilyGroup,
} from './records';

export const familyTables = [
  'babies',
  'events',
  'measurements',
  'plans',
  'reminders',
] as const;
export type FamilyTable = (typeof familyTables)[number];
type FamilyRecord = Data[FamilyTable][number];
export type FamilySnapshot = Pick<Data, FamilyTable>;
export type FamilyEndpoint = { address: string; port: number; pin: string };
export type FamilyInvite = { endpoint: FamilyEndpoint; token: string };
export type FamilyMember = {
  id: string;
  name: string;
  secret: string;
  approved: boolean;
  lastSync?: number;
  endpoint?: FamilyEndpoint;
};
export type FamilyAccess = { memberId: string; secret: string };
type FamilyChange = {
  table: FamilyTable;
  id: string;
  before?: string;
  row?: FamilyRecord;
};
export type FamilyConflict = {
  key: string;
  table: FamilyTable;
  existingId: string;
  incomingId: string;
  row?: FamilyRecord;
  member: string;
};
export type FamilyHost = {
  invite?: { token: string; expiry: number; approveOnAccept?: boolean };
  members: FamilyMember[];
  conflicts: FamilyConflict[];
  resolved?: string[];
};
export type FamilyGuest = FamilyAccess & {
  endpoint: FamilyEndpoint;
  status: 'pending' | 'joined' | 'removed';
  joinToken?: string;
  name: string;
  caregiverName: string;
  lastSync?: number;
  babyIds: string[];
  revisions: Record<string, string>;
  localBabyIds: string[];
};
export type FamilyRequest =
  | { action: 'preview'; token: string }
  | { action: 'refresh'; member: FamilyAccess }
  | {
      action: 'join';
      token: string;
      member: FamilyAccess & { name: string };
      listener?: FamilyEndpoint;
      includeSnapshot?: boolean;
    }
  | {
      action: 'sync' | 'import';
      member: FamilyAccess;
      changes: FamilyChange[];
      listener?: FamilyEndpoint;
    };
export type FamilyResponse =
  | { status: 'invalid' | 'pending' | 'removed' | 'ready' }
  | { status: 'preview'; name: string; babies: string[] }
  | { status: 'joined'; name: string; data: FamilySnapshot };

export const emptyFamilyHost: FamilyHost = { members: [], conflicts: [] };

function owner(table: FamilyTable, row: FamilyRecord): string {
  return table === 'babies'
    ? row.id
    : (row as Exclude<FamilyRecord, Baby>).babyId;
}

function key(table: FamilyTable, id: string) {
  return `${table}:${id}`;
}

function isTable(value: unknown): value is FamilyTable {
  return familyTables.some(table => table === value);
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 160;
}

function validSecret(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
}

function validRecord(
  table: FamilyTable,
  input: unknown,
): input is FamilyRecord {
  if (!input || typeof input !== 'object') return false;
  const row = input as Record<string, unknown>;
  if (!validId(row.id)) return false;
  if (table === 'babies') {
    return (
      (typeof row.name === 'string' || typeof row.nickname === 'string') &&
      typeof row.birth === 'string' &&
      !!parseDate(row.birth) &&
      ['female', 'male', 'unknown'].some(sex => sex === row.sex)
    );
  }
  if (!validId(row.babyId)) return false;
  if (table === 'reminders') return typeof row.title === 'string';
  const date = table === 'plans' ? row.from : row.date;
  if (typeof date !== 'string' || !parseDate(date)) return false;
  if (table === 'measurements') {
    return ['weight', 'height', 'head'].every(
      field =>
        row[field] === undefined ||
        (typeof row[field] === 'number' && Number.isFinite(row[field])),
    );
  }
  if (
    typeof row.kind !== 'string' ||
    !Object.prototype.hasOwnProperty.call(kinds, row.kind)
  )
    return false;
  return table === 'plans'
    ? typeof row.minute === 'number' &&
        (row.precision === 'hour' || row.precision === 'minute')
    : (row.source === 'actual' || row.source === 'plan') &&
        (row.precision === 'hour' ||
          row.precision === 'minute' ||
          row.precision === 'day');
}

function validChange(input: unknown): input is FamilyChange {
  if (!input || typeof input !== 'object') return false;
  const change = input as FamilyChange;
  return (
    isTable(change.table) &&
    validId(change.id) &&
    (change.before === undefined || typeof change.before === 'string') &&
    (change.row === undefined ||
      (validRecord(change.table, change.row) && change.row.id === change.id))
  );
}

// These fingerprints are for detecting edits. Device authentication uses TLS and random secrets.
function revision(row: FamilyRecord): string {
  const text = JSON.stringify(row, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return value;
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(field => [field, value[field]]),
    );
  });
  let first = 2166136261;
  let second = 5381;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    first = Math.imul(first ^ char, 16777619);
    second = Math.imul(second, 33) ^ char;
  }
  return `${text.length}.${first >>> 0}.${second >>> 0}`;
}

function tableMap(
  transform: (table: FamilyTable) => FamilyRecord[],
): FamilySnapshot {
  return Object.fromEntries(
    familyTables.map(table => [table, transform(table)]),
  ) as FamilySnapshot;
}

export function familySnapshot(
  data: Data,
  ids: readonly string[],
): FamilySnapshot {
  const allowed = new Set(ids);
  return tableMap(table =>
    data[table].filter(row => allowed.has(owner(table, row))),
  );
}

export function sharedFamilyRecordsChanged(
  before: Data,
  after: Data,
  babyIds: readonly string[],
): boolean {
  const allowed = new Set(babyIds);
  return familyTables.some(table => {
    if (before[table] === after[table]) return false;
    const previous = before[table].filter(row =>
      allowed.has(owner(table, row)),
    );
    const next = after[table].filter(row => allowed.has(owner(table, row)));
    if (previous.length !== next.length) return true;
    const byId = new Map(previous.map(row => [row.id, row]));
    return next.some(row => {
      const old = byId.get(row.id);
      return !old || (old !== row && revision(old) !== revision(row));
    });
  });
}

function snapshotRevisions(snapshot: FamilySnapshot): Record<string, string> {
  return Object.fromEntries(
    familyTables.flatMap(table =>
      snapshot[table].map(row => [key(table, row.id), revision(row)]),
    ),
  );
}

export function familyChanges(data: Data, guest: FamilyGuest): FamilyChange[] {
  const snapshot = familySnapshot(data, guest.babyIds);
  return familyTables.flatMap(table => {
    const current = new Set(snapshot[table].map(row => row.id));
    const changed = snapshot[table].flatMap(row => {
      const before = guest.revisions[key(table, row.id)];
      return revision(row) === before
        ? []
        : [{ table, id: row.id, before, row }];
    });
    const prefix = `${table}:`;
    const removed: FamilyChange[] =
      table === 'babies'
        ? []
        : Object.entries(guest.revisions).flatMap(([entry, before]) => {
            const id = entry.slice(prefix.length);
            return entry.startsWith(prefix) && !current.has(id)
              ? [{ table, id, before }]
              : [];
          });
    return [...changed, ...removed];
  });
}

function similarRecord(
  table: FamilyTable,
  row: FamilyRecord,
  candidates: FamilyRecord[],
) {
  const sameBaby = candidates.filter(
    item => owner(table, item) === owner(table, row),
  );
  if (table === 'events') {
    const event = row as CareEvent;
    if (
      event.minute === undefined ||
      event.source !== 'actual' ||
      event.deleted
    )
      return;
    return (sameBaby as CareEvent[]).find(
      item =>
        item.source === 'actual' &&
        !item.deleted &&
        item.kind === event.kind &&
        item.date === event.date &&
        item.minute === event.minute,
    );
  }
  if (table === 'measurements') {
    return sameBaby.find(
      item => 'date' in row && 'date' in item && item.date === row.date,
    );
  }
}

function upsert<T extends FamilyRecord>(rows: T[], id: string, row?: T): T[] {
  if (!row) return rows.filter(item => item.id !== id);
  return rows.some(item => item.id === id)
    ? rows.map(item => (item.id === id ? row : item))
    : [...rows, row];
}

function applyMemberChanges(
  data: Data,
  group: FamilyGroup,
  host: FamilyHost,
  member: FamilyMember,
  request: Extract<FamilyRequest, { changes: FamilyChange[] }>,
) {
  const changes = request.changes;
  if (changes.length === 0) return { data, host };
  const allowed = new Set(group.babyIds);
  const conflicts = new Map(host.conflicts.map(item => [item.key, item]));
  const resolved = new Set(host.resolved ?? []);
  const byTable = new Map(
    familyTables.map(table => [
      table,
      new Map<string, FamilyRecord>(data[table].map(row => [row.id, row])),
    ]),
  );
  for (const change of changes) {
    const { table, id, row } = change;
    const rows = byTable.get(table)!;
    const existing = rows.get(id);
    if (
      table === 'babies' &&
      (!existing || !row || request.action === 'import')
    )
      continue;
    if (existing && !allowed.has(owner(table, existing))) continue;
    if (
      row &&
      (!allowed.has(owner(table, row)) ||
        (existing && owner(table, existing) !== owner(table, row)))
    )
      continue;
    if (
      (!existing && !row) ||
      (existing && row && revision(existing) === revision(row))
    )
      continue;
    const conflictKey = `${member.id}:${key(table, id)}:${
      row ? revision(row) : 'delete'
    }:${change.before ?? 'new'}`;
    if (resolved.has(conflictKey)) continue;
    const similar =
      !existing && row && request.action === 'import'
        ? similarRecord(table, row, [...rows.values()])
        : undefined;
    if (similar && row && revision({ ...similar, id }) === revision(row))
      continue;
    const blocking = similar ?? existing;
    if (
      similar ||
      (existing
        ? revision(existing) !== change.before
        : change.before !== undefined)
    ) {
      if (!conflicts.has(conflictKey)) {
        conflicts.set(conflictKey, {
          key: conflictKey,
          table,
          existingId: blocking?.id ?? id,
          incomingId: id,
          row,
          member: member.name,
        });
      }
      continue;
    }
    if (row) rows.set(id, row);
    else rows.delete(id);
  }
  return {
    data: { ...data, ...tableMap(table => [...byTable.get(table)!.values()]) },
    host: { ...host, conflicts: [...conflicts.values()] },
  };
}

export function withFamilySettings(
  data: Data,
  patch: Partial<Data['settings'][number]>,
): Data {
  return {
    ...data,
    settings: [{ ...defaultSettings, ...data.settings[0], ...patch }],
  };
}

function sameSecret(first: string, second: string) {
  if (first.length !== second.length) return false;
  let difference = 0;
  for (let i = 0; i < first.length; i++)
    difference |= first.charCodeAt(i) ^ second.charCodeAt(i);
  return difference === 0;
}

export function refreshFromAdministrator(data: Data, raw: unknown): boolean {
  const guest = data.settings[0]?.familyGuest;
  if (!guest || guest.status === 'removed' || !raw || typeof raw !== 'object')
    return false;
  const request = raw as FamilyRequest;
  return (
    request.action === 'refresh' &&
    request.member?.memberId === guest.memberId &&
    validSecret(request.member.secret) &&
    sameSecret(request.member.secret, guest.secret)
  );
}

function memberEndpoint(
  listener: FamilyEndpoint | undefined,
  address: string | undefined,
) {
  // Use the request's actual source address rather than an address claimed by a peer.
  if (
    !address ||
    !listener ||
    !validSecret(listener.pin) ||
    listener.port !== 39742
  )
    return;
  return { address, port: listener.port, pin: listener.pin };
}

export function serveFamily(
  data: Data,
  raw: unknown,
  now: number,
  peerAddress?: string,
): { data: Data; response: FamilyResponse } {
  const prefs = data.settings[0];
  const group = prefs?.familyGroup;
  const host = prefs?.familyHost;
  const invalid: FamilyResponse = { status: 'invalid' };
  if (!group || !host || prefs.familyGuest || !raw || typeof raw !== 'object') {
    return { data, response: invalid };
  }
  const request = raw as FamilyRequest;
  if (request.action === 'join' || request.action === 'preview') {
    const invite = host.invite;
    const validInvite =
      validSecret(request.token) &&
      invite &&
      now < invite.expiry &&
      sameSecret(request.token, invite.token);
    if (request.action === 'preview') {
      if (!validInvite) return { data, response: invalid };
      return {
        data,
        response: {
          status: 'preview',
          name: group.name,
          babies: familySnapshot(data, group.babyIds).babies.map(babyName),
        },
      };
    }
    const applicant = request.member;
    if (
      !applicant ||
      !validSecret(applicant.memberId) ||
      !validSecret(applicant.secret) ||
      typeof applicant.name !== 'string' ||
      !applicant.name.trim() ||
      applicant.name.length > 24
    ) {
      return { data, response: invalid };
    }
    const known = host.members.find(item => item.id === applicant.memberId);
    const joinResponse = (approved: boolean): FamilyResponse =>
      approved && request.includeSnapshot === true
        ? {
            status: 'joined',
            name: group.name,
            data: familySnapshot(data, group.babyIds),
          }
        : { status: 'pending' };
    if (known && sameSecret(known.secret, applicant.secret))
      return { data, response: joinResponse(known.approved) };
    if (!validInvite || known) return { data, response: invalid };
    const approved = invite.approveOnAccept === true;
    return {
      data: withFamilySettings(data, {
        familyHost: {
          ...host,
          invite: undefined,
          members: [
            ...host.members,
            {
              id: applicant.memberId,
              secret: applicant.secret,
              name: applicant.name.trim(),
              approved,
              lastSync:
                approved && request.includeSnapshot === true ? now : undefined,
              endpoint: memberEndpoint(request.listener, peerAddress),
            },
          ],
        },
      }),
      response: joinResponse(approved),
    };
  }
  if (request.action !== 'sync' && request.action !== 'import')
    return { data, response: invalid };
  const access = request.member;
  const member =
    access &&
    validSecret(access.memberId) &&
    validSecret(access.secret) &&
    host.members.find(
      item =>
        item.id === access.memberId && sameSecret(item.secret, access.secret),
    );
  if (!member) return { data, response: { status: 'removed' } };
  const endpoint =
    memberEndpoint(request.listener, peerAddress) ?? member.endpoint;
  if (!member.approved) {
    const next =
      endpoint !== member.endpoint
        ? withFamilySettings(data, {
            familyHost: {
              ...host,
              members: host.members.map(item =>
                item === member ? { ...item, endpoint } : item,
              ),
            },
          })
        : data;
    return { data: next, response: { status: 'pending' } };
  }
  if (!Array.isArray(request.changes) || !request.changes.every(validChange))
    return { data, response: invalid };
  const next = applyMemberChanges(data, group, host, member, request);
  const members = next.host.members.map(item =>
    item.id === member.id ? { ...item, endpoint, lastSync: now } : item,
  );
  return {
    data: withFamilySettings(next.data, {
      familyHost: { ...next.host, members },
    }),
    response: {
      status: 'joined',
      name: group.name,
      data: familySnapshot(next.data, group.babyIds),
    },
  };
}

export function receiveFamily(
  data: Data,
  guest: FamilyGuest,
  response: FamilyResponse,
  now: number,
  sentData = data,
): Data {
  if (response.status === 'removed')
    return withFamilySettings(data, {
      familyGuest: { ...guest, status: 'removed' },
    });
  if (response.status === 'pending')
    return withFamilySettings(data, { familyGuest: guest });
  if (response.status !== 'joined') throw new Error('家庭同步失败，请重新尝试');
  const snapshot = response.data;
  if (
    !snapshot ||
    !familyTables.every(
      table =>
        Array.isArray(snapshot[table]) &&
        snapshot[table].every(row => validRecord(table, row)),
    )
  ) {
    throw new Error('家庭数据无法读取');
  }
  const babyIds = snapshot.babies.map(baby => baby.id);
  const revisions = snapshotRevisions(snapshot);
  const lateChanges =
    guest.status === 'joined' && sentData !== data
      ? familyChanges(data, {
          ...guest,
          revisions: snapshotRevisions(familySnapshot(sentData, guest.babyIds)),
        })
      : [];
  // A backup restored on a second phone can contain the same IDs. Preserve it as local history.
  const privateIds = new Map(
    guest.status === 'pending'
      ? data.babies
          .filter(baby => babyIds.includes(baby.id))
          .map(baby => [baby.id, newId()])
      : [],
  );
  const active = data.settings[0]?.active;
  const synced = tableMap(table => {
    const byId = new Map(data[table].map(row => [row.id, row]));
    const incoming = snapshot[table].map(row => {
      const local = byId.get(row.id);
      return local && revision(local) === revision(row) ? local : row;
    });
    const incomingIds = new Set(incoming.map(row => row.id));
    const retained = data[table].flatMap(row => {
      const originalOwner = owner(table, row);
      const privateId = privateIds.get(originalOwner);
      if (privateId)
        return [
          table === 'babies'
            ? { ...row, id: privateId }
            : { ...row, id: newId(), babyId: privateId },
        ];
      if (incomingIds.has(row.id)) {
        if (table !== 'babies' && !babyIds.includes(originalOwner))
          return [{ ...row, id: newId() }];
        return [];
      }
      if (
        guest.revisions[key(table, row.id)] &&
        babyIds.includes(originalOwner)
      )
        return [];
      return [row];
    });
    let rows = [...retained, ...incoming];
    for (const change of lateChanges) {
      if (change.table !== table) continue;
      const remote = incoming.find(row => row.id === change.id);
      const row = change.row ?? remote;
      if (!row || !babyIds.includes(owner(table, row))) continue;
      if (change.row && remote && revision(change.row) === revision(remote))
        continue;
      rows = upsert(rows, change.id, change.row);
      // Keep the base revision of a local edit so it can still conflict with a remote edit.
      const entry = key(table, change.id);
      if (change.before === undefined) delete revisions[entry];
      else revisions[entry] = change.before;
    }
    return rows;
  });
  return withFamilySettings(
    { ...data, ...synced },
    {
      active: guest.status === 'pending' ? babyIds[0] ?? active : active,
      activeGroup:
        guest.status === 'pending' ? undefined : data.settings[0]?.activeGroup,
      familyGuest: {
        ...guest,
        name: response.name,
        status: 'joined',
        babyIds,
        revisions,
        lastSync: now,
        localBabyIds: guest.localBabyIds.map(id => privateIds.get(id) ?? id),
      },
    },
  );
}

export function matchFamilyBabies(
  local: Baby[],
  shared: Baby[],
): Record<string, string> {
  const names = (baby: Baby) =>
    [baby.name, baby.nickname]
      .map(name => name?.normalize('NFKC').trim().toLocaleLowerCase())
      .filter(Boolean);
  const pairs = local.flatMap(baby => {
    const aliases = names(baby);
    const matches = shared.filter(profile =>
      names(profile).some(name => aliases.includes(name)),
    );
    return matches.length === 1 ? [[baby.id, matches[0].id] as const] : [];
  });
  return Object.fromEntries(
    pairs.filter(
      ([, to]) => pairs.filter(([, target]) => target === to).length === 1,
    ),
  );
}

export function legacyFamilyChanges(
  data: Data,
  guest: FamilyGuest,
  mapping: Record<string, string>,
): FamilyChange[] {
  const allowed = new Set(guest.babyIds);
  const source = new Set(guest.localBabyIds.filter(id => !allowed.has(id)));
  return familyTables
    .filter(table => table !== 'babies')
    .flatMap(table =>
      data[table].flatMap(row => {
        const from = owner(table, row);
        const to = mapping[from];
        return source.has(from) && allowed.has(to)
          ? [
              {
                table,
                id: row.id,
                row: { ...row, babyId: to },
              },
            ]
          : [];
      }),
    );
}

export function resolveFamilyConflict(
  data: Data,
  conflictKey: string,
  choice: 'family' | 'member' | 'both',
): Data {
  const host = data.settings[0]?.familyHost;
  const conflict = host?.conflicts.find(item => item.key === conflictKey);
  if (!host || !conflict) return data;
  const { table, existingId, row } = conflict;
  if (
    choice !== 'family' &&
    row &&
    !data.settings[0]?.familyGroup?.babyIds.includes(owner(table, row))
  )
    return data;
  const next = tableMap(current => {
    const rows = data[current];
    if (current !== table || choice === 'family') return rows;
    if (choice === 'both') {
      if (!row || table === 'babies') return rows;
      const id = rows.some(item => item.id === row.id) ? newId() : row.id;
      return upsert<FamilyRecord>(rows, id, { ...row, id });
    }
    const id = row?.id ?? existingId;
    return upsert<FamilyRecord>(
      rows.filter(item => item.id !== existingId || existingId === id),
      id,
      row,
    );
  });
  return withFamilySettings(
    { ...data, ...next },
    {
      familyHost: {
        ...host,
        conflicts: host.conflicts.filter(item => item.key !== conflictKey),
        resolved: [...(host.resolved ?? []), conflictKey],
      },
    },
  );
}

export function familyRecordDescription(row?: FamilyRecord): string {
  if (!row) return '删除这条资料';
  if ('source' in row)
    return [
      row.date,
      eventTitle(row),
      row.amount === undefined
        ? undefined
        : `${row.amount} ${
            row.unit ??
            (row.kind === 'formula' || row.kind === 'bottle' ? 'mL' : '')
          }`.trim(),
      row.note,
    ]
      .filter(Boolean)
      .join(' · ');
  if ('birth' in row) return `${babyName(row)} · ${row.birth}`;
  if ('title' in row)
    return [row.title, 'date' in row && row.date].filter(Boolean).join(' · ');
  if ('from' in row) return `${kinds[row.kind].label} · ${row.from}`;
  return [
    row.date,
    row.weight !== undefined && `${row.weight} kg`,
    row.height !== undefined && `${row.height} cm`,
    row.head !== undefined && `头围 ${row.head} cm`,
  ]
    .filter(Boolean)
    .join(' · ');
}
