import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  DeviceEventEmitter,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import {
  emptyFamilyHost,
  acknowledgeFamilyDepartures,
  hasPendingFamilyLeave,
  leaveFamily,
  revokeFamilyMember,
  dayImportId,
  familyChanges,
  familyInviteAvailable,
  legacyFamilyChanges,
  localFamilyBabies,
  readCaregiverName,
  receiveFamily,
  refreshFromAdministrator,
  resolveFamilyConflict,
  resolveFamilyDays,
  serveFamily,
  sharedFamilyRecordsChanged,
  withFamilySettings,
  withFamilyDepartures,
  type FamilyConflict,
  type FamilyDaySelections,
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
  familyInvitationLink,
  familyInvitationInstructions,
  familyInvitationTitle,
  familyPeer,
  requireFamilyPeer,
} from '../storage/family-peer';

export type FamilySaveSource = 'administrator' | { memberId: string };
type Commit = (
  update: (state: Data) => Data | Promise<Data>,
  after?: () => void,
  source?: FamilySaveSource,
) => Promise<void>;
type InvitationInfo = Extract<FamilyResponse, { status: 'preview' }> & {
  endpoint: FamilyEndpoint;
};
type MemberConnectionIssue = 'unreachable' | 'unconfirmed';
export const familyInvitationUnavailable = '邀请码已失效，请联系管理员重新邀请';
const BATCH_WINDOW = 3000;
const inForeground = () =>
  AppState.currentState === 'active' || AppState.currentState === null;

