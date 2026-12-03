import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import {
  emptyFamilyHost,
  familyChanges,
  legacyFamilyChanges,
  receiveFamily,
  refreshFromAdministrator,
  resolveFamilyConflict,
  serveFamily,
  sharedFamilyRecordsChanged,
  withFamilySettings,
  type FamilyConflict,
  type FamilyEndpoint,
  type FamilyGuest,
  type FamilyInvite,
  type FamilyMember,
  type FamilyRequest,
  type FamilyResponse,
} from '../domain/family-sync';
import type { Data, Settings } from '../domain/records';
import {
  askFamily,
  familyInvitationCode,
  familyPeer,
  requireFamilyPeer,
} from '../storage/family-peer';

export type FamilySaveSource = 'administrator' | { memberId: string };
type Commit = (
  update: (state: Data) => Data | Promise<Data>,
  after?: () => void,
  source?: FamilySaveSource,
) => Promise<void>;
type InvitationInfo = Extract<FamilyResponse, { status: 'preview' }>;
const BATCH_WINDOW = 3000;
const inForeground = () =>
  AppState.currentState === 'active' || AppState.currentState === null;

export function useFamilySync(
  settings: Settings,
  commit: Commit,
  readCurrent: () => Data,
) {
  const [code, setCode] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const notifying = useRef(false);
  const guestQueued = useRef<'change' | 'online' | undefined>(undefined);
  const wakeAddress = useRef<string | undefined>(undefined);
  const membersQueued = useRef(
    new Map<string, { member: FamilyMember; force: boolean }>(),
  );
  const administratorOffline = useRef(false);
  const memberAvailability = useRef(new Map<string, { offline: boolean }>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useRef(() => {});
  const host = settings.familyHost;
  const guest = settings.familyGuest;
  const hostEnabled = !!settings.familyGroup && !!host && !guest;
  const inviteExpiry = host?.invite?.expiry;
  const guestId = guest?.status !== 'removed' ? guest?.memberId : undefined;

  const schedule = useCallback(() => {
    if (
      timer.current !== undefined ||
      running.current ||
      notifying.current ||
      (!guestQueued.current && !membersQueued.current.size) ||
      !inForeground()
    )
      return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      flush.current();
    }, BATCH_WINDOW);
  }, []);

  const queueGuest = useCallback(
    (force = false) => {
      if (!force && administratorOffline.current) return;
      if (force || !guestQueued.current)
        guestQueued.current = force ? 'online' : 'change';
      schedule();
    },
    [schedule],
  );

  const queueMembers = useCallback(
    (members: FamilyMember[], force = false) => {
      for (const member of members) {
        if (
          member.endpoint &&
          (force || !memberAvailability.current.get(member.id)?.offline)
        ) {
          membersQueued.current.set(member.id, {
            member,
            force:
              force || membersQueued.current.get(member.id)?.force === true,
          });
        }
      }
      schedule();
    },
    [schedule],
  );

  useEffect(() => {
    const native = familyPeer();
    if (!native) return;
    const sub = DeviceEventEmitter.addListener(
      'growFamilyRequest',
      (event: { id: string; body: string; peerAddress?: string }) => {
        let request: FamilyRequest;
        try {
          request = JSON.parse(event.body);
        } catch {
          native.reply(event.id, JSON.stringify({ status: 'invalid' }));
          return;
        }
        if (request?.action === 'refresh') {
          const accepted = refreshFromAdministrator(readCurrent(), request);
          native.reply(
            event.id,
            JSON.stringify({ status: accepted ? 'ready' : 'invalid' }),
          );
          if (accepted) {
            wakeAddress.current = event.peerAddress;
            queueGuest(true);
          }
          return;
        }
        let result: FamilyResponse = { status: 'invalid' };
        let delivered = false;
        commit(
          data => {
            try {
              const response = serveFamily(
                data,
                request,
                Date.now(),
                event.peerAddress,
              );
              result = response.response;
              return response.data;
            } catch {
              return data;
            }
          },
          () => {
            delivered = true;
            if (
              request &&
              typeof request === 'object' &&
              'member' in request &&
              request.member?.memberId &&
              (result.status === 'joined' || result.status === 'pending')
            ) {
              memberAvailability.current.set(request.member.memberId, {
                offline: false,
              });
            }
            native.reply(event.id, JSON.stringify(result));
          },
          request &&
            typeof request === 'object' &&
            'member' in request &&
            request.member?.memberId
            ? { memberId: request.member.memberId }
            : undefined,
        ).finally(() => {
          if (!delivered)
            native.reply(event.id, JSON.stringify({ status: 'invalid' }));
        });
      },
    );
    return () => sub.remove();
  }, [commit, queueGuest, readCurrent]);

  useEffect(() => {
    const native = familyPeer();
    if (!native || (!hostEnabled && !guestId)) return;
    const wakeQueue = membersQueued.current;
    const availability = memberAvailability.current;
    let active = true;
    const online = () => {
      if (!inForeground()) return;
      if (guestId) {
        queueGuest(true);
      } else {
        native
          .start()
          .then(() => {
            if (active && inForeground())
              queueMembers(
                readCurrent().settings[0]?.familyHost?.members ?? [],
                true,
              );
          })
          .catch(() => {});
      }
    };
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') online();
      else native.pause();
    });
    const network = DeviceEventEmitter.addListener(
      'growFamilyWifiAvailable',
      online,
    );
    online();
    return () => {
      active = false;
      sub.remove();
      network.remove();
      clearTimeout(timer.current);
      timer.current = undefined;
      guestQueued.current = undefined;
      wakeAddress.current = undefined;
      administratorOffline.current = false;
      wakeQueue.clear();
      availability.clear();
      native.stop();
    };
  }, [hostEnabled, guestId, queueGuest, queueMembers, readCurrent]);

  useEffect(() => {
    if (hostEnabled && inviteExpiry === undefined) familyPeer()?.stopSharing();
  }, [hostEnabled, inviteExpiry]);

  const run = useCallback(
    async <T>(
      work: () => Promise<T>,
      silent = false,
    ): Promise<T | undefined> => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      if (!silent) setError('');
      try {
        return await work();
      } catch (failure) {
        if (!silent)
          setError(
            failure instanceof Error
              ? failure.message
              : '家庭操作未完成，请重试',
          );
      } finally {
        running.current = false;
        setBusy(false);
        schedule();
      }
    },
    [schedule],
  );

  const save = useCallback(
    async (
      update: (data: Data) => Data | Promise<Data>,
      source?: FamilySaveSource,
    ) => {
      let saved = false;
      let failure: unknown;
      await commit(
        async data => {
          try {
            return await update(data);
          } catch (cause) {
            failure = cause;
            return data;
          }
        },
        () => {
          saved = true;
        },
        source,
      );
      if (failure) throw failure;
      if (!saved) throw new Error('家庭操作未保存，请重试');
    },
    [commit],
  );

  const createInvite = () =>
    run(async () => {
      const native = requireFamilyPeer();
      const endpoint: FamilyEndpoint = JSON.parse(await native.start());
      const token = await native.newSecret();
      let created = false;
      await save(data => {
        const prefs = data.settings[0];
        if (!prefs?.familyGroup || prefs.familyGuest) return data;
        created = true;
        return withFamilySettings(data, {
          familyHost: {
            ...(prefs.familyHost ?? emptyFamilyHost),
            invite: {
              token,
              expiry: Date.now() + 10 * 60_000,
              approveOnAccept: true,
            },
          },
        });
      });
      if (created) setCode(familyInvitationCode({ endpoint, token }));
      return created;
    });

  const shareInvite = () =>
    run(async () => {
      const invite = host?.invite;
      if (!invite || Date.now() >= invite.expiry)
        throw new Error('邀请码已过期，请重新生成');
      const native = requireFamilyPeer();
      const endpoint: FamilyEndpoint = JSON.parse(
        await native.startSharing(invite.expiry),
      );
      const refreshedCode = familyInvitationCode({
        endpoint,
        token: invite.token,
      });
      setCode(refreshedCode);
      await native.shareInvitation(
        [
          '伴宝成长 · 家庭邀请码',
          '加入时请连接同一 Wi-Fi，并请邀请人的手机保持在线。',
          refreshedCode,
          '在伴宝成长的「加入家庭组」粘贴邀请码。邀请码自生成起 10 分钟内可使用一次。',
        ].join('\n'),
      );
    });

  const changeMember = (id: string, approved: boolean) =>
    save(data => {
      const activeHost = data.settings[0]?.familyHost;
      if (!activeHost) return data;
      return withFamilySettings(data, {
        familyHost: {
          ...activeHost,
          members: activeHost.members.flatMap(member =>
            member.id !== id
              ? [member]
              : approved
              ? [{ ...member, approved: true }]
              : [],
          ),
        },
      });
    });

  const inspectInvite = (invite: FamilyInvite) =>
    run(async () => {
      const response = await askFamily(invite.endpoint, {
        action: 'preview',
        token: invite.token,
      });
      if (response.status !== 'preview')
        throw new Error('邀请码无效或已使用，请联系管理员重新邀请');
      return response;
    });

  const join = (
    invite: FamilyInvite,
    info: InvitationInfo,
    caregiverName: string,
  ) =>
    run(async () => {
      const native = requireFamilyPeer();
      const memberId = await native.newSecret();
      const secret = await native.newSecret();
      let accepted = false;
      await save(data => {
        const prefs = data.settings[0];
        if (prefs?.familyGuest || prefs?.familyHost)
          throw new Error('请先退出当前家庭组');
        accepted = true;
        const next: FamilyGuest = {
          endpoint: invite.endpoint,
          memberId,
          secret,
          name: info.name,
          caregiverName,
          status: 'pending',
          joinToken: invite.token,
          localBabyIds: data.babies.map(baby => baby.id),
          babyIds: [],
          revisions: {},
        };
        return withFamilySettings(data, { familyGuest: next });
      });
      return accepted;
    });

  const sync = useCallback(
    (mapping?: Record<string, string>, silent = false) =>
      run(async () => {
        guestQueued.current = undefined;
        const sent = readCurrent();
        const activeGuest = sent.settings[0]?.familyGuest;
        if (!activeGuest || activeGuest.status === 'removed') return;
        const member = {
          memberId: activeGuest.memberId,
          secret: activeGuest.secret,
        };
        let guestState = activeGuest;
        if (wakeAddress.current) {
          guestState = {
            ...guestState,
            endpoint: { ...guestState.endpoint, address: wakeAddress.current },
          };
          wakeAddress.current = undefined;
        }
        const contact = async (request: FamilyRequest) => {
          const response = await askFamily(guestState.endpoint, request);
          if (response.peerAddress && response.peerPort) {
            guestState = {
              ...guestState,
              endpoint: {
                ...guestState.endpoint,
                address: response.peerAddress,
                port: response.peerPort,
              },
            };
          }
          return response;
        };

        try {
          const listener: FamilyEndpoint = JSON.parse(
            await requireFamilyPeer().start(),
          );
          let response: FamilyResponse | undefined;
          if (guestState.joinToken) {
            const joined = await contact({
              action: 'join',
              token: guestState.joinToken,
              member: { ...member, name: activeGuest.caregiverName },
              listener,
              includeSnapshot: true,
            });
            guestState = { ...guestState, joinToken: undefined };
            if (joined.status === 'joined') response = joined;
            else if (joined.status !== 'pending')
              response = { status: 'removed' };
          }
          response ??= await contact({
            action: 'sync',
            member,
            listener,
            changes:
              activeGuest.status === 'joined'
                ? familyChanges(sent, activeGuest)
                : [],
          });
          if (mapping && response.status === 'joined') {
            response = await contact({
              action: 'import',
              member,
              listener,
              changes: legacyFamilyChanges(sent, activeGuest, mapping),
            });
            if (response.status === 'joined') {
              const authorized = new Set(
                response.data.babies.map(baby => baby.id),
              );
              guestState = {
                ...guestState,
                localBabyIds: activeGuest.localBabyIds.filter(
                  id => !authorized.has(mapping[id]),
                ),
              };
            }
          }
          const received = response;
          let updatedStatus: FamilyGuest['status'] | undefined;
          await save(data => {
            if (data.settings[0]?.familyGuest?.memberId !== member.memberId)
              return data;
            const next = receiveFamily(
              data,
              guestState,
              received,
              Date.now(),
              sent,
            );
            updatedStatus = next.settings[0]?.familyGuest?.status;
            return next;
          }, 'administrator');
          administratorOffline.current = false;
          return updatedStatus;
        } catch (failure) {
          if (
            readCurrent().settings[0]?.familyGuest?.memberId === member.memberId
          )
            administratorOffline.current = true;
          throw failure;
        }
      }, silent),
    [readCurrent, run, save],
  );

  useEffect(() => {
    flush.current = () => {
      if (running.current || notifying.current || !inForeground()) return;
      const trigger = guestQueued.current;
      guestQueued.current = undefined;
      if (trigger && (trigger === 'online' || !administratorOffline.current)) {
        sync(undefined, true);
        return;
      }
      const queued = [...membersQueued.current.values()];
      membersQueued.current.clear();
      if (!queued.length) return;
      notifying.current = true;
      const notify = async () => {
        try {
          await requireFamilyPeer().start();
          if (!inForeground() || !readCurrent().settings[0]?.familyHost) return;
          await Promise.all(
            queued.map(async ({ member, force }) => {
              const previous = memberAvailability.current.get(member.id);
              if (!member.endpoint || (!force && previous?.offline)) return;
              let offline = true;
              try {
                const response = await askFamily(
                  member.endpoint,
                  {
                    action: 'refresh',
                    member: { memberId: member.id, secret: member.secret },
                  },
                  false,
                );
                offline = response.status !== 'ready';
              } catch {
                // Leave this member suspended until an explicit reconnect event.
              }
              // An authenticated pull can arrive while the notification is in flight.
              if (memberAvailability.current.get(member.id) === previous) {
                memberAvailability.current.set(member.id, { offline });
              }
            }),
          );
        } catch {
          // Members can retrieve the saved changes the next time they connect.
        } finally {
          notifying.current = false;
          schedule();
        }
      };
      notify();
    };
    return () => {
      flush.current = () => {};
    };
  }, [readCurrent, schedule, sync]);

  const didSave = useCallback(
    (previous: Data, next: Data, source?: FamilySaveSource) => {
      if (previous === next || !familyPeer()) return;
      const before = previous.settings[0];
      const after = next.settings[0];
      const member = after?.familyGuest;
      if (
        member?.status === 'joined' &&
        source !== 'administrator' &&
        sharedFamilyRecordsChanged(previous, next, member.babyIds)
      ) {
        queueGuest();
      }
      const group = after?.familyGroup;
      if (!group || !after.familyHost || after.familyGuest) return;
      const oldMembers = new Map(
        before?.familyHost?.members.map(item => [item.id, item]),
      );
      const mustRefresh = after.familyHost.members.filter(
        item =>
          oldMembers.has(item.id) &&
          item.approved !== oldMembers.get(item.id)?.approved,
      );
      const remaining = new Set(after.familyHost.members.map(item => item.id));
      for (const item of oldMembers.values()) {
        if (!remaining.has(item.id)) mustRefresh.push(item);
      }
      queueMembers(mustRefresh, true);

      const oldGroup = before?.familyGroup;
      const scopeChanged =
        oldGroup?.name !== group.name ||
        oldGroup.babyIds.length !== group.babyIds.length ||
        group.babyIds.some(id => !oldGroup.babyIds.includes(id));
      if (
        scopeChanged ||
        sharedFamilyRecordsChanged(previous, next, group.babyIds)
      ) {
        const senderId =
          typeof source === 'object' ? source.memberId : undefined;
        queueMembers(
          after.familyHost.members.filter(
            item => item.approved && item.id !== senderId,
          ),
        );
      }
    },
    [queueGuest, queueMembers],
  );

  const closeMembership = () =>
    save(data => withFamilySettings(data, { familyGuest: undefined }));

  const refreshMembers = () => {
    queueMembers(readCurrent().settings[0]?.familyHost?.members ?? [], true);
    clearTimeout(timer.current);
    timer.current = undefined;
    flush.current();
  };

  return {
    code: host?.invite ? code : undefined,
    busy,
    error,
    clearError: () => setError(''),
    createInvite,
    shareInvite,
    changeMember,
    inspectInvite,
    join,
    sync,
    didSave,
    refreshMembers,
    closeMembership,
    resolve: (conflict: FamilyConflict, choice: 'family' | 'member' | 'both') =>
      save(data => resolveFamilyConflict(data, conflict.key, choice)),
  };
}
