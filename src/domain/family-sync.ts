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
  joinedAt?: number;
  lastSync?: number;
  endpoint?: FamilyEndpoint;
};
export type FamilyAccess = { memberId: string; secret: string };
export type FamilyRevocation = 'memberRemoved' | 'familyDeleted';
export type FamilyDeparture = {
  action: 'leave' | 'revoke';
  member: FamilyAccess;
  endpoint?: FamilyEndpoint;
  reason?: FamilyRevocation;
  noticeDismissed?: boolean;
};
export type FamilyPerson = {
  name: string;
  role: 'administrator' | 'member';
  self?: boolean;
};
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
export type ImportRow = { table: FamilyTable; row: FamilyRecord };
export type DayImportChoice = 'family' | 'member';
export type FamilyDaySelections = Record<string, { choice: DayImportChoice; version: string }>;
export type FamilyImportDay = {
  key: string;
  babyId: string;
  date: string;
  rows: ImportRow[];
  decision?: {
    choice: DayImportChoice;
    original: ImportRow[];
    applied: string;
  };
};
export type FamilyDayImport = {
  id: string;
  member: string;
  mergedDays: number;
  days: FamilyImportDay[];
};
type FamilyHostInvite = {
  token: string;
  expiry: number;
  approveOnAccept?: boolean;
  acceptedCount?: number;
};
export type FamilyHost = {
  invite?: FamilyHostInvite;
  members: FamilyMember[];
  conflicts: FamilyConflict[];
  resolved?: string[];
  dayImports?: FamilyDayImport[];
  lastDeparture?: { name: string; at: number; kind: 'left' | 'removed' };
};
export type FamilyGuest = FamilyAccess & {
  endpoint: FamilyEndpoint;
  status: 'pending' | 'joined' | 'removed';
  removalReason?: FamilyRevocation | 'invitationUnavailable';
  joinToken?: string;
  awaitingInitialSync?: true;
  name: string;
  caregiverName: string;
  caregiverNamePending?: boolean;
  people?: FamilyPerson[];
  lastSync?: number;
  babyIds: string[];
  pendingBabyIds?: string[];
  supportsSharedBabyCreation?: boolean;
  revisions: Record<string, string>;
  localBabyIds: string[];
};
export type FamilyRequest =
  | { action: 'preview'; token: string }
  | { action: 'refresh'; member: FamilyAccess }
  | { action: 'leave'; member: FamilyAccess }
  | { action: 'revoke'; member: FamilyAccess; reason?: FamilyRevocation }
  | {
      action: 'join';
      token: string;
      member: FamilyAccess & { name: string };
      listener?: FamilyEndpoint;
      includeSnapshot?: boolean;
      deferSnapshot?: true;
    }
  | {
      action: 'sync' | 'import';
      member: FamilyAccess;
      changes: FamilyChange[];
      listener?: FamilyEndpoint;
      caregiverName?: string;
      dayImportId?: string;
      newBabyIds?: string[];
    };
export type FamilyResponse =
  | { status: 'invalid' | 'pending' | 'ready' | 'accepted' }
  | { status: 'removed'; confirmDeparture?: true; reason?: FamilyRevocation }
  | {
      status: 'preview';
      name: string;
      babies: string[];
      inviter?: string;
      expiresAt?: number;
    }
  | {
      status: 'joined';
      name: string;
      data: FamilySnapshot;
      people?: FamilyPerson[];
      supportsDayImport?: true;
      supportsSharedBabyCreation?: true;
      dayImport?: { mergedDays: number; reviewDays: number };
    };

export const emptyFamilyHost: FamilyHost = { members: [], conflicts: [] };
const familyInviteLimit = 10;

export function familyInviteAvailable(
  invite: FamilyHostInvite | undefined,
  now: number,
): invite is FamilyHostInvite {
  return (
    !!invite &&
    now < invite.expiry &&
    (invite.acceptedCount ?? 0) < familyInviteLimit
  );
}

