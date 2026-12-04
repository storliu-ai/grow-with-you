import { NativeModules } from 'react-native';
import type {
  FamilyEndpoint,
  FamilyInvite,
  FamilyRequest,
  FamilyResponse,
} from '../domain/family-sync';

export type FamilyShareTarget = {
  id: string;
  name: string;
  subtitle?: string;
  icon?: string;
};

export type FamilyShareDestinations = {
  targets: FamilyShareTarget[];
  canOpenWeChat: boolean;
};

interface FamilyPeer {
  start(): Promise<string>;
  startSharing(expiry: number): Promise<string>;
  shareInvitation(message: string): Promise<void>;
  shareInvitationTo(message: string, targetId: string): Promise<void>;
  familyShareTargets(): Promise<FamilyShareDestinations>;
  openInvitationWeChat(): Promise<void>;
  copyInvitation(message: string): Promise<void>;
  invitationWifi(): Promise<boolean>;
  invitationQr(code: string): Promise<string>;
  scanInvitation(): Promise<string | null>;
  pause(): void;
  stopSharing(): void;
  stop(): void;
  newSecret(): Promise<string>;
  request(
    endpoint: string,
    request: string,
    discoverPeer: boolean,
  ): Promise<string>;
  reply(id: string, result: string): void;
}

export const familyPeer = () =>
  NativeModules.GrowFamilyPeer as FamilyPeer | undefined;

export function requireFamilyPeer(): FamilyPeer {
  const native = familyPeer();
  if (!native) throw new Error('此设备暂时无法使用家庭同步');
  return native;
}

export async function loadFamilyShareTargets() {
  return requireFamilyPeer().familyShareTargets();
}

export const familyInvitationInstructions = '在「加入家庭组」粘贴整段邀请。';
export const familyInvitationTitle = (name?: string) =>
  name ? `伴宝成长 · 邀请加入「${name}」` : '伴宝成长 · 家庭邀请';

export function familyInvitationCode({ endpoint, token }: FamilyInvite) {
  return `GW1:${endpoint.address}:${endpoint.port}:${endpoint.pin}:${token}`;
}

export function readFamilyInvitationCode(
  text: string,
): FamilyInvite | undefined {
  const match = text.match(
    /GW1:([0-9.]{7,15}):(\d{1,5}):([A-Za-z0-9_-]{43}):([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/,
  );
  if (!match) return;
  const [, address, rawPort, pin, token] = match;
  const port = Number(rawPort);
  if (port < 1 || port > 65535) return;
  return { endpoint: { address, port, pin }, token };
}

export async function askFamily(
  endpoint: FamilyEndpoint,
  request: FamilyRequest,
  discoverPeer = true,
): Promise<FamilyResponse & { peerAddress?: string; peerPort?: number }> {
  return JSON.parse(
    await requireFamilyPeer().request(
      JSON.stringify(endpoint),
      JSON.stringify(request),
      discoverPeer,
    ),
  ) as FamilyResponse & { peerAddress?: string; peerPort?: number };
}