export function useFamilySync(
  settings: Settings,
  commit: Commit,
  readCurrent: () => Data,
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [inviteActivity, setInviteActivity] = useState<{
    token: string;
    phase: 'preview' | 'joined';
    name?: string;
  }>();
  const [dayImportResult, setDayImportResult] = useState<{
    mergedDays: number;
    reviewDays: number;
  }>();
  const [memberRefresh, setMemberRefresh] = useState<
    'sending' | 'reached' | 'unreachable'
  >();
  const [memberConnectionIssues, setMemberConnectionIssues] = useState<
    ReadonlyMap<string, MemberConnectionIssue>
  >(new Map());
  const running = useRef(false);
  const notifying = useRef(false);
  const manualRefreshQueued = useRef(false);
  const guestQueued = useRef<'change' | 'online' | undefined>(undefined);
  const wakeAddress = useRef<string | undefined>(undefined);
  const membersQueued = useRef(
    new Map<string, { member: FamilyMember; force: boolean }>(),
  );
  const administratorOffline = useRef(false);
  const memberAvailability = useRef(new Map<string, { offline: boolean }>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useRef(() => {});
  const sendingDepartures = useRef(false);
  const retryDepartures = useRef(false);
  const host = settings.familyHost;
  const guest = settings.familyGuest;
  const hostEnabled = !!settings.familyGroup && !!host && !guest;
  const inviteExpiry = familyInviteAvailable(host?.invite, Date.now())
    ? host.invite.expiry
    : undefined;
  const guestId = guest?.status !== 'removed' ? guest?.memberId : undefined;
  const hasDepartures = !!settings.familyDepartures?.length;

  const reportMemberConnection = useCallback(
    (id: string, issue?: MemberConnectionIssue) => {
      memberAvailability.current.set(id, { offline: !!issue });
      setMemberConnectionIssues(previous => {
        if (previous.get(id) === issue) return previous;
        const next = new Map(previous);
        if (issue) next.set(id, issue);
        else next.delete(id);
        return next;
      });
    },
    [],
  );

  const schedule = useCallback(() => {
    if (
      timer.current !== undefined ||
      running.current ||
      notifying.current ||
      (!guestQueued.current && !membersQueued.current.size) ||
      !inForeground()
    )
      return;
    const firstJoin = guestQueued.current &&
      readCurrent().settings[0]?.familyGuest?.status === 'pending';
    timer.current = setTimeout(() => {
      timer.current = undefined;
      flush.current();
    }, firstJoin ? 0 : BATCH_WINDOW);
  }, [readCurrent]);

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

  const sendDepartures = useCallback(async () => {
    if (!inForeground()) return;
    const pending = (readCurrent().settings[0]?.familyDepartures ?? []).filter(
      item => item.endpoint,
    );
    if (!pending.length) return;
    if (sendingDepartures.current) {
      retryDepartures.current = true;
      return;
    }
    sendingDepartures.current = true;
    try {
      const results = await Promise.all(
        pending.map(async item => {
          try {
            const reply = await askFamily(
              item.endpoint!,
              item.action === 'leave'
                ? { action: 'leave', member: item.member }
                : {
                    action: 'revoke',
                    member: item.member,
                    reason: item.reason,
                  },
            );
            return reply.status === 'removed' ? [item] : [];
          } catch {
            return [];
          }
        }),
      );
      const delivered = results.flat();
      if (delivered.length)
        await save(data => acknowledgeFamilyDepartures(data, delivered));
    } catch {
      // Keep successful deliveries queued if the acknowledgement could not be stored.
    } finally {
      sendingDepartures.current = false;
      if (retryDepartures.current) {
        retryDepartures.current = false;
        sendDepartures();
      }
    }
  }, [readCurrent, save]);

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
        if (!request || typeof request !== 'object') {
          native.reply(event.id, JSON.stringify({ status: 'invalid' }));
          return;
        }
        if (request.action === 'preview') {
          const { response } = serveFamily(readCurrent(), request, Date.now());
          native.reply(event.id, JSON.stringify(response));
          if (response.status === 'preview')
            setInviteActivity({ token: request.token, phase: 'preview' });
          return;
        }
        if (request?.action === 'refresh') {
          const data = readCurrent();
          const accepted = refreshFromAdministrator(data, request);
          const leaving = hasPendingFamilyLeave(data, request.member);
          native.reply(
            event.id,
            JSON.stringify({
              status: accepted || leaving ? 'ready' : 'invalid',
            }),
          );
          if (accepted) {
            wakeAddress.current = event.peerAddress;
            queueGuest(true);
          }
          if (leaving) sendDepartures();
          return;
        }
        let result: FamilyResponse = { status: 'invalid' };
        let delivered = false;
        let memberAdded = false;
        commit(
          data => {
            try {
              const response = serveFamily(
                data,
                request,
                Date.now(),
                event.peerAddress,
              );
              memberAdded = request.action === 'join' && response.data !== data;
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
              (result.status === 'joined' || result.status === 'accepted' || result.status === 'pending')
            ) {
              reportMemberConnection(request.member.memberId);
            }
            native.reply(event.id, JSON.stringify(result));
            if (
              request.action === 'join' &&
              memberAdded &&
              (result.status === 'joined' || result.status === 'accepted')
            )
              setInviteActivity({
                token: request.token,
                phase: 'joined',
                name: request.member.name.trim(),
              });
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
  }, [commit, queueGuest, readCurrent, reportMemberConnection, sendDepartures]);

  useEffect(() => {
    const native = familyPeer();
    if (!native || (!hostEnabled && !guestId && !hasDepartures)) return;
    const wakeQueue = membersQueued.current;
    const availability = memberAvailability.current;
    let active = true;
    const online = () => {
      if (!inForeground()) return;
      sendDepartures();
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
      manualRefreshQueued.current = false;
      native.stop();
    };
  }, [
    hostEnabled,
    guestId,
    hasDepartures,
    queueGuest,
    queueMembers,
    readCurrent,
    sendDepartures,
  ]);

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

  const createInvite = () =>
    run(async () => {
      const native = requireFamilyPeer();
      await native.start();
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
      return created;
    });

  const publishInvite = (target: 'share' | 'copy', targetId?: string) =>
    run(async () => {
      const invite = readCurrent().settings[0]?.familyHost?.invite;
      if (!familyInviteAvailable(invite, Date.now()))
        throw new Error('邀请码已失效，请重新生成');
      const native = requireFamilyPeer();
      const endpoint: FamilyEndpoint = JSON.parse(
        await native.startSharing(invite.expiry),
      );
      const current = readCurrent().settings[0]?.familyHost?.invite;
      if (
        !familyInviteAvailable(current, Date.now()) ||
        current.token !== invite.token
      )
        throw new Error('邀请码已失效，请重新生成');
      const link = familyInvitationLink({
        endpoint,
        token: invite.token,
      });
      const familyName = settings.familyGroup?.name;
      const message = [
        familyInvitationTitle(familyName),
        familyInvitationInstructions,
        '请连同一 Wi-Fi，邀请人保持在线。',
        link,
      ].join('\n');
      if (target === 'copy') await native.copyInvitation(message);
      else if (targetId) await native.shareInvitationTo(message, targetId);
      else await native.shareInvitation(message);
      return true;
    });

  const makeInviteQr = () =>
    run(async () => {
      const invite = readCurrent().settings[0]?.familyHost?.invite;
      if (!familyInviteAvailable(invite, Date.now())) return;
      const native = requireFamilyPeer();
      const endpoint: FamilyEndpoint = JSON.parse(
        await native.startSharing(invite.expiry),
      );
      const link = familyInvitationLink({ endpoint, token: invite.token });
      return { token: invite.token, uri: await native.invitationQr(link) };
    });

  const scanInvite = () =>
    run(async () => {
      if (Platform.OS === 'android') {
        const result = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
        );
        if (result !== PermissionsAndroid.RESULTS.GRANTED)
          throw new Error('未开启相机权限，可以粘贴家人发来的邀请码');
      }
      return requireFamilyPeer().scanInvitation();
    });

  const checkInviteWifi = async () => requireFamilyPeer().invitationWifi();

  const renameCaregiver = (value: string) =>
    run(async () => {
      const name = readCaregiverName(value);
      if (!name) throw new Error('请输入 1 至 24 个字的称呼');
      let renamed = false;
      await save(data => {
        const prefs = data.settings[0];
        if (prefs?.familyGuest?.status === 'joined') {
          renamed = true;
          if (prefs.familyGuest.caregiverName === name) return data;
          return withFamilySettings(data, {
            familyGuest: {
              ...prefs.familyGuest,
              caregiverName: name,
              caregiverNamePending: true,
            },
          });
        }
        if (!prefs?.familyGuest && prefs?.familyGroup) {
          renamed = true;
          return withFamilySettings(data, {
            familyGroup: { ...prefs.familyGroup, caregiverName: name },
          });
        }
        return data;
      });
      return renamed;
    });

  const changeMember = async (id: string, approved: boolean) => {
    await save(data => {
      const host = data.settings[0]?.familyHost;
      const member = host?.members.find(item => item.id === id);
      if (!host || !member) return data;
      const members = approved
        ? host.members.map(item =>
            item === member ? { ...item, approved: true } : item,
          )
        : host.members.filter(item => item !== member);
      return withFamilyDepartures(
        data,
        {
          familyHost: {
            ...host,
            members,
            lastDeparture:
              !approved && member.approved
                ? { name: member.name, at: Date.now(), kind: 'removed' }
                : host.lastDeparture,
          },
        },
        approved ? [] : [revokeFamilyMember(member, 'memberRemoved')],
      );
    });
    if (!approved) {
      reportMemberConnection(id);
      sendDepartures();
    }
  };

  const inspectInvite = async (invite: FamilyInvite): Promise<InvitationInfo> => {
    const response = await askFamily(invite.endpoint, {
      action: 'preview',
      token: invite.token,
    });
    if (response.status !== 'preview')
      throw new Error(familyInvitationUnavailable);
    return {
      ...response,
      endpoint: response.peerAddress && response.peerPort
        ? { ...invite.endpoint, address: response.peerAddress, port: response.peerPort }
        : invite.endpoint,
    };
  };

  const join = (
    invite: FamilyInvite,
    info: InvitationInfo,
    caregiverName: string,
  ) =>
    run(async () => {
      const name = readCaregiverName(caregiverName);
      if (!name) throw new Error('请先设置你在家里的称呼');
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
          endpoint: info.endpoint,
          memberId,
          secret,
          name: info.name,
          caregiverName: name,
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
          const current = readCurrent().settings[0]?.familyGuest;
          if (
            current?.memberId !== member.memberId ||
            current.status === 'removed'
          )
            throw new Error('已结束家庭同步');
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
              // Older administrators ignore deferSnapshot and return the initial data here.
              includeSnapshot: true,
              deferSnapshot: true,
            });
            if (joined.status !== 'invalid')
              guestState = { ...guestState, joinToken: undefined };
            if (joined.status === 'joined' || joined.status === 'accepted' || joined.status === 'invalid')
              response = joined;
            else if (joined.status !== 'pending')
              response = { status: 'removed' };
          }
          response ??= await contact({
            action: 'sync',
            member,
            caregiverName: activeGuest.caregiverName,
            listener,
            changes:
              activeGuest.status === 'joined'
                ? familyChanges(sent, activeGuest)
                : [],
            newBabyIds: activeGuest.status === 'joined' && activeGuest.pendingBabyIds?.length
              ? activeGuest.pendingBabyIds
              : undefined,
          });
          let mergedBabies: Record<string, string> | undefined;
          if (mapping && response.status === 'joined') {
            if (!response.supportsDayImport)
              throw new Error('请管理员更新伴宝成长后，再合并旧记录');
            const shared = new Set(response.data.babies.map(baby => baby.id));
            mergedBabies = Object.fromEntries(localFamilyBabies(sent, activeGuest)
              .filter(baby =>
                !shared.has(baby.id) &&
                shared.has(mapping[baby.id]) &&
                activeGuest.babyIds.includes(mapping[baby.id]),
              )
              .map(baby => [baby.id, mapping[baby.id]]));
            if (!Object.keys(mergedBabies).length) {
              setError('宝宝档案已变更，请重新选择合并对象');
              return;
            }
            const changes = legacyFamilyChanges(sent, activeGuest, mergedBabies);
            response = await contact({
              action: 'import',
              member,
              caregiverName: activeGuest.caregiverName,
              listener,
              changes,
              dayImportId: dayImportId(changes),
            });
            if (response.status === 'joined' && !response.dayImport)
              throw new Error('旧记录尚未确认收到，请再次合并');
          }
          const received = response;
          let updatedStatus: FamilyGuest['status'] | undefined;
          let remainingMerge = false;
          let sendMergedChanges = false;
          await save(data => {
            const currentGuest = data.settings[0]?.familyGuest;
            if (
              currentGuest?.memberId !== member.memberId ||
              currentGuest.status === 'removed'
            )
              return data;
            const next = receiveFamily(
              data,
              guestState,
              received,
              Date.now(),
              sent,
              mergedBabies,
            );
            const updatedGuest = next.settings[0]?.familyGuest;
            updatedStatus = updatedGuest?.status;
            if (mergedBabies && updatedGuest?.status === 'joined') {
              remainingMerge = next.babies.some(baby =>
                Object.prototype.hasOwnProperty.call(mergedBabies, baby.id),
              );
              sendMergedChanges = familyChanges(next, updatedGuest).length > 0;
            }
            return next;
          }, 'administrator');
          administratorOffline.current = false;
          if (updatedStatus === 'pending' && received.status === 'accepted')
            queueGuest(true);
          if (sendMergedChanges) queueGuest();
          if (remainingMerge) {
            setError('合并时档案或记录有更新，已保留在本机，请再次合并');
            return;
          }
          if (updatedStatus === 'joined' && received.status === 'joined' && received.dayImport)
            setDayImportResult(received.dayImport);
          if (received.status === 'removed' && received.confirmDeparture)
            sendDepartures();
          return updatedStatus;
        } catch (failure) {
          if (
            readCurrent().settings[0]?.familyGuest?.memberId === member.memberId
          )
            administratorOffline.current = true;
          throw failure;
        }
      }, silent),
    [queueGuest, readCurrent, run, save, sendDepartures],
  );

  useEffect(() => {
    flush.current = () => {
      if (running.current || notifying.current || !inForeground()) return;
      const trigger = guestQueued.current;
      guestQueued.current = undefined;
      if (trigger && (trigger === 'online' || !administratorOffline.current)) {
        const activeGuest = readCurrent().settings[0]?.familyGuest;
        sync(undefined, activeGuest?.status !== 'pending');
        return;
      }
      const queued = [...membersQueued.current.values()];
      membersQueued.current.clear();
      if (!queued.length) return;
      const manual = manualRefreshQueued.current;
      manualRefreshQueued.current = false;
      notifying.current = true;
      const notify = async () => {
        let reached = false;
        try {
          await requireFamilyPeer().start();
          const activeHost = readCurrent().settings[0]?.familyHost;
          if (!inForeground() || !activeHost) return;
          const newAddresses = new Map<
            string,
            { previous: FamilyEndpoint; endpoint: FamilyEndpoint }
          >();
          await Promise.all(
            queued.map(async ({ member: cached, force }) => {
              const member = activeHost.members.find(
                item => item.id === cached.id,
              );
              if (!member?.endpoint) return;
              const previous = memberAvailability.current.get(member.id);
              if (!force && previous?.offline) return;
              let issue: MemberConnectionIssue | undefined = 'unreachable';
              try {
                const response = await askFamily(
                  member.endpoint,
                  {
                    action: 'refresh',
                    member: { memberId: member.id, secret: member.secret },
                  },
                  force,
                );
                issue = response.status === 'ready' ? undefined : 'unconfirmed';
                if (!issue) {
                  reached = true;
                  if (
                    response.peerAddress &&
                    response.peerPort &&
                    (response.peerAddress !== member.endpoint.address ||
                      response.peerPort !== member.endpoint.port)
                  )
                    newAddresses.set(member.id, {
                      previous: member.endpoint,
                      endpoint: {
                        ...member.endpoint,
                        address: response.peerAddress,
                        port: response.peerPort,
                      },
                    });
                }
              } catch {
                // Leave this member suspended until an explicit reconnect event.
              }
              // An authenticated pull can arrive while the notification is in flight.
              if (memberAvailability.current.get(member.id) === previous) {
                reportMemberConnection(member.id, issue);
              }
            }),
          );
          if (newAddresses.size)
            await save(data => {
              const host = data.settings[0]?.familyHost;
              if (!host) return data;
              const members = host.members.map(member => {
                const update = newAddresses.get(member.id);
                return update &&
                  member.endpoint?.pin === update.previous.pin &&
                  member.endpoint.address === update.previous.address &&
                  member.endpoint.port === update.previous.port
                  ? { ...member, endpoint: update.endpoint }
                  : member;
              });
              return withFamilySettings(data, {
                familyHost: { ...host, members },
              });
            });
        } catch {
          // Members can retrieve the saved changes the next time they connect.
        } finally {
          if (manual) setMemberRefresh(reached ? 'reached' : 'unreachable');
          notifying.current = false;
          schedule();
        }
      };
      notify();
    };
    return () => {
      flush.current = () => {};
    };
  }, [readCurrent, reportMemberConnection, save, schedule, sync]);

  const didSave = useCallback(
    (previous: Data, next: Data, source?: FamilySaveSource) => {
      if (previous === next || !familyPeer()) return;
      const before = previous.settings[0];
      const after = next.settings[0];
      const member = after?.familyGuest;
      if (
        member?.status === 'joined' &&
        source !== 'administrator' &&
        (before?.familyGuest?.caregiverName !== member.caregiverName ||
          sharedFamilyRecordsChanged(previous, next, [
            ...member.babyIds,
            ...(member.pendingBabyIds ?? []),
          ]))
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
      queueMembers(mustRefresh, true);

      const oldGroup = before?.familyGroup;
      const scopeChanged =
        oldGroup?.name !== group.name ||
        oldGroup.caregiverName !== group.caregiverName ||
        oldGroup.babyIds.length !== group.babyIds.length ||
        group.babyIds.some(id => !oldGroup.babyIds.includes(id));
      const peopleChanged =
        after.familyHost.members.some(
          item =>
            item.approved &&
            (oldMembers.get(item.id)?.approved !== true ||
              oldMembers.get(item.id)?.name !== item.name),
        ) ||
        [...oldMembers.values()].some(
          item => item.approved && !remaining.has(item.id),
        );
      if (
        scopeChanged ||
        peopleChanged ||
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

  const closeMembership = async () => {
    await save(data => {
      const guest = data.settings[0]?.familyGuest;
      return guest
        ? withFamilyDepartures(
            data,
            { familyGuest: undefined },
            guest.status !== 'removed' ? [leaveFamily(guest)] : [],
          )
        : data;
    });
    sendDepartures();
  };

  const deleteFamily = async () => {
    await save(data => {
      const prefs = data.settings[0];
      if (!prefs?.familyGroup || prefs.familyGuest) return data;
      return withFamilyDepartures(
        data,
        { familyGroup: undefined, familyHost: undefined },
        (prefs.familyHost?.members ?? []).map(member =>
          revokeFamilyMember(member, 'familyDeleted'),
        ),
      );
    });
    sendDepartures();
  };

  const refreshMembers = () => {
    sendDepartures();
    const members = (
      readCurrent().settings[0]?.familyHost?.members ?? []
    ).filter(member => member.approved && member.endpoint);
    if (!members.length) return;
    manualRefreshQueued.current = true;
    setMemberRefresh('sending');
    queueMembers(members, true);
    clearTimeout(timer.current);
    timer.current = undefined;
    flush.current();
  };

  return {
    busy,
    error,
    clearError: () => setError(''),
    createInvite,
    makeInviteQr,
    inviteActivity,
    scanInvite,
    checkInviteWifi,
    shareInvite: (targetId?: string) => publishInvite('share', targetId),
    openInviteWeChat: () => run(() => requireFamilyPeer().openInvitationWeChat()),
    copyInvite: () => publishInvite('copy'),
    renameCaregiver,
    memberRefresh,
    memberConnectionIssues,
    changeMember,
    inspectInvite,
    join,
    sync,
    didSave,
    refreshMembers,
    closeMembership,
    deleteFamily,
    resolve: (conflict: FamilyConflict, choice: 'family' | 'member' | 'both') =>
      save(data => resolveFamilyConflict(data, conflict.key, choice)),
    dayImportResult,
    resolveDays: (
      batches: { batchId: string; selections: FamilyDaySelections }[],
    ) =>
      run(async () => {
        await save(data =>
          batches.reduce(
            (next, { batchId, selections }) => resolveFamilyDays(next, batchId, selections),
            data,
          ),
        );
        return true;
      }),
  };
}