export function readCaregiverName(input: unknown): string | undefined {
  if (typeof input !== 'string') return;
  const name = input.trim();
  if (name && name.length <= 24) return name;
}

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
  if (table === 'reminders') {
    if (typeof row.title !== 'string') return false;
    if (row.supplement === undefined) return true;
    if (!row.supplement || typeof row.supplement !== 'object') return false;
    const config = row.supplement as Record<string, unknown>;
    return typeof row.id === 'string' && row.id.startsWith('supplement-') &&
      validId(config.deviceId) && typeof config.token === 'string' &&
      /^[A-Za-z0-9_-]{1,160}$/.test(config.token) &&
      typeof config.at === 'number' && Number.isSafeInteger(config.at) && config.at > 0 &&
      (config.mode === 'alarm' || config.mode === 'notification') &&
      (config.feedId === undefined || validId(config.feedId)) &&
      (config.expectedAmount === undefined || (typeof config.expectedAmount === 'number' &&
        Number.isFinite(config.expectedAmount) && config.expectedAmount > 0));
  }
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

function canonicalJson(row: object): string {
  return JSON.stringify(row, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return value;
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map(field => [field, value[field]]),
    );
  });
}

// These fingerprints are for detecting edits. Device authentication uses TLS and random secrets.
function revision(row: object): string {
  const text = canonicalJson(row);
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
  const snapshot = familySnapshot(data, [...guest.babyIds, ...(guest.pendingBabyIds ?? [])]);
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

function validAccess(access: FamilyAccess | undefined): access is FamilyAccess {
  return !!access && validSecret(access.memberId) && validSecret(access.secret);
}

function sameAccess(access: FamilyAccess, member: FamilyAccess) {
  return (
    access.memberId === member.memberId &&
    sameSecret(access.secret, member.secret)
  );
}

export function withFamilyDepartures(
  data: Data,
  patch: Partial<Data['settings'][number]>,
  departures: FamilyDeparture[],
) {
  const pending = [...(data.settings[0]?.familyDepartures ?? [])];
  for (const departure of departures) {
    if (
      !pending.some(
        item =>
          item.action === departure.action &&
          sameAccess(item.member, departure.member),
      )
    )
      pending.push(departure);
  }
  return withFamilySettings(data, {
    ...patch,
    familyDepartures: pending.length ? pending : undefined,
  });
}

export function revokeFamilyMember(
  member: FamilyMember,
  reason?: FamilyRevocation,
): FamilyDeparture {
  return {
    action: 'revoke',
    member: { memberId: member.id, secret: member.secret },
    endpoint: member.endpoint,
    reason,
  };
}

function readRevocation(reason: unknown): FamilyRevocation | undefined {
  return reason === 'memberRemoved' || reason === 'familyDeleted'
    ? reason
    : undefined;
}

export function leaveFamily(guest: FamilyGuest): FamilyDeparture {
  return {
    action: 'leave',
    member: { memberId: guest.memberId, secret: guest.secret },
    endpoint: guest.endpoint,
  };
}

export function acknowledgeFamilyDepartures(
  data: Data,
  acknowledged: FamilyDeparture[],
) {
  const pending = data.settings[0]?.familyDepartures ?? [];
  const remaining = pending.filter(
    item =>
      !acknowledged.some(
        done =>
          done.action === item.action && sameAccess(done.member, item.member),
      ),
  );
  return remaining.length === pending.length
    ? data
    : withFamilySettings(data, {
        familyDepartures: remaining.length ? remaining : undefined,
      });
}

export function hasPendingFamilyLeave(data: Data, member: FamilyAccess) {
  return (
    validAccess(member) &&
    data.settings[0]?.familyDepartures?.some(
      item => item.action === 'leave' && sameAccess(item.member, member),
    ) === true
  );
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

function joinedFamilyResponse(
  data: Data,
  group: FamilyGroup,
  members: FamilyMember[],
  self: string,
): FamilyResponse {
  return {
    status: 'joined',
    name: group.name,
    data: familySnapshot(data, group.babyIds),
    supportsDayImport: true,
    supportsSharedBabyCreation: true,
    people: [
      {
        name: readCaregiverName(group.caregiverName) ?? '管理员',
        role: 'administrator',
      },
      ...members
        .filter(member => member.approved)
        .map(member => ({
          name: member.name,
          role: 'member' as const,
          self: member.id === self,
        })),
    ],
  };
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
  if (!raw || typeof raw !== 'object') {
    return { data, response: invalid };
  }
  const request = raw as FamilyRequest;
  if (request.action === 'revoke') {
    const guest = prefs?.familyGuest;
    if (
      !guest ||
      !validAccess(request.member) ||
      !sameAccess(request.member, guest)
    )
      return { data, response: invalid };
    return {
      data:
        guest.status === 'removed'
          ? data
          : withFamilySettings(data, {
              familyGuest: {
                ...guest,
                status: 'removed',
                removalReason: readRevocation(request.reason),
                joinToken: undefined,
              },
            }),
      response: { status: 'removed' },
    };
  }
  const membershipAction =
    request.action === 'leave' ||
    request.action === 'sync' ||
    request.action === 'import';
  const revoked =
    membershipAction && validAccess(request.member)
      ? prefs?.familyDepartures?.find(
          item =>
            item.action === 'revoke' && sameAccess(request.member, item.member),
        )
      : undefined;
  if (revoked) {
    if (request.action === 'leave')
      return {
        data: acknowledgeFamilyDepartures(data, [revoked]),
        response: { status: 'removed' },
      };
    return {
      data,
      response: {
        status: 'removed',
        confirmDeparture: true,
        ...(revoked.reason ? { reason: revoked.reason } : {}),
      },
    };
  }
  if (!group || !host || prefs.familyGuest) return { data, response: invalid };
  if (request.action === 'leave') {
    if (!validAccess(request.member)) return { data, response: invalid };
    const member = host.members.find(
      item => item.id === request.member.memberId,
    );
    if (member && !sameSecret(member.secret, request.member.secret))
      return { data, response: invalid };
    return {
      data: member
        ? withFamilySettings(data, {
            familyHost: {
              ...host,
              members: host.members.filter(item => item !== member),
              lastDeparture: member.approved
                ? { name: member.name, at: now, kind: 'left' }
                : host.lastDeparture,
            },
          })
        : data,
      response: { status: 'removed' },
    };
  }
  if (request.action === 'join' || request.action === 'preview') {
    const invite = host.invite;
    const validInvite =
      validSecret(request.token) &&
      familyInviteAvailable(invite, now) &&
      sameSecret(request.token, invite.token);
    if (request.action === 'preview') {
      if (!validInvite) return { data, response: invalid };
      return {
        data,
        response: {
          status: 'preview',
          name: group.name,
          babies: data.babies
            .filter(baby => group.babyIds.includes(baby.id))
            .map(babyName),
          inviter: readCaregiverName(group.caregiverName),
          expiresAt: invite.expiry,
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
    const joinResponse = (
      approved: boolean,
      members: FamilyMember[],
    ): FamilyResponse => {
      if (!approved) return { status: 'pending' };
      if (request.deferSnapshot === true) return { status: 'accepted' };
      return request.includeSnapshot === true
        ? joinedFamilyResponse(data, group, members, applicant.memberId)
        : { status: 'pending' };
    };
    if (known && sameSecret(known.secret, applicant.secret))
      return { data, response: joinResponse(known.approved, host.members) };
    if (!validInvite || known) return { data, response: invalid };
    const approved = invite.approveOnAccept === true;
    const members = [
      ...host.members,
      {
        id: applicant.memberId,
        secret: applicant.secret,
        name: applicant.name.trim(),
        approved,
        joinedAt: approved ? now : undefined,
        lastSync:
          approved && request.includeSnapshot === true && request.deferSnapshot !== true
            ? now
            : undefined,
        endpoint: memberEndpoint(request.listener, peerAddress),
      },
    ];
    return {
      data: withFamilySettings(data, {
        familyHost: {
          ...host,
          invite: { ...invite, acceptedCount: (invite.acceptedCount ?? 0) + 1 },
          members,
        },
      }),
      response: joinResponse(approved, members),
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
  const name = readCaregiverName(request.caregiverName) ?? member.name;
  if (!member.approved) {
    const next =
      endpoint !== member.endpoint || name !== member.name
        ? withFamilySettings(data, {
            familyHost: {
              ...host,
              members: host.members.map(item =>
                item === member ? { ...item, endpoint, name } : item,
              ),
            },
          })
        : data;
    return { data: next, response: { status: 'pending' } };
  }
  if (!Array.isArray(request.changes) || !request.changes.every(validChange))
    return { data, response: invalid };
  if (
    request.dayImportId !== undefined &&
    (request.action !== 'import' || !validId(request.dayImportId))
  )
    return { data, response: invalid };
  const requestedBabies = new Set(
    request.action === 'sync' && Array.isArray(request.newBabyIds)
      ? request.newBabyIds.filter(validId)
      : [],
  );
  const newBabies = new Map<string, Baby>();
  if (requestedBabies.size) {
    const existingIds = new Set(data.babies.map(baby => baby.id));
    for (const change of request.changes) {
      if (
        change.table === 'babies' &&
        change.row &&
        change.before === undefined &&
        requestedBabies.has(change.id) &&
        !existingIds.has(change.id)
      ) {
        newBabies.set(change.id, change.row as Baby);
      }
    }
  }
  const sharedGroup = newBabies.size
    ? { ...group, babyIds: [...group.babyIds, ...newBabies.keys()] }
    : group;
  const next =
    request.action === 'import' && request.dayImportId
      ? applyDayImport(
          data,
          group,
          host,
          { ...member, name },
          request.dayImportId,
          request.changes,
        )
      : applyMemberChanges(
          newBabies.size ? { ...data, babies: [...data.babies, ...newBabies.values()] } : data,
          sharedGroup,
          host,
          { ...member, name },
          request,
        );
  const members = next.host.members.map(item =>
    item.id === member.id ? { ...item, endpoint, name, lastSync: now } : item,
  );
  const response = joinedFamilyResponse(next.data, sharedGroup, members, member.id);
  const submitted =
    request.dayImportId &&
    next.host.dayImports?.find(
      batch => batch.id === `${member.id}:${request.dayImportId}`,
    );
  if (submitted && response.status === 'joined')
    response.dayImport = {
      mergedDays: submitted.mergedDays,
      reviewDays: submitted.days.filter(day => !day.decision).length,
    };
  return {
    data: withFamilySettings(next.data, {
      ...(newBabies.size ? { familyGroup: sharedGroup } : {}),
      familyHost: { ...next.host, members },
    }),
    response,
  };
}

export function receiveFamily(
  data: Data,
  guest: FamilyGuest,
  response: FamilyResponse,
  now: number,
  sentData = data,
  mergedBabies?: Record<string, string>,
): Data {
  const currentGuest = data.settings[0]?.familyGuest;
  const pendingBabyIds = currentGuest?.memberId === guest.memberId
    ? currentGuest.pendingBabyIds
    : guest.pendingBabyIds;
  const localName =
    currentGuest?.memberId === guest.memberId
      ? {
          caregiverName: currentGuest.caregiverName,
          caregiverNamePending: currentGuest.caregiverNamePending,
        }
      : {
          caregiverName: guest.caregiverName,
          caregiverNamePending: guest.caregiverNamePending,
        };
  const unavailableInvitation =
    response.status === 'invalid' &&
    guest.status === 'pending' &&
    !!guest.joinToken;
  if (response.status === 'removed' || unavailableInvitation)
    return withFamilyDepartures(
      data,
      {
        familyGuest: {
          ...guest,
          ...localName,
          status: 'removed',
          pendingBabyIds: undefined,
          awaitingInitialSync: undefined,
          removalReason:
            response.status === 'removed'
              ? readRevocation(response.reason)
              : 'invitationUnavailable',
          joinToken: undefined,
        },
      },
      response.status === 'removed' && response.confirmDeparture
        ? [leaveFamily(guest)]
        : [],
    );
  if (response.status === 'pending' || response.status === 'accepted')
    return withFamilySettings(data, {
      familyGuest: response.status === 'accepted'
        ? { ...guest, ...localName, awaitingInitialSync: true }
        : { ...guest, ...localName },
    });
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
  const receivedPeople = Array.isArray(response.people)
    ? response.people.filter(
        person =>
          person &&
          !!readCaregiverName(person.name) &&
          (person.role === 'administrator' || person.role === 'member'),
      )
    : undefined;
  const revisions = snapshotRevisions(snapshot);
  const lateChanges =
    guest.status === 'joined' && sentData !== data
      ? familyChanges(data, {
          ...guest,
          pendingBabyIds,
          revisions: snapshotRevisions(familySnapshot(
            sentData,
            [...guest.babyIds, ...(guest.pendingBabyIds ?? [])],
          )),
        })
      : [];
  const awaitingShare = pendingBabyIds?.filter(id => !babyIds.includes(id));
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
  const received = withFamilySettings(
    { ...data, ...synced },
    {
      active: guest.status === 'pending' ? babyIds[0] ?? active : active,
      activeGroup:
        guest.status === 'pending' ? undefined : data.settings[0]?.activeGroup,
      familyGuest: {
        ...guest,
        ...localName,
        people: receivedPeople ?? guest.people,
        caregiverNamePending:
          localName.caregiverNamePending &&
          receivedPeople?.find(
            person => person.role === 'member' && person.self === true,
          )?.name !== localName.caregiverName,
        name: response.name,
        status: 'joined',
        awaitingInitialSync: undefined,
        babyIds,
        pendingBabyIds: awaitingShare?.length ? awaitingShare : undefined,
        supportsSharedBabyCreation: response.supportsSharedBabyCreation === true,
        revisions,
        lastSync: now,
        localBabyIds: guest.localBabyIds.map(id => privateIds.get(id) ?? id),
      },
    },
  );
  return response.dayImport && mergedBabies
    ? finishFamilyBabyMerge(data, sentData, received, mergedBabies)
    : received;
}

export function localFamilyBabies(data: Data, guest: FamilyGuest): Baby[] {
  const shared = new Set([...guest.babyIds, ...(guest.pendingBabyIds ?? [])]);
  return data.babies.filter(baby => !shared.has(baby.id));
}

export function matchFamilyBabies(
  local: Baby[],
  shared: Baby[],
): Record<string, string> {
  const name = (baby: Baby) => baby.name?.normalize('NFKC').trim().toLowerCase();
  const unique = (nameToFind: string, profiles: Baby[]) =>
    profiles.filter(baby => name(baby) === nameToFind);
  return Object.fromEntries(
    local.flatMap(baby => {
      const identity = name(baby);
      if (!identity || unique(identity, local).length !== 1) return [];
      const matches = unique(identity, shared);
      return matches.length === 1 ? [[baby.id, matches[0].id]] : [];
    }),
  );
}

export function legacyFamilyChanges(
  data: Data,
  guest: FamilyGuest,
  mapping: Record<string, string>,
): FamilyChange[] {
  const allowed = new Set(guest.babyIds);
  const source = new Set(localFamilyBabies(data, guest).map(baby => baby.id));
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

function finishFamilyBabyMerge(
  current: Data,
  sent: Data,
  received: Data,
  mapping: Record<string, string>,
): Data {
  const settings = received.settings[0];
  const guest = settings.familyGuest!;
  const shared = new Set(guest.babyIds);
  const merged = new Map(localFamilyBabies(received, guest).flatMap(baby => {
    const target = mapping[baby.id];
    // Edits made during the upload still belong to the original local profile.
    return shared.has(target) && !sharedFamilyRecordsChanged(sent, current, [baby.id])
      ? [[baby.id, target] as const]
      : [];
  }));
  if (!merged.size) return received;

  const profiles = new Map(received.babies.map(baby => [baby.id, baby]));
  for (const [local, target] of merged) {
    const family = profiles.get(target)!;
    const baby = profiles.get(local)!;
    const keepFamilyAvatar = family.avatar || family.avatarPhoto;
    profiles.set(target, {
      ...family,
      name: family.name?.trim() ? family.name : baby.name,
      nickname: family.nickname?.trim() ? family.nickname : baby.nickname,
      sex: family.sex === 'unknown' ? baby.sex : family.sex,
      avatar: keepFamilyAvatar ? family.avatar : baby.avatar,
      avatarPhoto: keepFamilyAvatar ? family.avatarPhoto : baby.avatarPhoto,
      checklistAdded: family.checklistAdded || baby.checklistAdded,
    });
    profiles.delete(local);
  }

  const existingEvents = new Set(received.events
    .filter(event => !merged.has(event.babyId))
    .map(event => event.id));
  const events = received.events.flatMap(event => {
    const target = merged.get(event.babyId);
    if (!target) return [event];
    // Day import handles actual records. Keep local estimates and deletion markers too.
    if (event.source === 'actual' && !event.deleted) return [];
    if (existingEvents.has(event.id)) return [];
    return [{ ...event, babyId: target }];
  });
  const babyGroups = settings.babyGroups?.flatMap(group => {
    const babyIds = [...new Set(group.babyIds.map(id => merged.get(id) ?? id))];
    return babyIds.length >= 2 ? [{ ...group, babyIds }] : [];
  });
  return withFamilySettings({
    ...received,
    babies: [...profiles.values()],
    events,
    measurements: received.measurements.filter(row => !merged.has(row.babyId)),
    plans: received.plans.filter(row => !merged.has(row.babyId)),
    reminders: received.reminders.filter(row => !merged.has(row.babyId)),
  }, {
    active: settings.active ? merged.get(settings.active) ?? settings.active : undefined,
    babyGroups,
    activeGroup: babyGroups?.some(group => group.id === settings.activeGroup)
      ? settings.activeGroup
      : undefined,
    familyGuest: {
      ...guest,
      localBabyIds: guest.localBabyIds.filter(id => !merged.has(id)),
    },
  });
}

export function dayImportId(changes: FamilyChange[]) {
  return revision(
    [...changes].sort((a, b) =>
      key(a.table, a.id).localeCompare(key(b.table, b.id)),
    ),
  );
}

function recordDay({ table, row }: ImportRow) {
  if (
    table === 'events' &&
    ((row as CareEvent).source !== 'actual' || (row as CareEvent).deleted)
  )
    return;
  if (table === 'babies' || table === 'plans' || !('date' in row)) return;
  return typeof row.date === 'string' && parseDate(row.date)
    ? row.date
    : undefined;
}

function recordsByDay(rows: ImportRow[]) {
  const days = new Map<string, ImportRow[]>();
  for (const entry of rows) {
    const date = recordDay(entry);
    if (!date) continue;
    const day = JSON.stringify([owner(entry.table, entry.row), date]);
    const entries = days.get(day);
    if (entries) entries.push(entry);
    else days.set(day, [entry]);
  }
  return days;
}

export function familyDayRows(
  data: Data,
  babyId: string,
  date: string,
): ImportRow[] {
  return familyTables.flatMap(table =>
    data[table].flatMap(row =>
      owner(table, row) === babyId && recordDay({ table, row }) === date
        ? [{ table, row }]
        : [],
    ),
  );
}

export const familyDayVersion = (rows: ImportRow[]) =>
  revision(
    [...rows].sort((a, b) =>
      key(a.table, a.row.id).localeCompare(key(b.table, b.row.id)),
    ),
  );

function familyDayRecordContent({ table, row }: ImportRow) {
  return canonicalJson([table, { ...row, id: undefined, batchId: undefined }]);
}

// Match each record at most once so separately recorded repetitions keep their count.
export function matchingFamilyDayRows(original: ImportRow[], incoming: ImportRow[]) {
  const originals = new Map<string, ImportRow[]>();
  for (const entry of [...original].reverse()) {
    const content = familyDayRecordContent(entry);
    const matches = originals.get(content);
    if (matches) matches.push(entry);
    else originals.set(content, [entry]);
  }
  const matched = new Map<ImportRow, ImportRow>();
  for (const entry of incoming) {
    const match = originals.get(familyDayRecordContent(entry))?.pop();
    if (match) matched.set(entry, match);
  }
  return matched;
}

function sameFamilyDay(original: ImportRow[], incoming: ImportRow[]) {
  return original.length === incoming.length &&
    matchingFamilyDayRows(original, incoming).size === incoming.length;
}

export function mergeMatchingFamilyDays(data: Data): Data {
  const settings = data.settings[0];
  const host = settings?.familyHost;
  const group = settings?.familyGroup;
  if (!group || !host?.dayImports || settings.familyGuest) return data;
  const allowed = new Set(group.babyIds);
  const pending = new Set(host.dayImports.flatMap(batch => batch.days
    .filter(day => !day.decision && allowed.has(day.babyId))
    .map(day => day.key)));
  if (!pending.size) return data;
  const current = recordsByDay(familyTables.flatMap(table => data[table].flatMap(row => {
    const entry = { table, row };
    const date = recordDay(entry);
    return date && pending.has(JSON.stringify([owner(table, row), date])) ? [entry] : [];
  })));
  let changed = false;
  const dayImports = host.dayImports.map(batch => {
    const days = batch.days.filter(day => {
      if (day.decision || !allowed.has(day.babyId)) return true;
      const original = current.get(day.key);
      return !original || !sameFamilyDay(original, day.rows);
    });
    const merged = batch.days.length - days.length;
    if (!merged) return batch;
    changed = true;
    return { ...batch, mergedDays: batch.mergedDays + merged, days };
  });
  return changed ? withFamilySettings(data, { familyHost: { ...host, dayImports } }) : data;
}

function writeImportRows(
  data: Data,
  removed: ImportRow[],
  added: ImportRow[],
): Data {
  if (!removed.length && !added.length) return data;
  return {
    ...data,
    ...tableMap(table => {
      const removedIds = new Set(
        removed
          .filter(entry => entry.table === table)
          .map(entry => entry.row.id),
      );
      return [
        ...data[table].filter(row => !removedIds.has(row.id)),
        ...added.filter(entry => entry.table === table).map(entry => entry.row),
      ];
    }),
  };
}

function applyDayImport(
  data: Data,
  group: FamilyGroup,
  host: FamilyHost,
  member: FamilyMember,
  importId: string,
  changes: FamilyChange[],
) {
  const id = `${member.id}:${importId}`;
  if (host.dayImports?.some(batch => batch.id === id)) return { data, host };
  const occupied = new Map(
    familyTables.flatMap(table => data[table].map(row =>
      [key(table, row.id), owner(table, row)] as const,
    )),
  );
  const existing = recordsByDay(
    familyTables.flatMap(table =>
      data[table]
        .filter(row => group.babyIds.includes(owner(table, row)))
        .map(row => ({ table, row })),
    ),
  );
  const ordinary: FamilyChange[] = [];
  const dated: ImportRow[] = [];
  const ids = new Set<string>();
  for (const change of changes) {
    const { table, row } = change;
    const rowKey = key(table, change.id);
    if (
      !row ||
      table === 'babies' ||
      ids.has(rowKey) ||
      !group.babyIds.includes(owner(table, row))
    )
      continue;
    ids.add(rowKey);
    if (
      table === 'events' &&
      ((row as CareEvent).source !== 'actual' || (row as CareEvent).deleted)
    )
      continue;
    const entry = { table, row };
    if (!recordDay(entry)) {
      const existingOwner = occupied.get(rowKey);
      if (existingOwner && existingOwner !== owner(table, row)) {
        const newRowId = newId();
        ordinary.push({ ...change, id: newRowId, row: { ...row, id: newRowId } });
      } else {
        ordinary.push(change);
      }
      continue;
    }
    const incoming = occupied.has(rowKey) ? { ...row, id: newId() } : row;
    occupied.set(key(table, incoming.id), owner(table, incoming));
    dated.push({ table, row: incoming });
  }
  const auto: ImportRow[] = [];
  const days: FamilyImportDay[] = [];
  let mergedDays = 0;
  for (const [dayKey, rows] of recordsByDay(dated)) {
    const original = existing.get(dayKey);
    if (!original) {
      auto.push(...rows);
      mergedDays++;
    } else if (sameFamilyDay(original, rows)) {
      mergedDays++;
    } else {
      const [babyId, date] = JSON.parse(dayKey) as [string, string];
      days.push({ key: dayKey, babyId, date, rows });
    }
  }
  const next = applyMemberChanges(
    writeImportRows(data, [], auto),
    group,
    host,
    member,
    {
      action: 'import',
      member: { memberId: member.id, secret: member.secret },
      changes: ordinary,
    },
  );
  return {
    data: next.data,
    host: {
      ...next.host,
      dayImports: [
        ...(host.dayImports ?? []),
        { id, member: member.name, mergedDays, days },
      ],
    },
  };
}

export function resolveFamilyDays(
  data: Data,
  batchId: string,
  selections: FamilyDaySelections,
): Data {
  const host = data.settings[0]?.familyHost;
  const group = data.settings[0]?.familyGroup;
  const batch = host?.dayImports?.find(item => item.id === batchId);
  if (!group || !host || !batch) return data;
  const selected = batch.days.filter(day =>
    Object.prototype.hasOwnProperty.call(selections, day.key),
  );
  for (const day of selected) {
    if (!group.babyIds.includes(day.babyId))
      throw new Error('这个宝宝已不在共享范围内');
    const version = familyDayVersion(familyDayRows(data, day.babyId, day.date));
    if (
      version !== selections[day.key].version ||
      (day.decision && version !== day.decision.applied)
    )
      throw new Error('当天的家庭记录有新变动，请重新打开核对页查看');
  }
  if (!selected.length) return data;
  let result = data;
  const days = batch.days.map(day => {
    const selection = selections[day.key];
    if (!selection || day.decision?.choice === selection.choice) return day;
    const current = familyDayRows(result, day.babyId, day.date);
    const original = day.decision?.original ?? current;
    const matches = selection.choice === 'member' ? matchingFamilyDayRows(original, day.rows) : undefined;
    const chosen = matches ? day.rows.map(entry => matches.get(entry) ?? entry) : original;
    if (day.decision || selection.choice === 'member') {
      const currentKeys = new Set(
        current.map(entry => key(entry.table, entry.row.id)),
      );
      if (
        chosen.some(
          ({ table, row }) =>
            !currentKeys.has(key(table, row.id)) &&
            result[table].some(item => item.id === row.id),
        )
      )
        throw new Error('当天的记录编号已发生变动，请重新打开核对页查看');
      result = writeImportRows(result, current, chosen);
    }
    return {
      ...day,
      decision: {
        choice: selection.choice,
        original,
        applied: familyDayVersion(chosen),
      },
    };
  });
  return withFamilySettings(result, {
    familyHost: {
      ...host,
      dayImports: host.dayImports?.map(item =>
        item === batch ? { ...item, days } : item,
      ),
    },
  });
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
