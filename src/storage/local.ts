import { NativeModules } from 'react-native';
import type { Data } from '../domain/records';
import type { SupplementDevice } from '../domain/supplement';

const tables = [
  'babies',
  'events',
  'measurements',
  'plans',
  'reminders',
  'settings',
] as const;
type Table = (typeof tables)[number];

type Change = { table: Table; id: string; value?: { id: string } };
interface NativeData {
  appVersion?: string;
  appBuild?: number;
  copyAppVersion(): Promise<void>;
  read(): Promise<string>;
  applyChanges(changes: string): Promise<void>;
  clear(): Promise<void>;
  selectAvatarPhoto(): Promise<string | null>;
  addReminderToCalendar(
    title: string,
    date: string,
    minute: number,
  ): Promise<boolean>;
  readLicenses(): Promise<string>;
  getSupplementDevice?(): Promise<SupplementDevice>;
  setSupplementEnabled?(enabled: boolean): Promise<SupplementDevice>;
  openSupplementAlarmSettings?(): Promise<void>;
  openSupplementFullScreenSettings?(): Promise<void>;
  stopSupplementAlarm?(id: string, token: string): Promise<void>;
  replace(data: string): Promise<void>;
  exportBackup(password: string): Promise<boolean | null>;
  previewBackup(
    password: string,
  ): Promise<{ createdAt: number; data: string } | null>;
}

export function installedAppVersion() {
  const native = NativeModules.GrowLocalData as NativeData | undefined;
  return native?.appVersion ? { version: native.appVersion, build: native.appBuild } : undefined;
}

export async function copyAppVersion(): Promise<void> {
  return module().copyAppVersion();
}

function module(): NativeData {
  const native = NativeModules.GrowLocalData as NativeData | undefined;
  if (!native) {
    throw new Error('本机加密存储不可用');
  }
  return native;
}

export async function readData(): Promise<Data> {
  return { reminders: [], ...JSON.parse(await module().read()) } as Data;
}

export async function persist(previous: Data, next: Data): Promise<void> {
  const changes: Change[] = [];
  for (const table of tables) {
    if (previous[table] === next[table]) {
      continue;
    }
    const originals = new Map(previous[table].map(row => [row.id, row]));
    for (const row of next[table]) {
      if (originals.get(row.id) !== row) {
        changes.push({ table, id: row.id, value: row });
      }
      originals.delete(row.id);
    }
    for (const id of originals.keys()) {
      changes.push({ table, id });
    }
  }
  if (changes.length) {
    await module().applyChanges(JSON.stringify(changes));
  }
}

export async function clearData(): Promise<void> {
  await module().clear();
}

interface BackupPreview {
  data: Data;
  createdAt: number;
}

export async function exportBackup(password: string): Promise<boolean | null> {
  return module().exportBackup(password);
}

export async function previewBackup(
  password: string,
): Promise<BackupPreview | null> {
  const result = await module().previewBackup(password);
  if (!result) {
    return null;
  }
  const data = { reminders: [], ...JSON.parse(result.data) } as Data;
  if (!tables.every(table => Array.isArray(data[table]))) {
    throw new Error('备份内容不完整');
  }
  data.settings = data.settings.map(settings => ({
    ...settings, familyHost: undefined, familyGuest: undefined, familyDepartures: undefined,
  }));
  return { createdAt: result.createdAt, data };
}

export async function restoreBackup(data: Data): Promise<void> {
  await module().replace(JSON.stringify(data));
}

export async function selectAvatarPhoto(): Promise<string | null> {
  return module().selectAvatarPhoto();
}

export async function addReminderToCalendar(
  title: string,
  date: string,
  minute?: number,
): Promise<boolean> {
  return module().addReminderToCalendar(title, date, minute ?? -1);
}

export async function readLicenses(): Promise<string> {
  return module().readLicenses();
}

export async function supplementDevice() {
  return module().getSupplementDevice?.();
}

export async function setSupplementEnabled(enabled: boolean) {
  return module().setSupplementEnabled?.(enabled);
}

export async function openSupplementAlarmSettings() {
  await module().openSupplementAlarmSettings?.();
}

export async function openSupplementFullScreenSettings() {
  await module().openSupplementFullScreenSettings?.();
}

export async function stopSupplementAlarm(id: string, token: string) {
  await module().stopSupplementAlarm?.(id, token);
}
