import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AppState,
  BackHandler,
  Image,
  Keyboard,
  Linking,
  NativeModules,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ageLabel,
  babyName,
  canRecordTogether,
  categories,
  dateKey,
  defaultSettings,
  diapers,
  emptyData,
  eventTitle,
  groupMembers,
  groupName,
  kindAvailable,
  kinds,
  lastCareStatus,
  mergeEstimate,
  minuteOf,
  milkPresets,
  newId,
  newest,
  normalizeMinute,
  offsetDate,
  planEligible,
  planEntries,
  selectedPrecision,
  summarize,
  timeLabel,
  type Appearance,
  type Baby,
  type BabyGroup,
  type FamilyGroup,
  type CareEvent,
  type Category,
  type Data,
  type Diaper,
  type Kind,
  type Measurement,
  type Plan,
  type Reminder,
  type Settings,
  type SupplementMode,
} from './src/domain/records';
import {
  pendingSupplement,
  readSupplementLink,
  supplementRingsOnDevice,
  supplementTime,
  supplementTitle,
  type SupplementDevice,
  type SupplementReminder,
} from './src/domain/supplement';
import {
  isUnplannedChecklistRecommendation,
  type ChecklistTemplate,
  moveChecklistDates,
} from './src/domain/child-checklist';
import { mergeMatchingFamilyDays, withFamilySettings } from './src/domain/family-sync';
import {
  familyNetworkDiagnosticsEnabled,
  readFamilyInvitationLink,
  setFamilyNetworkDiagnosticsEnabled,
} from './src/storage/family-peer';
import {
  dateRangeLabel,
  eventInDateRange,
  type DateRange,
} from './src/domain/date-range';
import { BabyChoice } from './src/features/baby-choice';
import { ChildChecklist } from './src/features/child-checklist';
import {
  BabyGroupForm,
  BabyGroupRows,
  ScopeChip,
  togetherLabel,
} from './src/features/baby-groups';
import {
  BabyForm,
  EventForm,
  GroupMeasurementForm,
  MeasurementForm,
  PlanForm,
  toDraft,
  type Draft,
} from './src/features/forms';
import { FamilyBabyEditor, FamilyGroupForm, MemberFamilySettings } from './src/features/family-group';
import { FamilyMembers, FamilyTag, JoinedFamily } from './src/features/family-members';
import { FamilyNetworkLogSheet } from './src/features/family-network-log';
import { FamilyInvitePanel, JoinFamilyForm } from './src/features/family-invitation';
import { FamilyDayReview } from './src/features/family-day-review';
import {
  useFamilySync,
  type FamilySaveSource,
} from './src/features/use-family-sync';
import { GrowthView } from './src/features/growth';
import { GroupCareOverview, GroupSleepBanner } from './src/features/group-home';
import {
  BabyProfiles,
  BabyProfileMenu,
  HomeHeader,
  LiveSleepBanner,
  QuickRecords,
  TodayCareOverview,
} from './src/features/home';
import { MeView } from './src/features/me';
import { VersionInfoDialog } from './src/features/version-info';
import {
  NightCareOverview,
  NightGlow,
  NightReminderStrip,
  nightSleepTheme,
} from './src/features/night-sleep';
import {
  isMilkKind,
  MilkAmountForm,
  MilkRecords,
  MilkSlots,
  type MilkKind,
} from './src/features/milk-records';
import { dateHeading, RecordRow } from './src/features/overview';
import { QuickDiaperGrid, QuickFeedForm } from './src/features/quick-feed';
import {
  groupReminders,
  ReminderDetails,
  ReminderForm,
  ReminderList,
  TodayReminders,
} from './src/features/reminders';
import {
  Statistics,
  type StatisticsSelection,
} from './src/features/statistics';
import { DateCalendar } from './src/features/date-calendar';
import { SupplementReminderForm, SupplementReminderRow } from './src/features/supplement-reminder';
import { TimeRange } from './src/features/time-range';
import { Timeline, WeekStrip } from './src/features/timeline';
import {
  clearData,
  exportBackup,
  persist,
  previewBackup,
  readData,
  readLicenses,
  restoreBackup,
  openSupplementAlarmSettings,
  openSupplementFullScreenSettings,
  setSupplementEnabled,
  stopSupplementAlarm,
  supplementDevice,
} from './src/storage/local';
import {
  Button,
  Card,
  darkTheme,
  Field,
  layout,
  lightTheme,
  pandaBambooTheme,
  Sheet,
  Theme,
  Words,
} from './src/ui/components';
import {
  createDaylightGlassTheme,
  DaylightBackdrop,
  GlassTint,
  glassStyles,
} from './src/ui/daylight-glass';
import {
  ChartGlyph,
  Glyph,
  HomeGlyph,
  ProfileGlyph,
  TimelineGlyph,
} from './src/ui/icons';
import { NoticeContext, NoticeDialog, useNoticeQueue } from './src/ui/notice';

type Tab = '首页' | '记录' | '洞察' | '我的';
type Page = Tab | '宝宝待办';
type InsightView = '统计' | '成长';
const tabs: Tab[] = ['首页', '记录', '洞察', '我的'];
const kindList = Object.keys(kinds) as Kind[];
const quickUndoDuration = 3500;
const daylightTheme = createDaylightGlassTheme(lightTheme);
const bambooGlassTheme = createDaylightGlassTheme(pandaBambooTheme);
const recommendationColors = {
  light: {
    background: '#FBE4DD',
    border: '#EAC4B9',
    selected: '#C46854',
    ink: '#9C4434',
  },
  dark: {
    background: '#51332E',
    border: '#82544A',
    selected: '#D39180',
    ink: '#F4C0B3',
  },
};
const recordPeriods = { day: '今天', week: '近 7 天', month: '近一月' } as const;
type RecordPeriod = keyof typeof recordPeriods;
type HeaderMenu = {
  kind: 'baby' | 'insightBaby';
  left: number;
  top: number;
  width: number;
  maxHeight: number;
};
type Target = {
  date: string;
  category?: Category;
  slot?: number;
  hoursLeft?: number[];
  members?: Baby[];
};
type Editor = {
  event: CareEvent;
  existing: boolean;
  resumable: boolean;
  draft: Draft;
  slot?: number;
  hoursLeft?: number[];
  showDetails?: boolean;
  members?: Baby[];
  returnBatch?: string[];
};
type Dialog =
  | { type: 'baby'; initial?: Baby }
  | { type: 'babyManager' }
  | { type: 'babyPicker' }
  | { type: 'babyGroupManager' }
  | { type: 'babyGroup'; initial?: BabyGroup }
  | { type: 'familyGroup'; page?: 'create' | 'invite' | 'shareInvite' | 'review' | 'settings'; reviewHistory?: boolean; addingBaby?: boolean }
  | { type: 'joinFamily'; invitationCode?: string }
  | { type: 'batchEdit'; ids: string[] }
  | { type: 'quickFeed'; date: string; members?: Baby[]; supplementId?: string; supplementToken?: string; babyId?: string; editSupplement?: boolean }
  | { type: 'supplement'; id: string; token: string }
  | { type: 'milkSlots'; target: Target & { slot: number }; kind: MilkKind }
  | { type: 'milkRecords'; date: string }
  | {
      type: 'milkAmount';
      event: CareEvent;
      returnDate?: string;
      returnBatch?: string[];
    }
  | { type: 'record'; target: Target; fromHomeOther?: boolean }
  | { type: 'diaper'; members?: Baby[] }
  | { type: 'measurement'; babyId: string; initial?: Measurement }
  | { type: 'groupMeasurement'; members: Baby[] }
  | { type: 'backup'; mode: 'export' | 'import' }
  | { type: 'dataManager' }
  | { type: 'versionInfo' }
  | { type: 'familyNetworkLog' }
  | { type: 'history'; entries: CareEvent[] }
  | { type: 'gap'; date: string; start: number; end: number }
  | { type: 'reminder'; initial?: Reminder; recommendation?: ChecklistTemplate }
  | { type: 'reminderDetail'; initial: Reminder }
  | { type: 'statisticsCalendar' }
  | { type: 'recordCalendar'; mode: 'view' | 'supplement' | 'add' }
  | { type: 'precision' }
  | { type: 'plansManager' }
  | { type: 'licenses'; text: string }
  | { type: 'plan'; initial?: Plan; members?: Baby[] };
type Flash = {
  text: string;
  undo?: () => void;
  edit?: () => void;
  group?: { milk?: number };
  reminderKey?: string;
};
type GroupSaveOptions = {
  after?: () => void;
  merge?: boolean;
  rememberFeedKind?: boolean;
  startSleep?: boolean;
};

function put<T extends { id: string }>(rows: T[], entry: T): T[] {
  return rows.some(row => row.id === entry.id)
    ? rows.map(row => (row.id === entry.id ? entry : row))
    : [...rows, entry];
}

function withEstimate(event: CareEvent, estimate: CareEvent | undefined) {
  return estimate
    ? {
        ...event,
        id: estimate.id,
        planId: estimate.planId,
        planDate: estimate.planDate,
        planAmount: estimate.planAmount,
      }
    : event;
}

function editorFor(event: CareEvent, target: Target): Editor {
  return {
    event,
    draft: toDraft(event),
    existing: false,
    resumable: !target.members,
    slot: target.slot,
    hoursLeft: target.hoursLeft,
    members: target.members,
  };
}

function App() {
  return (
    <SafeAreaProvider>
      <Workspace />
    </SafeAreaProvider>
  );
}

function Workspace() {
  const systemDark = useColorScheme() === 'dark';
  const notices = useNoticeQueue();
  const { showNotice } = notices;
  const [data, setData] = useState<Data>();
  const current = useRef<Data | undefined>(undefined);
  const queue = useRef(Promise.resolve());
  const familyDidSave = useRef<
    ReturnType<typeof useFamilySync>['didSave'] | undefined
  >(undefined);
  const readCurrent = useCallback(() => current.current ?? emptyData, []);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState<Page>('首页');
  const [insightView, setInsightView] = useState<InsightView>('统计');
  const [statisticsSelection, setStatisticsSelection] =
    useState<StatisticsSelection>({ days: 7, metric: 'milk' });
  const [insightBabyId, setInsightBabyId] = useState<string>();
  const [reminderBack, setReminderBack] = useState<Tab>('首页');
  const [reminderFilter, setReminderFilter] = useState<string>();
  const [reminderTab, setReminderTab] = useState<
    'pending' | 'completed' | 'recommendations'
  >('pending');
  const [reminderSelection, setReminderSelection] = useState<Set<string>>();
  const [savingReminders, setSavingReminders] = useState(false);
  const reminderSavePending = useRef(false);
  const [now, setNow] = useState(() => new Date());
  const [pickedDate, setPickedDate] = useState<string>();
  const [recordRange, setRecordRange] = useState<DateRange>();
  const timelineOffsets = useRef<Record<string, number>>({});
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [headerMenu, setHeaderMenu] = useState<HeaderMenu>();
  const workspace = useRef<React.ElementRef<typeof SafeAreaView>>(null);
  const [recordPeriod, setRecordPeriod] = useState<RecordPeriod>('day');
  const [dialog, setDialog] = useState<Dialog>();
  const [supplementFooter, setSupplementFooter] =
    useState<{ dialog: Dialog; content: ReactNode }>();
  const changeSupplementFooter = useCallback((content?: ReactNode) => {
    setSupplementFooter(current => {
      if (dialog?.type === 'quickFeed' && content) return { dialog, content };
      return current?.dialog === dialog ? undefined : current;
    });
  }, [dialog]);
  const [supplementPhone, setSupplementPhone] = useState<SupplementDevice>();
  const [supplementLink, setSupplementLink] = useState<ReturnType<typeof readSupplementLink>>();
  const changingSupplementPhone = useRef(false);
  const [diagnosticsEnabled, setDiagnosticsEnabled] = useState(false);
  const meScroll = useRef<ScrollView>(null);
  const revealFamilyLog = useRef(false);
  const versionTaps = useRef<{ count: number; lastTap: number; inDialog: boolean } | undefined>(undefined);
  const [editor, setEditor] = useState<Editor>();
  const drafts = useRef<Record<string, Editor>>({});
  const lastLightAppearance = useRef<Appearance>('system');
  const [flash, setFlash] = useState<Flash>();
  const flashTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const sleepActionPending = useRef(false);
  const lastSleepTap = useRef(Number.NEGATIVE_INFINITY);
  const sleepStarts = useRef(new Map<string, number>());
  const pendingGroupRecords = useRef(new Set<string>());
  const lastGroupDiaper = useRef<{ key: string; time: number } | undefined>(
    undefined,
  );
  const [password, setPassword] = useState('');
  const [pendingBackup, setPendingBackup] = useState(false);

  const statisticsDayOpen =
    tab === '洞察' && insightView === '统计' && !!statisticsSelection.picked;
  const showTabBar =
    tabs.some(item => item === tab) &&
    !statisticsDayOpen &&
    !dialog &&
    !editor &&
    !notices.active;

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (headerMenu) {
        setHeaderMenu(undefined);
        return true;
      }
      if (tab === '宝宝待办') {
        if (reminderSelection) {
          if (!reminderSavePending.current) setReminderSelection(undefined);
        } else {
          setTab(reminderBack);
        }
        return true;
      }
      if (statisticsDayOpen) {
        setStatisticsSelection(value => ({ ...value, picked: undefined }));
        return true;
      }
      return false;
    });
    return () => back.remove();
  }, [tab, reminderBack, reminderSelection, headerMenu, statisticsDayOpen]);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const stored = await readData();
      const value = mergeMatchingFamilyDays(stored);
      await persist(stored, value);
      current.current = value;
      setData(value);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    load();
    const refreshSupplementPhone = () => supplementDevice().then(device => {
      if (mounted) setSupplementPhone(device);
    }).catch(() => {});
    refreshSupplementPhone();
    const interval = setInterval(() => setNow(new Date()), 15000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        setNow(new Date());
        refreshSupplementPhone();
      }
    });
    const focus = AppState.addEventListener('focus', refreshSupplementPhone);
    return () => {
      mounted = false;
      clearInterval(interval);
      clearTimeout(flashTimeout.current);
      sub.remove();
      focus.remove();
    };
  }, [load]);

  const notify = useCallback(
    (
      text: string,
      undo?: () => void,
      edit?: () => void,
      duration = 3000,
      group?: Flash['group'],
      reminderKey?: string,
    ) => {
      clearTimeout(flashTimeout.current);
      setFlash({ text, undo, edit, group, reminderKey });
      flashTimeout.current = setTimeout(() => setFlash(undefined), duration);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    familyNetworkDiagnosticsEnabled().then(enabled => {
      if (active) setDiagnosticsEnabled(enabled);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const changeFamilyDiagnostics = async (enabled: boolean) => {
    await setFamilyNetworkDiagnosticsEnabled(enabled);
    revealFamilyLog.current = enabled;
    setDiagnosticsEnabled(enabled);
  };

  const tapVersionNumber = async (inDialog: boolean) => {
    if (diagnosticsEnabled && !inDialog) return;
    const now = Date.now();
    const previous = versionTaps.current;
    const count = previous?.inDialog === inDialog && now - previous.lastTap <= 1200
      ? previous.count + 1
      : 1;
    if (count < 3) {
      versionTaps.current = { count, lastTap: now, inDialog };
      return;
    }
    versionTaps.current = undefined;
    try {
      if (!diagnosticsEnabled) await changeFamilyDiagnostics(true);
      if (inDialog) {
        setDialog(active => active?.type === 'versionInfo' ? undefined : active);
        requestAnimationFrame(() => meScroll.current?.scrollToEnd({ animated: true }));
      }
    } catch {
      notify('无法开启家庭网络日志，请重试');
    }
  };

  const commit = useCallback(
    (
      update: (state: Data) => Data | Promise<Data>,
      after?: () => void,
      source?: FamilySaveSource,
    ) => {
      queue.current = queue.current
        .then(async () => {
          const previous = current.current;
          if (!previous) {
            return;
          }
          const updated = await update(previous);
          const familyRecordsChanged = updated.events !== previous.events ||
            updated.reminders !== previous.reminders ||
            updated.measurements !== previous.measurements ||
            updated.settings[0]?.familyGroup?.babyIds !== previous.settings[0]?.familyGroup?.babyIds;
          const value = familyRecordsChanged ? mergeMatchingFamilyDays(updated) : updated;
          await persist(previous, value);
          current.current = value;
          setData(value);
          familyDidSave.current?.(previous, value, source);
          after?.();
        })
        .catch(() => notify('这次记录未保存，请重试'));
      return queue.current;
    },
    [notify],
  );

  useEffect(() => {
    if (current.current?.plans.length) {
      commit(state => {
        const generated = planEntries(
          state.plans.filter(plan => {
            const profile = state.babies.find(
              entry => entry.id === plan.babyId,
            );
            return (
              !!profile && kindAvailable(plan.kind, profile.birth, dateKey(now))
            );
          }),
          state.events,
          dateKey(now),
          now,
        );
        return generated.length
          ? { ...state, events: [...state.events, ...generated] }
          : state;
      });
    }
  }, [commit, now, data?.plans, data?.babies]);

  const state = data ?? emptyData;
  const settings = state.settings[0] ?? defaultSettings;
  const familySync = useFamilySync(settings, commit, readCurrent);
  useEffect(() => {
    familyDidSave.current = familySync.didSave;
    return () => {
      familyDidSave.current = undefined;
    };
  }, [familySync.didSave]);
  const guestFamily = settings.familyGuest;
  const openJoinFamily = () => {
    familySync.clearError();
    setDialog({ type: 'joinFamily' });
  };
  useEffect(() => {
    let active = true;
    const openInvitation = (url: string | null) => {
      if (!active) return;
      const supplement = readSupplementLink(url);
      if (supplement) {
        setSupplementLink(supplement);
        return;
      }
      const invitationCode = url && readFamilyInvitationLink(url);
      if (invitationCode) {
        setDialog({ type: 'joinFamily', invitationCode });
      }
    };
    const subscription = Linking.addEventListener('url', ({ url }) => openInvitation(url));
    Promise.resolve(Linking.getInitialURL()).then(openInvitation).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  const appearance: Appearance = settings.appearance ?? 'system';
  const pandaBamboo = appearance === 'pandaBamboo';
  const dark = appearance === 'dark' || (appearance === 'system' && systemDark);
  const theme = pandaBamboo ? pandaBambooTheme : dark ? darkTheme : lightTheme;
  if (!dark) {
    lastLightAppearance.current = appearance;
  }

  const baby =
    state.babies.find(item => item.id === settings.active) ?? state.babies[0];
  const insightBaby =
    state.babies.find(item => item.id === insightBabyId) ?? baby;
  const measurementBaby =
    dialog?.type === 'measurement'
      ? state.babies.find(item => item.id === dialog.babyId)
      : undefined;
  const groups = useMemo(
    () =>
      (settings.babyGroups ?? []).filter(
        group => groupMembers(group, state.babies).length >= 2,
      ),
    [settings.babyGroups, state.babies],
  );
  const activeGroup = groups.find(group => group.id === settings.activeGroup);
  const members = useMemo(
    () => (activeGroup ? groupMembers(activeGroup, state.babies) : undefined),
    [activeGroup, state.babies],
  );
  const activeGroupName =
    activeGroup && members ? groupName(activeGroup, members) : undefined;
  const today = dateKey(now);
  const date = pickedDate ?? today;
  const isRecordDay = recordPeriod === 'day' && !recordRange;
  const timelineRange = recordRange ?? {
    start: isRecordDay
      ? date
      : offsetDate(today, recordPeriod === 'week' ? -6 : -29),
    end: isRecordDay ? date : today,
  };
  const events = useMemo(
    () =>
      newest(state.events.filter(item => item.babyId === baby?.id && !item.deleted)),
    [state.events, baby?.id],
  );
  const measurements = useMemo(
    () => newest(state.measurements.filter(item => item.babyId === baby?.id)),
    [state.measurements, baby?.id],
  );
  const insightEvents = useMemo(
    () =>
      insightBaby?.id === baby?.id
        ? events
        : state.events.filter(
            item => item.babyId === insightBaby?.id && !item.deleted,
          ),
    [baby?.id, events, insightBaby?.id, state.events],
  );
  const insightMeasurements = useMemo(
    () =>
      insightBaby?.id === baby?.id
        ? measurements
        : newest(
            state.measurements.filter(item => item.babyId === insightBaby?.id),
          ),
    [baby?.id, insightBaby?.id, measurements, state.measurements],
  );
  const timelineEvents = useMemo(() => {
    if (!members) return events;
    const memberIds = new Set(members.map(member => member.id));
    return newest(
      state.events.filter(item => !item.deleted && memberIds.has(item.babyId)),
    );
  }, [events, members, state.events]);
  const timelineScope = `${activeGroup?.id ?? baby?.id}:${timelineRange.start}:${timelineRange.end}:${filter}`;
  const timelineOffset = useMemo(
    () => ({
      x: 0,
      y: tab === '记录' ? timelineOffsets.current[timelineScope] ?? 0 : 0,
    }),
    [tab, timelineScope],
  );
  const recentDraft = baby && drafts.current[baby.id];
  const careStatus = useMemo(() => lastCareStatus(events, now), [events, now]);
  const running = careStatus.running;
  const todayStats = useMemo(() => summarize(events, today), [events, today]);
  const groupCare = useMemo(
    () =>
      members?.map(member => {
        const memberEvents = timelineEvents.filter(
          item => item.babyId === member.id,
        );
        return {
          baby: member,
          stats: summarize(memberEvents, today),
          status: lastCareStatus(memberEvents, now),
        };
      }),
    [members, now, timelineEvents, today],
  );
  const groupSleeping = !!groupCare?.some(member => member.status.running);
  const nightSleep =
    dark && tab === '首页' && (groupCare ? groupSleeping : !!running);
  const glassRoot = !!baby && !dark && tab !== '宝宝待办';
  const glassTheme = pandaBamboo ? bambooGlassTheme : daylightTheme;
  const recommendationColor = recommendationColors[dark ? 'dark' : 'light'];
  const screenTheme = nightSleep
    ? nightSleepTheme
    : glassRoot
    ? glassTheme
    : theme;
  const visible = useMemo(
    () =>
      filter === 'all'
        ? timelineEvents
        : timelineEvents.filter(item => kinds[item.kind].category === filter),
    [filter, timelineEvents],
  );
  const { start: timelineStart, end: timelineEnd } = timelineRange;
  const dayScopedEvents = useMemo(
    () => {
      const range = { start: timelineStart, end: timelineEnd };
      return timelineEvents.filter(item => eventInDateRange(item, range));
    },
    [timelineEvents, timelineStart, timelineEnd],
  );
  const babyNames = new Map(
    state.babies.map(profile => [profile.id, babyName(profile)]),
  );
  const supplements = state.reminders.filter(pendingSupplement);
  const dialogSupplement = dialog?.type === 'supplement'
    ? supplements.find(item => item.id === dialog.id && item.supplement.token === dialog.token)
    : dialog?.type === 'quickFeed' && dialog.supplementId
    ? supplements.find(item => item.id === dialog.supplementId && item.supplement.token === dialog.supplementToken)
    : undefined;
  const quickFeedBaby = dialog?.type === 'quickFeed' && dialog.babyId
    ? state.babies.find(profile => profile.id === dialog.babyId)
    : baby;
  const activeSupplement = supplements.find(item => item.babyId === quickFeedBaby?.id);
  const feedingSupplement = dialog?.type === 'quickFeed' && dialog.supplementId ? dialogSupplement : activeSupplement;
  const supplementBabyIds = new Set(members?.map(member => member.id) ?? [baby?.id]);
  const homeSupplement = supplements
    .filter(item => supplementBabyIds.has(item.babyId))
    .sort((a, b) => {
      const aDue = a.supplement.at <= now.getTime();
      const bDue = b.supplement.at <= now.getTime();
      return Number(aDue) - Number(bDue) ||
        (aDue ? b.supplement.at - a.supplement.at : a.supplement.at - b.supplement.at);
    })[0];
  const supplementEnabled = supplementRingsOnDevice(supplementPhone, homeSupplement);
  const sortedReminders = state.reminders
    .filter(
      item =>
        !item.supplement && babyNames.has(item.babyId) && !isUnplannedChecklistRecommendation(item),
    )
    .sort(
      (first, second) =>
        (first.date ?? '').localeCompare(second.date ?? '') ||
        (first.minute ?? -1) - (second.minute ?? -1),
    );
  const reminderGroups = groupReminders(
    sortedReminders.filter(item => item.babyId === baby?.id),
    today,
  );
  const familyReminders = groupReminders(sortedReminders, today);
  const homeReminderGroups = members
    ? groupReminders(
        sortedReminders.filter(item =>
          members.some(member => member.id === item.babyId),
        ),
        today,
      )
    : familyReminders;
  const dueReminderCount =
    reminderGroups.overdue.length + reminderGroups.today.length;
  const familyReminderCount =
    homeReminderGroups.overdue.length + homeReminderGroups.today.length;
  const reminderProfiles = state.babies;
  const reminderBabies = new Map(
    reminderProfiles.map(profile => [profile.id, profile]),
  );
  const assignmentsByBatch = new Map<string, Reminder[]>();
  for (const item of sortedReminders) {
    if (!item.batchId) continue;
    const assignments = assignmentsByBatch.get(item.batchId);
    if (assignments) assignments.push(item);
    else assignmentsByBatch.set(item.batchId, [item]);
  }
  const filteredReminderGroups = reminderFilter
    ? groupReminders(
        sortedReminders.filter(item => item.babyId === reminderFilter),
        today,
      )
    : familyReminders;
  const pendingReminderEntries = [
    ...filteredReminderGroups.overdue,
    ...filteredReminderGroups.today,
    ...filteredReminderGroups.upcoming,
    ...filteredReminderGroups.unscheduled,
  ];
  const restoringReminders = reminderTab === 'completed';
  const reminderEntries = restoringReminders
    ? filteredReminderGroups.completed
    : pendingReminderEntries;
  const selectableReminders = reminderEntries.flatMap(entry =>
    entry.assignments.filter(item => !!item.completed === restoringReminders),
  );
  const selectedReminders = selectableReminders.filter(item =>
    reminderSelection?.has(item.id),
  );
  const selectedTaskCount = new Set(
    selectedReminders.map(item => item.batchId ?? item.id),
  ).size;
  const selectedOwnerCounts = new Map<string, number>();
  const affectedBySelection = new Map<string, Reminder>();
  for (const item of selectedReminders) {
    const affected =
      item.completionMode === 'shared' && item.batchId
        ? assignmentsByBatch.get(item.batchId) ?? [item]
        : [item];
    for (const assignment of affected) {
      if (!!assignment.completed === restoringReminders)
        affectedBySelection.set(assignment.id, assignment);
    }
  }
  for (const item of affectedBySelection.values()) {
    selectedOwnerCounts.set(
      item.babyId,
      (selectedOwnerCounts.get(item.babyId) ?? 0) + 1,
    );
  }
  const detailTarget =
    dialog?.type === 'reminderDetail' ? dialog.initial : undefined;
  const detailAssignments = detailTarget
    ? detailTarget.batchId
      ? assignmentsByBatch.get(detailTarget.batchId) ?? []
      : sortedReminders.filter(item => item.id === detailTarget.id)
    : [];
  const detailReminder =
    detailAssignments.find(item => !item.completed) ?? detailAssignments[0];
  const editingReminder =
    dialog?.type === 'reminder' ? dialog.initial : undefined;
  const reminderOwnerIds = editingReminder
    ? sortedReminders
        .filter(item =>
          editingReminder.batchId
            ? item.batchId === editingReminder.batchId
            : item.id === editingReminder.id,
        )
        .map(item => item.babyId)
    : reminderFilter
    ? [reminderFilter]
    : reminderBack === '首页' && members
    ? members.map(member => member.id)
    : baby
    ? [baby.id]
    : [];
  const plans = state.plans.filter(
    item =>
      !item.until &&
      (members
        ? members.some(member => member.id === item.babyId)
        : item.babyId === baby?.id),
  );
  const recent = [
    ...new Set(
      events.flatMap(item =>
        item.kind === 'other' && item.title ? [item.title] : [],
      ),
    ),
  ].slice(0, 5);
  const lastMilkEvent = events.find(
    item =>
      item.source === 'actual' &&
      (item.kind === 'formula' || item.kind === 'bottle') &&
      item.amount !== undefined,
  );
  const timedTarget = (category?: Category): Target => ({
    date: dateKey(),
    category,
    members,
  });

  const changeSettings = (next: Partial<typeof settings>) => {
    if (
      (next.active !== undefined && next.active !== baby?.id) ||
      ('activeGroup' in next && next.activeGroup !== activeGroup?.id)
    ) {
      setFlash(undefined);
    }
    return commit(value => ({
      ...value,
      settings: [{ ...defaultSettings, ...value.settings[0], ...next }],
    }));
  };
  const selectBaby = (id: string) =>
    changeSettings({ active: id, activeGroup: undefined });
  const selectGroup = (id: string) => changeSettings({ activeGroup: id });

  const supplementPermission = async (mode: SupplementMode) => {
    const device = await supplementDevice();
    if (!device) return false;
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    const granted = device.notifications || (Platform.OS === 'android' &&
      Number(Platform.Version) >= 33 &&
      await PermissionsAndroid.request(permission) === PermissionsAndroid.RESULTS.GRANTED);
    if (!granted) {
      showNotice('开启系统通知', '允许通知后可在这台手机收到补奶提醒。', [
        { text: '取消', style: 'cancel' },
        { text: '去设置', onPress: () => Linking.openSettings().catch(() => notify('无法打开系统设置')) },
      ]);
      return false;
    }
    if (mode === 'alarm' && !device.exactAlarms) {
      showNotice('允许设置闹钟', '开启系统的「闹钟和提醒」权限后，返回保存补奶闹钟。', [
        { text: '取消', style: 'cancel' },
        { text: '去设置', onPress: () => openSupplementAlarmSettings().catch(() => notify('无法打开闹钟设置')) },
      ]);
      return false;
    }
    return true;
  };

  const toggleSupplementPhone = async (enabled: boolean) => {
    if (changingSupplementPhone.current) return;
    changingSupplementPhone.current = true;
    try {
      if (enabled) {
        const mode = supplements.some(item => item.supplement.at > Date.now() && item.supplement.mode === 'alarm')
          ? 'alarm' : 'notification';
        if (!await supplementPermission(mode)) return;
      }
      const updated = await setSupplementEnabled(enabled);
      if (updated) setSupplementPhone(updated);
    } catch {
      notify('本机提醒设置未保存，请重试');
    } finally {
      changingSupplementPhone.current = false;
    }
  };

  const saveSupplement = async (
    profile: Baby,
    at: number,
    mode: SupplementMode,
    existing: SupplementReminder | undefined,
    amount: number | undefined,
    event: CareEvent | undefined,
  ) => {
    if (!supplementPhone || (!existing && !event) || at <= Date.now()) return false;
    if (supplementRingsOnDevice(supplementPhone, existing) && !await supplementPermission(mode)) return false;
    let saved = false;
    let changed = false;
    await commit(value => {
      const id = existing?.id ?? `supplement-${profile.id}`;
      const currentReminder = value.reminders.find(item => item.id === id);
      const baby = value.babies.find(item => item.id === profile.id);
      if (!baby || (event && !kindAvailable(event.kind, baby.birth, event.date))) return value;
      if (existing && (!currentReminder || !pendingSupplement(currentReminder) ||
        currentReminder.supplement.token !== existing.supplement.token)) return value;
      if (!existing && currentReminder && pendingSupplement(currentReminder)) return value;
      const feed = event ? withEstimate(event, mergeEstimate(event, value.events)) : undefined;
      const reminder: SupplementReminder = {
        id,
        babyId: profile.id,
        title: supplementTitle,
        supplement: {
          at,
          mode,
          token: newId(),
          feedId: existing ? existing.supplement.feedId : feed?.id,
          expectedAmount: existing ? amount : undefined,
          deviceId: existing?.supplement.deviceId ?? supplementPhone.deviceId,
        },
      };
      changed = true;
      return {
        ...value,
        events: feed ? put(value.events, feed) : value.events,
        reminders: put(value.reminders, reminder),
        settings: [{
          ...defaultSettings,
          ...value.settings[0],
          ...(feed && { lastFeedKind: feed.kind }),
          supplementMode: mode,
        }],
      };
    }, () => {
      if (!changed) return;
      saved = true;
      setNow(new Date());
      setDialog(active => active === dialog ? undefined : active);
      notify(`${event ? '已记录喂养 · ' : ''}已设 ${supplementTime(at)} 补奶提醒`);
    });
    return saved;
  };

  const finishSupplement = useCallback(async (reminder: SupplementReminder, completed: boolean) => {
    let saved = false;
    let changed = false;
    await commit(value => {
      const latest = value.reminders.find(item => item.id === reminder.id);
      if (!latest || !pendingSupplement(latest) || latest.supplement.token !== reminder.supplement.token) return value;
      changed = true;
      return {
        ...value,
        reminders: completed
          ? put(value.reminders, { ...latest, completed: true })
          : value.reminders.filter(item => item.id !== latest.id),
      };
    }, () => {
      saved = changed;
      if (saved) notify(
        completed
          ? '已补完'
          : reminder.supplement.at > Date.now()
          ? '已取消补奶提醒'
          : '已关闭补奶提醒',
      );
    });
    return saved;
  }, [commit, notify]);

  const openSupplement = (reminder: SupplementReminder) =>
    setDialog({ type: 'quickFeed', date: dateKey(), babyId: reminder.babyId, editSupplement: true });

  const snoozeSupplement = useCallback(async (reminder: SupplementReminder) => {
    let changed = false;
    await commit(value => {
      const latest = value.reminders.find(item => item.id === reminder.id);
      if (!latest || !pendingSupplement(latest) || latest.supplement.token !== reminder.supplement.token) return value;
      changed = true;
      return {
        ...value,
        reminders: put(value.reminders, {
          ...latest,
          supplement: { ...latest.supplement, at: Date.now() + 10 * 60000, token: newId() },
        }),
      };
    }, () => {
      if (changed) {
        setNow(new Date());
        setDialog(undefined);
        notify('补奶提醒已延后 10 分钟');
      }
    });
  }, [commit, notify]);

  useEffect(() => {
    if (!data || !supplementLink) return;
    setSupplementLink(undefined);
    const reminder = data.reminders.find(item => item.id === supplementLink.id);
    if (!reminder || !pendingSupplement(reminder) || reminder.supplement.token !== supplementLink.token) return;
    setEditor(undefined);
    setTab('首页');
    if (supplementLink.action === 'complete') {
      setDialog(undefined);
      finishSupplement(reminder, true);
    } else if (supplementLink.action === 'details') {
      setDialog({ type: 'quickFeed', date: dateKey(), babyId: reminder.babyId, editSupplement: true });
    } else {
      setDialog(supplementLink.action === 'alarm'
        ? { type: 'supplement', id: reminder.id, token: reminder.supplement.token }
        : { type: 'quickFeed', date: dateKey(), supplementId: reminder.id,
            supplementToken: reminder.supplement.token, babyId: reminder.babyId });
    }
  }, [data, finishSupplement, supplementLink]);

  useEffect(() => {
    const snoozes = supplementPhone?.snoozes;
    if (!data || !snoozes?.length) return;
    const pending = new Map(snoozes.filter(item => item.at > Date.now()).map(item => [item.id, item]));
    if (!data.reminders.some(item => pendingSupplement(item) &&
      pending.get(item.id)?.token === item.supplement.token)) return;
    commit(value => {
      const reminders = value.reminders.map(item => {
        const snoozed = pending.get(item.id);
        if (!snoozed || !pendingSupplement(item) || item.supplement.token !== snoozed.token) return item;
        return { ...item, supplement: { ...item.supplement, at: snoozed.at, token: newId() } };
      });
      return { ...value, reminders };
    }, () => supplementDevice().then(setSupplementPhone).catch(() => {}));
  }, [commit, data, supplementPhone?.snoozes]);

  useEffect(() => {
    if (dialog?.type === 'supplement' && !dialogSupplement) setDialog(undefined);
  }, [dialog, dialogSupplement]);

  const toggleNightMode = () => {
    if (dark) {
      const target =
        lastLightAppearance.current === 'system' && systemDark
          ? 'light'
          : lastLightAppearance.current;
      changeSettings({ appearance: target });
    } else {
      changeSettings({ appearance: 'dark' });
    }
  };

  const openBackup = (mode: 'export' | 'import') => {
    setPassword('');
    setDialog({ type: 'backup', mode });
  };
  const doBackup = async (mode: 'export' | 'import') => {
    if (pendingBackup || !password.trim()) {
      return;
    }
    const secret = password;
    Keyboard.dismiss();
    setPendingBackup(true);
    try {
      await queue.current;
      if (mode === 'export') {
        if (await exportBackup(secret)) {
          notify('已保存加密备份');
          setDialog(undefined);
        }
      } else {
        const preview = await previewBackup(secret);
        if (preview) {
          showNotice(
            '恢复备份',
            `${new Date(preview.createdAt).toLocaleString('zh-CN')}\n${
              preview.data.babies.length
            } 个宝宝 · ${
              preview.data.events.length
            } 条记录\n恢复后将替换本机数据。`,
            [
              { text: '取消', style: 'cancel' },
              {
                text: '恢复',
                style: 'destructive',
                onPress: () => {
                  queue.current = queue.current
                    .then(async () => {
                      const restored = preview.data;
                      await restoreBackup(restored);
                      current.current = restored;
                      setData(restored);
                      setInsightBabyId(undefined);
                      drafts.current = {};
                      setFlash(undefined);
                      setDialog(undefined);
                      setTab('首页');
                      notify('已恢复备份');
                    })
                    .catch(() => notify('恢复失败，请检查备份'));
                },
              },
            ],
          );
        }
      }
    } catch {
      showNotice('备份未完成', '请检查文件、密码和可用空间');
    } finally {
      setPendingBackup(false);
      setPassword('');
    }
  };

  function newEvent(kind: Kind, target: Target): CareEvent | undefined {
    const recipient = target.members?.[0] ?? baby;
    if (!recipient || !kindAllowed(kind, target)) {
      return;
    }
    const preferred = selectedPrecision(settings, kind);
    const precision =
      target.slot !== undefined && preferred !== 'day' ? 'hour' : preferred;
    const stamped =
      target.slot !== undefined
        ? target.slot * 60
        : target.date === dateKey()
        ? minuteOf()
        : undefined;
    return {
      id: newId(),
      babyId: recipient.id,
      kind,
      date: target.date,
      source: 'actual',
      precision,
      minute:
        stamped === undefined || precision === 'day'
          ? undefined
          : normalizeMinute(stamped, precision),
    };
  }

  function kindAllowed(kind: Kind, target: Target) {
    return target.members
      ? canRecordTogether(kind, target.members, target.date)
      : !!baby && kindAvailable(kind, baby.birth, target.date);
  }

  function saveEvent(
    event: CareEvent,
    {
      after,
      merge = false,
      rapid = false,
      rememberFeedKind = false,
      confirmation,
      supplement,
    }: {
      after?: () => void;
      merge?: boolean;
      rapid?: boolean;
      rememberFeedKind?: boolean;
      confirmation?: string;
      supplement?: SupplementReminder;
    } = {},
  ) {
    let savedEvent = event;
    let undo: (() => void) | undefined;
    let merged = false;
    let blocked = false;
    let supplementCompleted = false;
    return commit(
      value => {
        const previous = value.events.find(item => item.id === event.id);
        if (
          event.kind === 'sleep' &&
          event.running &&
          value.events.some(
            item =>
              item.babyId === event.babyId &&
              item.kind === 'sleep' &&
              item.running &&
              !item.deleted &&
              item.id !== event.id,
          )
        ) {
          blocked = true;
          return value;
        }
        const estimate =
          !previous && merge ? mergeEstimate(event, value.events) : undefined;
        merged = !!estimate;
        const candidate = supplement && value.reminders.find(item => item.id === supplement.id);
        const linkedReminder = candidate && pendingSupplement(candidate) &&
          candidate.babyId === event.babyId && candidate.supplement.token === supplement?.supplement.token
          ? candidate : undefined;
        const saved = withEstimate(linkedReminder ? {
          ...event,
          supplement: { feedId: linkedReminder.supplement.feedId },
        } : event, estimate);
        supplementCompleted = !!linkedReminder;
        savedEvent = saved;
        undo = () =>
          commit(
            latest => {
              const original = previous ?? estimate;
              const restored = original
                ? put(latest.events, original)
                : latest.events.filter(item => item.id !== saved.id);
              const completed = linkedReminder && latest.reminders.find(item => item.id === linkedReminder.id);
              return {
                ...latest,
                events: estimate ? put(restored, event) : restored,
                reminders: linkedReminder && completed?.completed &&
                  completed.supplement?.token === linkedReminder.supplement.token
                  ? put(latest.reminders, linkedReminder) : latest.reminders,
              };
            },
            () => notify('已撤销'),
          );
        return {
          ...value,
          events: put(value.events, saved),
          reminders: linkedReminder
            ? put(value.reminders, { ...linkedReminder, completed: true }) : value.reminders,
          settings: rememberFeedKind
            ? [
                {
                  ...defaultSettings,
                  ...value.settings[0],
                  lastFeedKind: event.kind,
                },
              ]
            : value.settings,
        };
      },
      () => {
        if (blocked) {
          notify('这个宝宝已有一段睡眠正在计时');
          return;
        }
        after?.();
        const milk =
          rapid && (event.kind === 'formula' || event.kind === 'bottle');
        const milkLabel = event.kind === 'formula' ? '配方奶' : '瓶装母乳';
        const label = milk
          ? `${milkLabel} ${
              event.amount === undefined ? '· 奶量未记' : `${event.amount} mL`
            }`
          : rapid && event.kind === 'diaper' && event.diaper
          ? diapers[event.diaper]
          : rapid && event.kind === 'sleep'
          ? event.running
            ? '睡着了'
            : '醒了'
          : undefined;
        const text = confirmation ?? (merged ? '已合并本次照护记录' : '已记录');
        if (rapid && (event.kind === 'sleep' || event.kind === 'diaper')) {
          NativeModules.GrowLocalData?.confirmCareRecord?.();
        }
        notify(
          [text, label, supplementCompleted ? '补奶提醒已取消' : undefined].filter(Boolean).join(' · '),
          undo,
          milk ? () => openRecord(savedEvent) : undefined,
          rapid && !merged ? quickUndoDuration : 3000,
        );
      },
    );
  }

  async function saveFeedingEvent(event: CareEvent, rememberKind: boolean, supplement?: SupplementReminder) {
    let saved = false;
    await saveEvent(event, {
      merge: rememberKind && !supplement,
      rapid: rememberKind,
      rememberFeedKind: rememberKind,
      confirmation: rememberKind ? undefined : '已更新奶量',
      supplement,
      after: () => {
        saved = true;
        setDialog(active => {
          if (active !== dialog) return active;
          return dialog?.type === 'milkAmount' && dialog.returnBatch
            ? { type: 'batchEdit', ids: dialog.returnBatch }
            : undefined;
        });
      },
    });
    return saved;
  }

  async function saveGroupEvents(
    entries: CareEvent[],
    key: string,
    {
      after,
      merge = false,
      rememberFeedKind = false,
      startSleep = false,
    }: GroupSaveOptions = {},
  ) {
    if (!entries.length || pendingGroupRecords.current.has(key)) return false;
    pendingGroupRecords.current.add(key);
    const changes = new Map<
      string,
      { entry: CareEvent; original?: CareEvent }
    >();
    const batchId = newId();
    let saved = false;
    let issue: string | undefined;
    try {
      await commit(
        value => {
          const profiles = new Map(
            value.babies.map(profile => [profile.id, profile]),
          );
          const invalid = entries.find(entry => {
            const owner = profiles.get(entry.babyId);
            return (
              !owner || !canRecordTogether(entry.kind, [owner], entry.date)
            );
          });
          if (invalid) {
            const owner = profiles.get(invalid.babyId);
            issue = owner
              ? `${babyName(owner)} 无法记录此日期或项目，请调整后重试`
              : '分组成员已变化，请重新打开记录';
            return value;
          }
          let nextEvents = value.events;
          for (const entry of entries) {
            if (
              startSleep &&
              nextEvents.some(
                item =>
                  !item.deleted &&
                  item.babyId === entry.babyId &&
                  item.kind === 'sleep' &&
                  item.running,
              )
            )
              continue;
            const original = merge
              ? mergeEstimate(entry, nextEvents)
              : undefined;
            const next = withEstimate({ ...entry, batchId }, original);
            changes.set(next.id, { entry: next, original });
            nextEvents = put(nextEvents, next);
          }
          if (!changes.size) {
            issue = '组内宝宝都已在睡眠计时中';
            return value;
          }
          return {
            ...value,
            events: nextEvents,
            settings: rememberFeedKind
              ? [
                  {
                    ...defaultSettings,
                    ...value.settings[0],
                    lastFeedKind: entries[0].kind,
                  },
                ]
              : value.settings,
          };
        },
        () => {
          if (issue) {
            notify(issue);
            return;
          }
          saved = true;
          after?.();
          const updated = [...changes.values()].map(({ entry }) => entry);
          const count = new Set(updated.map(entry => entry.babyId)).size;
          const first = updated[0];
          const sameMilk =
            isMilkKind(first.kind) &&
            first.date === dateKey() &&
            first.amount !== undefined &&
            count === updated.length &&
            updated.every(entry => entry.amount === first.amount)
              ? first.amount
              : undefined;
          const text = startSleep
            ? `已开始 ${count} 位睡眠计时`
            : `已${togetherLabel(count)} · ${
                sameMilk !== undefined
                  ? `各 ${sameMilk} mL`
                  : updated.length > count
                  ? `${updated.length} 笔记录`
                  : eventTitle(first)
              }`;
          if (startSleep || first.kind === 'diaper') {
            NativeModules.GrowLocalData?.confirmCareRecord?.();
          }
          notify(
            text,
            () =>
              commit(
                value => ({
                  ...value,
                  events: value.events.flatMap(entry => {
                    const changed = changes.get(entry.id);
                    if (changed?.entry !== entry) return [entry];
                    return changed.original ? [changed.original] : [];
                  }),
                }),
                () => notify('已撤销本次同记'),
              ),
            startSleep
              ? undefined
              : () =>
                  setDialog({
                    type: 'batchEdit',
                    ids: updated.map(entry => entry.id),
                  }),
            8000,
            { milk: sameMilk },
          );
        },
      );
      return saved;
    } finally {
      pendingGroupRecords.current.delete(key);
    }
  }

  function saveGroupTemplates(
    templates: CareEvent[],
    recipients: Baby[],
    options?: GroupSaveOptions,
  ) {
    return saveGroupEvents(
      templates.flatMap(template =>
        recipients.map(profile => ({
          ...template,
          id: newId(),
          babyId: profile.id,
        })),
      ),
      templates.map(template => template.id).join(':'),
      options,
    );
  }

  const closeActiveDialog = () =>
    setDialog(active => (active === dialog ? undefined : active));

  async function saveSlots(entries: CareEvent[], after: () => void) {
    const [first] = entries;
    if (!first) {
      return false;
    }
    const milk = isMilkKind(first.kind);
    const changes = new Map<
      string,
      { entry: CareEvent; original?: CareEvent }
    >();
    let saved = false;
    await commit(
      value => {
        let nextEvents = value.events;
        for (const entry of entries) {
          const original = mergeEstimate(entry, nextEvents);
          const next = withEstimate(entry, original);
          changes.set(next.id, { entry: next, original });
          nextEvents = put(nextEvents, next);
        }
        return {
          ...value,
          events: nextEvents,
          settings: milk
            ? [
                {
                  ...defaultSettings,
                  ...value.settings[0],
                  lastFeedKind: first.kind,
                },
              ]
            : value.settings,
        };
      },
      () => {
        saved = true;
        after();
        notify(
          `已记录 ${entries.length} 笔${milk ? '喂养' : '自定义记录'}`,
          () =>
            commit(
              value => ({
                ...value,
                events: value.events.flatMap(entry => {
                  const changed = changes.get(entry.id);
                  if (changed?.entry !== entry) {
                    return [entry];
                  }
                  return changed.original ? [changed.original] : [];
                }),
              }),
              () => notify('已撤销'),
            ),
          milk && entries.length === 1
            ? () => openRecord([...changes.values()][0].entry)
            : undefined,
          quickUndoDuration,
        );
      },
    );
    return saved;
  }

  const saveMilkSlots = (entries: CareEvent[], recipients?: Baby[]) =>
    recipients
      ? saveGroupTemplates(entries, recipients, {
          after: closeActiveDialog,
          merge: true,
          rememberFeedKind: true,
        })
      : saveSlots(entries, closeActiveDialog);

  function openEvent(
    kind: Kind,
    target: Target,
    { showDetails = false }: { showDetails?: boolean } = {},
  ) {
    if (isMilkKind(kind) && target.slot !== undefined) {
      setDialog({
        type: 'milkSlots',
        kind,
        target: { ...target, slot: target.slot },
      });
      return;
    }
    const event = newEvent(kind, target);
    if (event) {
      setDialog(undefined);
      setEditor({ ...editorFor(event, target), showDetails });
    }
  }

  function closeEditor() {
    if (
      editor?.resumable &&
      JSON.stringify(editor.draft) !== JSON.stringify(toDraft(editor.event))
    ) {
      drafts.current[editor.event.babyId] = editor;
    } else if (
      editor &&
      drafts.current[editor.event.babyId]?.event.id === editor.event.id
    ) {
      delete drafts.current[editor.event.babyId];
    }
    setEditor(undefined);
    if (editor?.returnBatch)
      setDialog({ type: 'batchEdit', ids: editor.returnBatch });
  }

  const finishEditor = (form: Editor, next?: Editor) => {
    if (drafts.current[form.event.babyId]?.event.id === form.event.id) {
      delete drafts.current[form.event.babyId];
    }
    setEditor(currentForm => {
      if (currentForm?.event.id !== form.event.id) {
        return currentForm;
      }
      return next;
    });
  };

  function saveEditedEvent(form: Editor, event: CareEvent) {
    if (form.members && !form.existing) {
      const templates = [
        event,
        ...(form.hoursLeft ?? []).map(hour => ({
          ...event,
          id: newId(),
          minute: hour * 60,
          precision: 'hour' as const,
        })),
      ];
      return saveGroupTemplates(templates, form.members, {
        after: () => finishEditor(form),
        merge: true,
      });
    }
    const [slot, ...hoursLeft] = form.hoursLeft ?? [];
    const target: Target | undefined =
      slot !== undefined
        ? { date: form.event.date, slot, hoursLeft }
        : undefined;
    const next = target && newEvent(event.kind, target);
    saveEvent(event, {
      after: () => {
        finishEditor(
          form,
          next && target ? editorFor(next, target) : undefined,
        );
        if (form.returnBatch)
          setDialog({ type: 'batchEdit', ids: form.returnBatch });
      },
      merge: !form.existing,
    });
  }

  function openRecord(
    event: CareEvent,
    returnDate?: string,
    returnBatch?: string[],
  ) {
    if (isMilkKind(event.kind)) {
      setDialog({ type: 'milkAmount', event, returnDate, returnBatch });
      return;
    }
    if (returnBatch) setDialog(undefined);
    showFullRecord(event, false, undefined, returnBatch);
  }

  function showFullRecord(
    event: CareEvent,
    showDetails: boolean,
    amount?: string,
    returnBatch?: string[],
  ) {
    const draft = toDraft(event);
    setEditor({
      event,
      draft: { ...draft, amount: amount ?? draft.amount },
      existing: true,
      resumable: false,
      showDetails,
      returnBatch,
    });
  }

  function milkSlotDetails(kind: MilkKind, target: Target) {
    if (target.hoursLeft?.length || target.members) {
      return;
    }
    return (amount: string) => {
      const event = newEvent(kind, target);
      if (event) {
        const form = editorFor(event, target);
        setDialog(undefined);
        setEditor({
          ...form,
          draft: { ...form.draft, amount },
          showDetails: true,
        });
      }
    };
  }

  function deleteEvent(event: CareEvent) {
    commit(
      value => ({
        ...value,
        events: put(value.events, { ...event, deleted: true }),
      }),
      () => {
        setNow(new Date());
        setEditor(undefined);
        notify('已删除', () =>
          commit(
            value => ({
              ...value,
              events: put(value.events, event),
            }),
            () => {
              setNow(new Date());
              notify('已撤销');
            },
          ),
        );
      },
    );
  }

  function addPlan(event: CareEvent) {
    const owner = state.babies.find(profile => profile.id === event.babyId);
    if (
      !owner ||
      event.minute === undefined ||
      event.precision === 'day' ||
      !kindAvailable(event.kind, owner.birth, offsetDate(dateKey(), 1))
    ) {
      return;
    }
    const { babyId, kind, minute, precision, title, diaper, amount } = event;
    commit(
      value => {
        if (
          value.plans.some(
            item =>
              !item.until &&
              item.babyId === babyId &&
              item.kind === kind &&
              item.minute === minute &&
              item.precision === precision &&
              item.title === title,
          )
        ) {
          return value;
        }
        return {
          ...value,
          plans: [
            ...value.plans,
            {
              id: newId(),
              babyId,
              kind,
              minute,
              precision,
              title,
              diaper,
              amount,
              from: offsetDate(dateKey(), 1),
            },
          ],
        };
      },
      () => {
        setEditor(undefined);
        notify('已设为每日记录，从明天开始');
      },
    );
  }

  function selectReminderAssignments(ids: string[]) {
    setReminderSelection(previous => {
      if (!previous || reminderSavePending.current) return previous;
      const next = new Set(previous);
      const remove = ids.every(id => next.has(id));
      for (const id of ids) {
        if (remove) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  function changeReminderCompletion(
    assignments: Reminder[],
    completed: boolean,
    reminderKey?: string,
  ) {
    if (!assignments.length || reminderSavePending.current) return;
    reminderSavePending.current = true;
    setSavingReminders(true);
    const selectedIds = new Set(assignments.map(item => item.id));
    const previous = new Map<string, boolean>();
    const updatedTasks = new Set<string>();
    commit(
      value => {
        const sharedBatches = new Set(
          value.reminders.flatMap(item =>
            selectedIds.has(item.id) &&
            item.completionMode === 'shared' &&
            item.batchId
              ? [item.batchId]
              : [],
          ),
        );
        return {
          ...value,
          reminders: value.reminders.map(item => {
            const selected =
              selectedIds.has(item.id) ||
              (item.batchId && sharedBatches.has(item.batchId));
            if (!selected || !!item.completed === completed) return item;
            previous.set(item.id, !!item.completed);
            updatedTasks.add(item.batchId ?? item.id);
            return { ...item, completed };
          }),
        };
      },
      () => {
        if (!reminderKey) setReminderSelection(undefined);
        if (!updatedTasks.size) return;
        notify(
          completed
            ? `已确认完成 ${updatedTasks.size} 项待办`
            : `已移回 ${updatedTasks.size} 项待处理`,
          () =>
            commit(
              value => ({
                ...value,
                reminders: value.reminders.map(item =>
                  previous.has(item.id) && !!item.completed === completed
                    ? { ...item, completed: previous.get(item.id) }
                    : item,
                ),
              }),
              () =>
                notify(
                  '已撤销',
                  undefined,
                  undefined,
                  3000,
                  undefined,
                  reminderKey,
                ),
            ),
          undefined,
          quickUndoDuration,
          undefined,
          reminderKey,
        );
      },
    ).finally(() => {
      reminderSavePending.current = false;
      setSavingReminders(false);
    });
  }

  function confirmReminderSelection() {
    changeReminderCompletion(selectedReminders, !restoringReminders);
  }

  function recordDiaper(
    diaper: Diaper,
    after?: () => void,
    recipients = members,
  ) {
    const event = newEvent('diaper', { ...timedTarget(), members: recipients });
    if (event) {
      if (recipients) {
        const key = `diaper:${diaper}:${recipients
          .map(profile => profile.id)
          .join(',')}`;
        const time = Date.now();
        const previous = lastGroupDiaper.current;
        if (
          pendingGroupRecords.current.has(key) ||
          (previous?.key === key &&
            time >= previous.time &&
            time - previous.time < 600)
        )
          return;
        lastGroupDiaper.current = { key, time };
        saveGroupEvents(
          recipients.map(profile => ({
            ...event,
            id: newId(),
            babyId: profile.id,
            diaper,
          })),
          key,
          { after, merge: true },
        );
      } else {
        saveEvent({ ...event, diaper }, { after, merge: true, rapid: true });
      }
    }
  }

  async function startGroupSleep() {
    if (!members || sleepActionPending.current) return;
    const timestamp = new Date();
    const event = newEvent('sleep', { date: dateKey(timestamp), members });
    if (!event) return;
    sleepActionPending.current = true;
    try {
      await saveGroupTemplates(
        [
          {
            ...event,
            minute: minuteOf(timestamp),
            precision: 'minute',
            running: true,
          },
        ],
        members,
        { merge: true, startSleep: true },
      );
    } finally {
      sleepActionPending.current = false;
    }
  }

  async function wakeGroupMembers(requested: CareEvent[]) {
    if (sleepActionPending.current) return;
    sleepActionPending.current = true;
    const timestamp = new Date();
    const endDate = dateKey(timestamp);
    const endMinute = minuteOf(timestamp);
    const ids = new Set(requested.map(event => event.id));
    const changed = new Map<
      string,
      { previous: CareEvent; ended: CareEvent }
    >();
    try {
      await commit(
        value => {
          if (
            !value.events.some(
              event => ids.has(event.id) && event.running && !event.deleted,
            )
          )
            return value;
          return {
            ...value,
            events: value.events.map(event => {
              if (!ids.has(event.id) || !event.running || event.deleted)
                return event;
              const ended: CareEvent = {
                ...event,
                endDate,
                endMinute,
                endPrecision: 'minute',
                running: false,
              };
              changed.set(event.id, { previous: event, ended });
              return ended;
            }),
          };
        },
        () => {
          if (!changed.size) return;
          const endedRows = [...changed.values()].map(item => item.ended);
          endedRows.forEach(item => sleepStarts.current.delete(item.babyId));
          NativeModules.GrowLocalData?.confirmCareRecord?.();
          const label = endedRows
            .map(item => babyNames.get(item.babyId))
            .join('、');
          notify(
            `${label} 醒了`,
            () =>
              commit(
                value => ({
                  ...value,
                  events: value.events.map(event => {
                    const row = changed.get(event.id);
                    return row?.ended === event &&
                      !value.events.some(
                        other =>
                          other.babyId === event.babyId &&
                          other.kind === 'sleep' &&
                          other.running &&
                          !other.deleted,
                      )
                      ? row.previous
                      : event;
                  }),
                }),
                () => notify('已恢复睡眠计时'),
              ),
            undefined,
            quickUndoDuration,
          );
        },
      );
    } finally {
      sleepActionPending.current = false;
    }
  }

  async function sleepAction() {
    const timestamp = new Date();
    const nowMs = timestamp.getTime();
    const sinceLastTap = nowMs - lastSleepTap.current;
    if (
      !baby ||
      sleepActionPending.current ||
      (sinceLastTap >= 0 && sinceLastTap < 600)
    ) {
      return;
    }
    lastSleepTap.current = nowMs;
    sleepActionPending.current = true;
    const release = () => {
      sleepActionPending.current = false;
    };
    const endDate = dateKey(timestamp);
    const endMinute = minuteOf(timestamp);

    if (running) {
      const startMs = sleepStarts.current.get(baby.id);
      const recentStart =
        startMs !== undefined &&
        dateKey(new Date(startMs)) === running.date &&
        minuteOf(new Date(startMs)) === running.minute &&
        nowMs >= startMs &&
        nowMs - startMs < 60_000;
      const sameMinute =
        running.date === endDate && running.minute === endMinute;
      if (sameMinute || recentStart) {
        showNotice(
          '睡眠刚开始',
          '取消计时会移除本次睡眠记录。',
          [
            { text: '继续计时', onPress: release },
            {
              text: '取消计时',
              style: 'destructive',
              onPress: () => {
                commit(
                  value => {
                    const entry = value.events.find(
                      item =>
                        item.id === running.id && item.running && !item.deleted,
                    );
                    if (!entry) return value;
                    const previousPlan =
                      entry.planId &&
                      planEntries(
                        value.plans.filter(plan => plan.id === entry.planId),
                        value.events.filter(item => item.id !== entry.id),
                        entry.date,
                      ).find(item => item.id === entry.id);
                    return {
                      ...value,
                      events: put(
                        value.events,
                        previousPlan || { ...entry, deleted: true },
                      ),
                    };
                  },
                  () => {
                    sleepStarts.current.delete(baby.id);
                    notify('已取消计时');
                  },
                ).finally(release);
              },
            },
          ],
          { cancelable: true, onDismiss: release, icon: 'moon' },
        );
        return;
      }
    }

    try {
      if (running) {
        await saveEvent(
          {
            ...running,
            endDate,
            endMinute,
            endPrecision: 'minute',
            running: false,
          },
          { rapid: true, after: () => sleepStarts.current.delete(baby.id) },
        );
      } else {
        const event = newEvent('sleep', { date: endDate });
        if (event) {
          await saveEvent(
            { ...event, minute: endMinute, precision: 'minute', running: true },
            {
              merge: true,
              rapid: true,
              after: () => sleepStarts.current.set(baby.id, nowMs),
            },
          );
        }
      }
    } finally {
      release();
    }
  }

  function saveBaby(entry: Baby, activate = true, familyMemberId?: string) {
    let valid = false;
    let saved = false;
    return commit(
      value => {
        const previous = value.babies.find(item => item.id === entry.id);
        const guest = value.settings[0]?.familyGuest;
        if (familyMemberId && (
          guest?.memberId !== familyMemberId || guest.status !== 'joined' || previous
        )) return value;
        const settingsPatch: Partial<Settings> = activate
          ? { active: entry.id, activeGroup: undefined }
          : {};
        if (familyMemberId && guest) {
          settingsPatch.familyGuest = {
            ...guest,
            pendingBabyIds: [...(guest.pendingBabyIds ?? []), entry.id],
          };
        }
        valid = true;
        const profile = { ...entry, checklistAdded: previous?.checklistAdded };
        return {
          ...value,
          babies: put(value.babies, profile),
          reminders:
            previous && previous.birth !== profile.birth
              ? moveChecklistDates(
                  value.reminders,
                  profile,
                  previous.birth,
                  today,
                )
              : value.reminders,
          settings: activate || familyMemberId
            ? [
                {
                  ...defaultSettings,
                  ...value.settings[0],
                  ...settingsPatch,
                },
              ]
            : value.settings,
        };
      },
      () => {
        if (!valid) return;
        saved = true;
        if (activate) {
          setDialog(undefined);
          setTab('首页');
        }
      },
    ).then(() => saved);
  }

  const returnToBabyGroups = () =>
    setDialog(active =>
      active === dialog ? { type: 'babyGroupManager' } : active,
    );

  async function saveBabyGroup(group: BabyGroup) {
    let saved = false;
    let valid = false;
    await commit(
      value => {
        const babyIds = groupMembers(group, value.babies).map(
          profile => profile.id,
        );
        if (babyIds.length < 2) return value;
        valid = true;
        return {
          ...value,
          settings: [
            {
              ...defaultSettings,
              ...value.settings[0],
              babyGroups: put(value.settings[0]?.babyGroups ?? [], {
                ...group,
                babyIds,
              }),
            },
          ],
        };
      },
      () => {
        if (valid) {
          saved = true;
          returnToBabyGroups();
          notify('已保存宝宝分组');
        }
      },
    );
    return saved;
  }

  async function saveFamilyGroup(
    group: FamilyGroup,
    selection?: ReadonlyMap<string, boolean>,
  ) {
    let saved = false;
    let valid = false;
    await commit(
      value => {
        const current = value.settings[0]?.familyGroup;
        const sharedIds = selection && current ? current.babyIds : group.babyIds;
        const babyIds = value.babies
          .filter(profile => selection?.get(profile.id) ?? sharedIds.includes(profile.id))
          .map(profile => profile.id);
        if (!babyIds.length || !group.name.trim()) return value;
        valid = true;
        return {
          ...value,
          settings: [
            {
              ...defaultSettings,
              ...value.settings[0],
              familyGroup: { ...group, babyIds },
            },
          ],
        };
      },
      () => {
        if (valid) {
          saved = true;
          setDialog({ type: 'familyGroup', page: settings.familyGroup ? undefined : 'invite' });
          notify('已保存家庭组');
        }
      },
    );
    return saved;
  }

  function deleteFamilyGroup() {
    showNotice(
      '删除家庭组',
      '删除后会通知家人，宝宝档案和已保存的照护记录会留在各自手机。',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除家庭组',
          style: 'destructive',
          onPress: () => {
            familySync.deleteFamily().then(() => {
              setDialog(undefined);
              notify('已删除家庭组');
            }).catch(() => notify('家庭组未删除，请重试'));
          },
        },
      ],
    );
  }

  function deleteBabyGroup(group: BabyGroup) {
    showNotice(
      '删除分组',
      `删除「${groupName(
        group,
        groupMembers(group, state.babies),
      )}」？已同记的记录仍归各自档案。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除分组',
          style: 'destructive',
          onPress: () =>
            commit(
              value => {
                const previous = value.settings[0] ?? defaultSettings;
                return {
                  ...value,
                  settings: [
                    {
                      ...previous,
                      babyGroups: (previous.babyGroups ?? []).filter(
                        item => item.id !== group.id,
                      ),
                      activeGroup:
                        previous.activeGroup === group.id
                          ? undefined
                          : previous.activeGroup,
                    },
                  ],
                };
              },
              () => {
                returnToBabyGroups();
                notify('已删除分组');
              },
            ),
        },
      ],
    );
  }

  function deleteBaby(entry: Baby) {
    if (guestFamily?.status === 'joined' && guestFamily.babyIds.includes(entry.id)) {
      showNotice('共享宝宝档案', '请由家庭管理员管理共享宝宝档案。');
      return;
    }
    if (guestFamily?.status === 'joined' && guestFamily.pendingBabyIds?.includes(entry.id)) {
      showNotice('宝宝档案等待共享', '请先连接管理员完成同步，再由管理员管理共享档案。');
      return;
    }
    showNotice(
      '删除档案',
      `将删除 ${babyName(entry)} 的照护记录、测量和每日计划。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '删除',
          style: 'destructive',
          onPress: () =>
            commit(
              value => {
                const babies = value.babies.filter(
                  item => item.id !== entry.id,
                );
                const babyGroups = value.settings[0]?.babyGroups?.flatMap(
                  group => {
                    const babyIds = group.babyIds.filter(id => id !== entry.id);
                    return babyIds.length >= 2 ? [{ ...group, babyIds }] : [];
                  },
                );
                const groupId = value.settings[0]?.activeGroup;
                const familyGroup = value.settings[0]?.familyGroup;
                return {
                  ...value,
                  babies,
                  events: value.events.filter(item => item.babyId !== entry.id),
                  plans: value.plans.filter(item => item.babyId !== entry.id),
                  reminders: value.reminders.filter(
                    item => item.babyId !== entry.id,
                  ),
                  measurements: value.measurements.filter(
                    item => item.babyId !== entry.id,
                  ),
                  settings: [
                    {
                      ...defaultSettings,
                      ...value.settings[0],
                      babyGroups,
                      familyGroup: familyGroup && {
                        ...familyGroup,
                        babyIds: familyGroup.babyIds.filter(
                          id => id !== entry.id,
                        ),
                      },
                      activeGroup: babyGroups?.some(
                        group => group.id === groupId,
                      )
                        ? groupId
                        : undefined,
                      active:
                        value.settings[0]?.active === entry.id
                          ? babies[0]?.id
                          : value.settings[0]?.active,
                    },
                  ],
                };
              },
              () => {
                delete drafts.current[entry.id];
                setDialog(undefined);
                notify('已删除宝宝档案');
              },
            ),
        },
      ],
    );
  }

  function resetData() {
    showNotice('清除本机数据', '将清除本机全部档案、记录和每日计划。', [
      { text: '取消', style: 'cancel' },
      {
        text: '清除',
        style: 'destructive',
        onPress: () => {
          queue.current = queue.current
            .then(async () => {
              await clearData();
              current.current = emptyData;
              setData(emptyData);
              setInsightBabyId(undefined);
              setFlash(undefined);
              setDialog(undefined);
              drafts.current = {};
              setTab('首页');
            })
            .catch(() => notify('无法清除本机数据'));
        },
      },
    ]);
  }

  const recordRow = (
    event: CareEvent,
    timeText?: string,
    returnDate?: string,
  ) => (
    <RecordRow
      key={event.id}
      event={event}
      timeText={timeText}
      ownerLabel={members ? babyNames.get(event.babyId) : undefined}
      onOpen={() => openRecord(event, returnDate)}
      onSource={() =>
        showNotice(
          event.source === 'plan' ? '家长设定的计划量' : '照护者记录的实际奶量',
        )
      }
    />
  );

  const goToTab = (item: Page) => {
    setHeaderMenu(undefined);
    setTab(item);
  };

  const goToTodayRecords = () => {
    setPickedDate(undefined);
    setRecordRange(undefined);
    setFilter('all');
    setRecordPeriod('day');
    goToTab('记录');
  };

  const openGap = (day: string, start: number, end: number) => {
    if (end === start + 1) {
      setDialog({
        type: 'record',
        target: {
          date: day,
          slot: start,
          category: filter === 'all' ? undefined : filter,
          members,
        },
      });
      return;
    }
    setDialog({ type: 'gap', date: day, start, end });
  };

  const openEmptyTimeline = (day: string) =>
    openGap(day, 0, day === dateKey() ? new Date().getHours() + 1 : 24);

  const addToEmptyTimeline = () => {
    if (timelineRange.start === timelineRange.end) {
      openEmptyTimeline(timelineRange.start);
      return;
    }
    setDialog({ type: 'recordCalendar', mode: 'supplement' });
  };

  const openRecordOptions = (day: string) =>
    setDialog({
      type: 'record',
      target: {
        date: day,
        category: filter === 'all' ? undefined : filter,
        members,
      },
    });

  async function saveGroupMeasurements(entries: Measurement[]) {
    let saved = false;
    let valid = false;
    const ids = new Set(entries.map(entry => entry.id));
    await commit(
      value => {
        valid = entries.every(entry =>
          value.babies.some(
            profile =>
              profile.id === entry.babyId && entry.date >= profile.birth,
          ),
        );
        return valid
          ? { ...value, measurements: [...value.measurements, ...entries] }
          : value;
      },
      () => {
        if (!valid) return;
        saved = true;
        closeActiveDialog();
        notify(
          `已${togetherLabel(entries.length)} · 生长发育`,
          () =>
            commit(
              value => ({
                ...value,
                measurements: value.measurements.filter(
                  item => !ids.has(item.id) || !entries.includes(item),
                ),
              }),
              () => notify('已撤销本次同记'),
            ),
          undefined,
          8000,
          {},
        );
      },
    );
    return saved;
  }

  const changeRecordPeriod = (period: RecordPeriod) => {
    setPickedDate(undefined);
    setRecordRange(undefined);
    setRecordPeriod(period);
    setDialog(undefined);
  };

  const selectRecordDay = (day: string) => {
    setPickedDate(day === today ? undefined : day);
    setRecordRange(undefined);
    setRecordPeriod('day');
  };

  const openHeaderMenu = (kind: HeaderMenu['kind'], anchor: View | null) => {
    anchor?.measureInWindow((x, y, _, height) => {
      workspace.current?.measureInWindow(
        (rootX, rootY, rootWidth, rootHeight) => {
          if (rootWidth <= 24) {
            return;
          }
          const hasGroupChoices = kind === 'baby' && groups.length > 0;
          const width = Math.min(
            hasGroupChoices ? 310 : 238,
            rootWidth - 24,
          );
          const top = Math.max(12, y - rootY + height + 6);
          setHeaderMenu({
            kind,
            left: Math.max(12, Math.min(x - rootX, rootWidth - width - 12)),
            top,
            width,
            maxHeight: Math.min(
              hasGroupChoices ? 450 : 336,
              Math.max(52, rootHeight - top - 24),
            ),
          });
        },
      );
    });
  };

  const recordDateLabel =
    date.slice(0, 4) === today.slice(0, 4)
      ? dateHeading(date).replace(/ /g, '')
      : date;
  const periodLabel = recordRange
    ? dateRangeLabel(recordRange, true)
    : isRecordDay
    ? recordDateLabel
    : recordPeriods[recordPeriod];
  const recordDateAccessibility = recordRange
    ? `${recordRange.start} 至 ${recordRange.end}，日期范围`
    : `${isRecordDay && date === today ? '今天，' : ''}${periodLabel}，日期范围`;
  const showReminders = (back: Tab) => {
    setReminderBack(back);
    setReminderFilter(undefined);
    setReminderTab('pending');
    setReminderSelection(undefined);
    goToTab('宝宝待办');
  };

  const title = (label: string) => (
    <Words heading strong size={23}>
      {label}
    </Words>
  );

  const renderNavIcon = (item: Tab, color: string) => {
    switch (item) {
      case '首页':
        return <HomeGlyph color={color} size={18} />;
      case '记录':
        return <TimelineGlyph color={color} size={18} />;
      case '洞察':
        return <ChartGlyph color={color} size={18} />;
      case '我的':
        return <ProfileGlyph color={color} size={18} />;
    }
  };

  const lastWeight = measurements.find(item => item.weight !== undefined);
  const showHistory = () => {
    if (!baby) {
      return;
    }
    const eligible = state.plans.filter(plan => {
      const owner = (members ?? [baby]).find(
        profile => profile.id === plan.babyId,
      );
      return owner && kindAvailable(plan.kind, owner.birth, date);
    });
    const entries = planEntries(eligible, state.events, date);
    setDialog({ type: 'history', entries });
  };

  const content = (
    <SafeAreaView
      ref={workspace}
      style={[layout.grow, { backgroundColor: screenTheme.background }]}
    >
      {nightSleep && <NightGlow />}
      {glassRoot && <DaylightBackdrop panda={pandaBamboo} />}
      {pandaBamboo && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={styles.pandaBackdrop}
        >
          <Image
            testID="panda-bamboo-backdrop"
            source={require('./src/assets/panda-bamboo.png')}
            resizeMode="contain"
            style={styles.pandaArt}
          />
        </View>
      )}
      {!data ? (
        <View style={[layout.page, styles.center]}>
          {title('伴宝成长')}
          <Words>
            {loadFailed ? '无法打开本机加密数据库' : '正在打开本机记录…'}
          </Words>
          {loadFailed && <Button label="重试" onPress={load} />}
        </View>
      ) : !baby ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={layout.page}
        >
          {title('伴宝成长')}
          <Words muted>少一点记录，多一点陪伴。</Words>
          <Button
            label={guestFamily ? '家庭组' : '加入家庭组'}
            onPress={() => guestFamily ? setDialog({ type: 'familyGroup' }) : openJoinFamily()}
          />
          <Card>
            <Words strong size={19}>
              添加宝宝
            </Words>
            <BabyForm onSave={saveBaby} />
          </Card>
          <Button label="从备份恢复" onPress={() => openBackup('import')} />
        </ScrollView>
      ) : (
        <Theme.Provider value={screenTheme}>
          <ScrollView
            key={tab === '记录' ? timelineScope : tab}
            ref={tab === '我的' ? meScroll : undefined}
            contentOffset={tab === '记录' ? timelineOffset : undefined}
            onScroll={
              tab === '记录'
                ? event => {
                    timelineOffsets.current[timelineScope] =
                      event.nativeEvent.contentOffset.y;
                  }
                : undefined
            }
            scrollEventThrottle={tab === '记录' ? 32 : undefined}
            accessibilityElementsHidden={!!headerMenu}
            importantForAccessibility={
              headerMenu ? 'no-hide-descendants' : 'auto'
            }
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={layout.page}
          >
            {tab === '首页' && (
              <>
                <HomeHeader
                  babies={state.babies}
                  active={baby}
                  group={
                    members && activeGroupName
                      ? { name: activeGroupName, members }
                      : undefined
                  }
                  hasGroups={groups.length > 0}
                  today={today}
                  dueReminderCount={familyReminderCount}
                  isDark={dark}
                  onSelectBaby={selectBaby}
                  babyMenuOpen={headerMenu?.kind === 'baby'}
                  onOpenBabyMenu={anchor => openHeaderMenu('baby', anchor)}
                  onToggleNight={toggleNightMode}
                  onOpenReminders={() => showReminders('首页')}
                  supplementEnabled={supplementEnabled}
                  onToggleSupplement={supplementPhone ? () => toggleSupplementPhone(!supplementEnabled) : undefined}
                />
                {homeSupplement ? (
                  <SupplementReminderRow
                    reminder={homeSupplement}
                    now={now.getTime()}
                    enabled={supplementEnabled}
                    baby={members ? babyNames.get(homeSupplement.babyId) : undefined}
                    onOpen={() => openSupplement(homeSupplement)}
                    onEnable={() => toggleSupplementPhone(true)}
                  />
                ) : null}
                {!nightSleep && !groupSleeping && (
                  <TodayReminders
                    groups={homeReminderGroups}
                    groupScope={!!members}
                    babies={
                      new Map(
                        (members ?? state.babies).map(profile => [
                          profile.id,
                          profile,
                        ]),
                      )
                    }
                    today={today}
                    onOpen={initial =>
                      setDialog({ type: 'reminderDetail', initial })
                    }
                    onManage={() => showReminders('首页')}
                  />
                )}
                {groupCare ? (
                  <GroupSleepBanner
                    members={groupCare}
                    onWake={wakeGroupMembers}
                    night={nightSleep}
                  />
                ) : (
                  running && (
                    <LiveSleepBanner
                      running={running}
                      elapsedMinutes={careStatus.runningMinutes ?? 0}
                      onWake={sleepAction}
                      night={nightSleep}
                    />
                  )
                )}
                {nightSleep && (
                  <NightReminderStrip
                    groups={homeReminderGroups}
                    groupScope={!!members}
                    onOpen={() => showReminders('首页')}
                  />
                )}
                {recentDraft && !members && (
                  <View style={styles.draftRow}>
                    <Button
                      label={`继续填写 · ${
                        recentDraft.event.kind === 'other'
                          ? '自定义记录'
                          : kinds[recentDraft.event.kind].label
                      }`}
                      onPress={() => setEditor(recentDraft)}
                      fill
                    />
                    <Button
                      label="丢弃"
                      onPress={() => {
                        delete drafts.current[baby.id];
                        notify('已丢弃未完成的填写');
                      }}
                    />
                  </View>
                )}
                {groupCare ? (
                  <GroupCareOverview
                    members={groupCare}
                    recentMilk={flash?.group?.milk}
                    onViewTimeline={goToTodayRecords}
                    onQuickDiaper={recordDiaper}
                    onOpenMilkRecords={() =>
                      setDialog({ type: 'milkRecords', date: dateKey() })
                    }
                  />
                ) : nightSleep ? (
                  <NightCareOverview
                    status={careStatus}
                    onViewTimeline={goToTodayRecords}
                    onOpenMilkRecords={() =>
                      setDialog({ type: 'milkRecords', date: dateKey() })
                    }
                  />
                ) : (
                  <TodayCareOverview
                    stats={todayStats}
                    status={careStatus}
                    onViewTimeline={goToTodayRecords}
                    onQuickDiaper={recordDiaper}
                    onOpenMilkRecords={() =>
                      setDialog({ type: 'milkRecords', date: dateKey() })
                    }
                  />
                )}
              </>
            )}

            {tab === '记录' && (
              <>
                <View style={styles.recordToolbar}>
                  <View style={styles.recordScope}>
                    <BabyProfiles
                      babies={state.babies}
                      active={baby}
                      today={today}
                      group={
                        members && activeGroupName
                          ? { name: activeGroupName, members }
                          : undefined
                      }
                      useMenu
                      onSelect={selectBaby}
                      menuOpen={headerMenu?.kind === 'baby'}
                      onOpenMenu={anchor => openHeaderMenu('baby', anchor)}
                    />
                  </View>
                  <Button
                    label={`${periodLabel} ▾`}
                    accessibilityLabel={recordDateAccessibility}
                    expanded={
                      dialog?.type === 'recordCalendar' && dialog.mode === 'view'
                    }
                    pill
                    compact
                    onPress={() =>
                      setDialog({ type: 'recordCalendar', mode: 'view' })
                    }
                  />
                  <Button
                    label="＋ 记一笔"
                    accessibilityLabel="记一笔"
                    tone="primary"
                    pill
                    compact
                    onPress={() => {
                      if (recordRange && recordRange.start !== recordRange.end) {
                        setDialog({ type: 'recordCalendar', mode: 'add' });
                      } else {
                        openRecordOptions(timelineRange.end);
                      }
                    }}
                  />
                </View>

                <WeekStrip
                  today={today}
                  selectedDate={date}
                  isSingleDay={isRecordDay}
                  range={recordRange}
                  events={timelineEvents}
                  onSelectDay={selectRecordDay}
                />

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterRow}
                >
                  <Button
                    label={
                      dayScopedEvents.length
                        ? `全部 ${dayScopedEvents.length}`
                        : '全部'
                    }
                    accessibilityLabel="全部"
                    pill
                    compact
                    tone={filter === 'all' ? 'primary' : 'quiet'}
                    selected={filter === 'all'}
                    onPress={() => setFilter('all')}
                  />
                  {(Object.entries(categories) as [Category, string][]).map(
                    ([key, label]) => {
                      const count = dayScopedEvents.filter(
                        e => kinds[e.kind].category === key,
                      ).length;
                      const chipLabel = key === 'care' ? '护理' : label;
                      return (
                        <Button
                          key={key}
                          label={count ? `${chipLabel} ${count}` : chipLabel}
                          accessibilityLabel={label}
                          pill
                          compact
                          tone={filter === key ? 'primary' : 'quiet'}
                          selected={filter === key}
                          onPress={() => setFilter(key)}
                        />
                      );
                    },
                  )}
                </ScrollView>

                {isRecordDay && date < today && (
                  <View style={layout.row}>
                    <Button label="历史补充" pill onPress={showHistory} />
                  </View>
                )}

                <Timeline
                  range={timelineRange}
                  events={visible}
                  today={today}
                  nowHour={now.getHours()}
                  onGap={openGap}
                  onEmptyRecord={addToEmptyTimeline}
                  renderRecord={recordRow}
                />
              </>
            )}

            {tab === '洞察' && insightBaby && (
              <>
                <View style={[layout.row, layout.space]}>
                  <BabyProfiles
                    babies={state.babies}
                    active={insightBaby}
                    today={today}
                    useMenu
                    onSelect={setInsightBabyId}
                    menuOpen={headerMenu?.kind === 'insightBaby'}
                    onOpenMenu={anchor => openHeaderMenu('insightBaby', anchor)}
                  />
                  <View
                    style={[
                      styles.insightSegment,
                      glassRoot && glassStyles.raised,
                      {
                        backgroundColor: screenTheme.surfaceSoft,
                        borderColor: screenTheme.line,
                      },
                    ]}
                  >
                    {(['统计', '成长'] as const).map(mode => {
                      const active = insightView === mode;
                      return (
                        <Pressable
                          key={mode}
                          accessibilityRole="button"
                          accessibilityLabel={mode}
                          accessibilityState={{ selected: active }}
                          onPress={() => setInsightView(mode)}
                          style={[
                            styles.insightTab,
                            active && { backgroundColor: screenTheme.card },
                          ]}
                        >
                          <Words
                            size={13}
                            strong={active}
                            color={active ? theme.green : theme.muted}
                          >
                            {mode}
                          </Words>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {insightView === '统计' ? (
                  <Statistics
                    events={insightEvents}
                    today={today}
                    selection={statisticsSelection}
                    setSelection={setStatisticsSelection}
                    onOpenCalendar={() =>
                      setDialog({ type: 'statisticsCalendar' })
                    }
                  />
                ) : (
                  <GrowthView
                    baby={insightBaby}
                    measurements={insightMeasurements}
                    onAdd={() =>
                      setDialog({ type: 'measurement', babyId: insightBaby.id })
                    }
                    groupLabel={members?.map(babyName).join('、')}
                    onAddGroup={
                      members
                        ? () => setDialog({ type: 'groupMeasurement', members })
                        : undefined
                    }
                    onEdit={initial =>
                      setDialog({
                        type: 'measurement',
                        babyId: initial.babyId,
                        initial,
                      })
                    }
                  />
                )}
              </>
            )}

            {tab === '宝宝待办' && (
              <View style={styles.reminderPage}>
                {reminderSelection ? (
                  <View style={[layout.row, layout.space]}>
                    <Button
                      label="取消"
                      compact
                      pill
                      disabled={savingReminders}
                      onPress={() => setReminderSelection(undefined)}
                    />
                    <View accessibilityLiveRegion="polite">
                      <Words heading strong size={16} color={theme.green}>
                        {`已选 ${selectedTaskCount} 项${
                          restoringReminders ? '移回' : '完成'
                        }`}
                      </Words>
                    </View>
                    <Button
                      label={
                        selectedReminders.length &&
                        selectedReminders.length === selectableReminders.length
                          ? '取消全选'
                          : '全选'
                      }
                      compact
                      pill
                      disabled={savingReminders || !selectableReminders.length}
                      onPress={() =>
                        selectReminderAssignments(
                          selectableReminders.map(item => item.id),
                        )
                      }
                    />
                  </View>
                ) : (
                  <View style={[layout.row, layout.space]}>
                    <View style={layout.row}>
                      <Button
                        label="返回"
                        pill
                        compact
                        onPress={() => goToTab(reminderBack)}
                      />
                      <Words heading strong size={18}>
                        宝宝待办
                      </Words>
                    </View>
                    <View style={layout.row}>
                      {reminderTab !== 'recommendations' && (
                        <Button
                          label="多选"
                          compact
                          pill
                          disabled={!selectableReminders.length}
                          onPress={() => {
                            setFlash(undefined);
                            setReminderSelection(new Set());
                          }}
                        />
                      )}
                      <Button
                        label="＋添加"
                        accessibilityLabel="添加待办"
                        tone="primary"
                        pill
                        compact
                        onPress={() => setDialog({ type: 'reminder' })}
                      />
                    </View>
                  </View>
                )}
                {reminderTab !== 'recommendations' &&
                  reminderProfiles.length > 1 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.reminderFilters}
                    >
                      {[undefined, ...reminderProfiles].map(profile => (
                        <BabyChoice
                          key={profile?.id ?? 'all'}
                          baby={profile}
                          compact
                          disabled={!!reminderSelection}
                          selected={reminderFilter === profile?.id}
                          onPress={() => setReminderFilter(profile?.id)}
                        />
                      ))}
                    </ScrollView>
                  )}
                {!reminderSelection && (
                  <View style={layout.wrap}>
                    {(['pending', 'completed'] as const).map(view => (
                      <Button
                        key={view}
                        label={
                          view === 'pending'
                            ? `待处理 ${pendingReminderEntries.length}`
                            : `已完成 ${filteredReminderGroups.completed.length}`
                        }
                        compact
                        pill
                        selected={reminderTab === view}
                        tone={reminderTab === view ? 'primary' : 'quiet'}
                        onPress={() => setReminderTab(view)}
                      />
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="0–6 岁推荐"
                      accessibilityState={{
                        selected: reminderTab === 'recommendations',
                      }}
                      onPress={() => setReminderTab('recommendations')}
                      style={({ pressed }) => [
                        styles.recommendationTab,
                        {
                          backgroundColor: recommendationColor.background,
                          borderColor:
                            reminderTab === 'recommendations'
                              ? recommendationColor.selected
                              : recommendationColor.border,
                          opacity: pressed ? 0.78 : 1,
                        },
                      ]}
                    >
                      <Words strong size={13} color={recommendationColor.ink}>
                        0–6 岁推荐
                      </Words>
                    </Pressable>
                  </View>
                )}
                {reminderTab === 'recommendations' ? (
                  <ChildChecklist
                    onAdd={recommendation =>
                      setDialog({ type: 'reminder', recommendation })
                    }
                  />
                ) : (
                  <ReminderList
                    entries={reminderEntries}
                    babies={reminderBabies}
                    assignmentsByBatch={assignmentsByBatch}
                    onOpen={initial =>
                      setDialog({ type: 'reminderDetail', initial })
                    }
                    selected={reminderSelection}
                    onSelect={selectReminderAssignments}
                    onComplete={assignments =>
                      changeReminderCompletion(assignments, true)
                    }
                    restoring={restoringReminders}
                    saving={savingReminders}
                  />
                )}
              </View>
            )}

            {tab === '我的' && (
              <MeView
                babies={state.babies}
                activeBaby={baby}
                today={today}
                lastWeight={lastWeight}
                dueReminderCount={dueReminderCount}
                plans={plans}
                settings={settings}
                onSelectBaby={selectBaby}
                onOpenBabyPicker={() => setDialog({ type: 'babyPicker' })}
                onAddBaby={() => setDialog({ type: 'baby' })}
                onEditBaby={initial => setDialog({ type: 'baby', initial })}
                onManageBabies={() => setDialog({ type: 'babyManager' })}
                groups={groups}
                activeGroupId={activeGroup?.id}
                onManageGroups={() => setDialog({ type: 'babyGroupManager' })}
                onOpenReminders={() => showReminders('我的')}
                onOpenFamilyGroup={() => {
                  familySync.clearError();
                  setDialog({ type: 'familyGroup' });
                }}
                onCreateFamilyGroup={() => setDialog({ type: 'familyGroup', page: 'create' })}
                onJoinFamilyGroup={openJoinFamily}
                onInviteFamily={() => {
                  familySync.clearError();
                  setDialog({ type: 'familyGroup', page: 'invite' });
                }}
                onOpenPlans={() => setDialog({ type: 'plansManager' })}
                onChangeAppearance={nextAppearance =>
                  changeSettings({ appearance: nextAppearance })
                }
                onChangePrecision={precision => changeSettings({ precision })}
                onOpenPerKindPrecision={() => setDialog({ type: 'precision' })}
                onOpenData={() => setDialog({ type: 'dataManager' })}
                onOpenVersion={() => setDialog({ type: 'versionInfo' })}
                supplementEnabled={supplementEnabled}
                onToggleSupplement={supplementPhone ? toggleSupplementPhone : undefined}
                familyDiagnosticsEnabled={diagnosticsEnabled}
                onTapVersionNumber={() => tapVersionNumber(false)}
                onFamilyDiagnosticsLayout={() => {
                  if (!revealFamilyLog.current) return;
                  revealFamilyLog.current = false;
                  meScroll.current?.scrollToEnd({ animated: true });
                }}
                onOpenFamilyDiagnostics={() => setDialog({ type: 'familyNetworkLog' })}
                onDismissFamilyNotice={() => {
                  const shown = new Set(settings.familyDepartures);
                  commit(value => {
                    const pending = value.settings[0]?.familyDepartures;
                    if (!pending?.some(item => shown.has(item) && !item.noticeDismissed)) return value;
                    return withFamilySettings(value, {
                      familyDepartures: pending.map(item =>
                        shown.has(item) && !item.noticeDismissed
                          ? { ...item, noticeDismissed: true }
                          : item,
                      ),
                    });
                  });
                }}
              />
            )}
          </ScrollView>

          {!!flash && !dialog && !editor && !notices.active && !headerMenu && (
            <View
              accessibilityLiveRegion="polite"
              style={[
                styles.flash,
                tab === '宝宝待办' && styles.reminderFlash,
                { backgroundColor: theme.ink },
              ]}
            >
              <Text style={[styles.flashText, { color: theme.card }]}>
                {flash.text}
              </Text>
              {flash.edit && (
                <Button
                  label={flash.group ? '单独微调' : '改量'}
                  tone={flash.group ? 'primary' : 'quiet'}
                  pill
                  onPress={() => {
                    setFlash(undefined);
                    flash.edit?.();
                  }}
                />
              )}
              {flash.undo && (
                <Button
                  label={flash.group ? '全撤' : '撤销'}
                  pill
                  onPress={() => {
                    setFlash(undefined);
                    flash.undo?.();
                  }}
                />
              )}
            </View>
          )}

          {tab === '宝宝待办' && reminderSelection && (
            <View
              style={[
                styles.reminderConfirmBar,
                { backgroundColor: theme.card, borderColor: theme.green },
              ]}
            >
              <View style={layout.grow}>
                <Words strong size={13}>{`已选 ${selectedTaskCount} 项`}</Words>
                {selectedOwnerCounts.size > 0 && (
                  <Words size={11} muted numberOfLines={2}>
                    {[...selectedOwnerCounts]
                      .map(([id, count]) => `${babyNames.get(id)} ${count} 项`)
                      .join(' · ')}
                  </Words>
                )}
              </View>
              <Button
                label={restoringReminders ? '确认移回' : '确认完成'}
                tone="primary"
                icon={
                  !restoringReminders ? (
                    <Glyph name="check" size={15} color={theme.onGreen} />
                  ) : undefined
                }
                iconPosition="leading"
                pill
                disabled={!selectedReminders.length || savingReminders}
                onPress={confirmReminderSelection}
              />
            </View>
          )}

          {tab === '首页' && (
            <View
              accessibilityElementsHidden={!!headerMenu}
              importantForAccessibility={
                headerMenu ? 'no-hide-descendants' : 'auto'
              }
            >
              <QuickRecords
                running={!members && !!running}
                members={members}
                night={nightSleep}
                onSingle={baby ? () => selectBaby(baby.id) : undefined}
                onFeed={() =>
                  setDialog({ type: 'quickFeed', date: dateKey(), members })
                }
                onSleep={members ? startGroupSleep : sleepAction}
                onDiaper={() => setDialog({ type: 'diaper', members })}
                onOther={() =>
                  setDialog({
                    type: 'record',
                    target: timedTarget(),
                    fromHomeOther: true,
                  })
                }
              />
            </View>
          )}

          {showTabBar && (
            <View
              accessibilityRole="tablist"
              accessibilityElementsHidden={!!headerMenu}
              importantForAccessibility={
                headerMenu ? 'no-hide-descendants' : 'auto'
              }
              style={styles.navOuter}
            >
              <View
                style={[
                  styles.nav,
                  {
                    backgroundColor: screenTheme.card,
                    borderColor: screenTheme.line,
                  },
                  glassRoot && glassStyles.floating,
                ]}
              >
                {glassRoot && <GlassTint tone="mint" radius={999} />}
                {tabs.map(item => {
                  const selected = tab === item;
                  const ink = selected ? screenTheme.green : screenTheme.muted;
                  return (
                    <Pressable
                      key={item}
                      accessibilityRole="tab"
                      accessibilityLabel={item}
                      accessibilityState={{ selected }}
                      onPress={() => goToTab(item)}
                      style={({ pressed }) => [
                        styles.navItem,
                        selected && {
                          backgroundColor: glassRoot
                            ? '#FFFFFFD9'
                            : screenTheme.greenSoft,
                        },
                        { opacity: pressed ? 0.78 : 1 },
                      ]}
                    >
                      {renderNavIcon(item, ink)}
                      <Text
                        style={[
                          styles.navLabel,
                          selected
                            ? styles.navLabelActive
                            : styles.navLabelIdle,
                          { color: ink },
                        ]}
                      >
                        {item}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </Theme.Provider>
      )}

      {headerMenu && (
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={() => setHeaderMenu(undefined)}
          style={[StyleSheet.absoluteFill, styles.headerMenuLayer]}
        >
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            style={[
              StyleSheet.absoluteFill,
              headerMenu.kind === 'baby' &&
                groups.length > 0 && { backgroundColor: theme.overlay },
            ]}
            onPress={() => setHeaderMenu(undefined)}
          />
          <View
            accessibilityRole="menu"
            accessibilityLabel="切换宝宝"
            style={[
              styles.headerMenu,
              {
                left: headerMenu.left,
                top: headerMenu.top,
                width: headerMenu.width,
                backgroundColor: theme.card,
                borderColor: theme.line,
              },
            ]}
          >
            {headerMenu.kind === 'insightBaby' && insightBaby ? (
              <BabyProfileMenu
                babies={state.babies}
                active={insightBaby}
                today={today}
                maxHeight={headerMenu.maxHeight}
                onSelect={id => {
                  setInsightBabyId(id);
                  setHeaderMenu(undefined);
                }}
              />
            ) : headerMenu.kind === 'baby' && baby ? (
              groups.length ? (
                <ScrollView
                  style={{ maxHeight: headerMenu.maxHeight }}
                  keyboardShouldPersistTaps="handled"
                >
                  <View
                    style={[layout.row, layout.space, styles.groupMenuHeading]}
                  >
                    <Words strong muted size={11.5}>
                      宝宝分组 · 多宝同记
                    </Words>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="管理分组"
                      onPress={() => goToTab('我的')}
                      hitSlop={6}
                    >
                      <Words strong color={theme.green} size={12}>
                        管理分组 ›
                      </Words>
                    </Pressable>
                  </View>
                  <BabyGroupRows
                    babies={state.babies}
                    groups={groups}
                    activeId={activeGroup?.id}
                    onSelect={id => {
                      setHeaderMenu(undefined);
                      if (id !== activeGroup?.id) selectGroup(id);
                    }}
                  />
                  <View
                    style={[
                      styles.groupMenuHeading,
                      styles.singleMenuHeading,
                      { borderColor: theme.line },
                    ]}
                  >
                    <Words strong muted size={11.5}>
                      单个宝宝 · 仅记一人
                    </Words>
                  </View>
                  <BabyProfileMenu
                    babies={state.babies}
                    active={members ? undefined : baby}
                    today={today}
                    onSelect={id => {
                      setHeaderMenu(undefined);
                      if (members || id !== baby.id) selectBaby(id);
                    }}
                  />
                </ScrollView>
              ) : (
                <BabyProfileMenu
                  babies={state.babies}
                  active={baby}
                  today={today}
                  maxHeight={headerMenu.maxHeight}
                  onSelect={id => {
                    setHeaderMenu(undefined);
                    if (id !== baby.id) {
                      selectBaby(id);
                    }
                  }}
                />
              )
            ) : null}
          </View>
        </View>
      )}

      {dialog?.type === 'recordCalendar' && (
        <DateCalendar
          title={dialog.mode === 'supplement' ? '选择补记日期' : '选择记录日期'}
          selected={
            dialog.mode === 'view' && isRecordDay ? date : undefined
          }
          selectedRange={dialog.mode === 'view' ? recordRange : undefined}
          today={today}
          minDate={dialog.mode === 'view' ? undefined : timelineRange.start}
          maxDate={dialog.mode === 'view' ? undefined : timelineRange.end}
          todayLabel="选今天"
          shortcuts={dialog.mode === 'view' && (
            <View style={layout.wrap}>
              {(Object.keys(recordPeriods) as RecordPeriod[]).map(period => (
                <Button
                  key={period}
                  label={recordPeriods[period]}
                  selected={
                    !recordRange && recordPeriod === period &&
                    (period !== 'day' || date === today)
                  }
                  pill
                  compact
                  onPress={() => changeRecordPeriod(period)}
                />
              ))}
            </View>
          )}
          onClose={() => setDialog(undefined)}
          onSelect={day => {
            if (dialog.mode === 'supplement') {
              openEmptyTimeline(day);
              return;
            }
            if (dialog.mode === 'add') {
              openRecordOptions(day);
              return;
            }
            selectRecordDay(day);
            setDialog(undefined);
          }}
          onSelectRange={
            dialog.mode === 'view'
              ? range => {
                  setRecordRange(range);
                  setPickedDate(undefined);
                  setDialog(undefined);
                }
              : undefined
          }
        />
      )}

      {dialog?.type === 'statisticsCalendar' && (
        <DateCalendar
          selected={statisticsSelection.picked ?? today}
          selectedRange={statisticsSelection.range}
          today={today}
          onClose={() => setDialog(undefined)}
          onSelect={day => {
            setStatisticsSelection(value => ({ ...value, picked: day, range: undefined }));
            setDialog(undefined);
          }}
          onSelectRange={range => {
            setStatisticsSelection(value => ({ ...value, picked: undefined, range }));
            setDialog(undefined);
          }}
        />
      )}

      {editor && (
        <Sheet
          title={`${
            editor.event.kind === 'other'
              ? '自定义记录'
              : `${
                  !editor.existing &&
                  (editor.slot !== undefined || editor.event.date < today)
                    ? '补记'
                    : ''
                }${kinds[editor.event.kind].label}`
          }${
            editor.members
              ? ''
              : ` · ${babyNames.get(editor.event.babyId) ?? ''}`
          }`}
          headerBadge={editor.members && <ScopeChip members={editor.members} />}
          compactHeader={!!editor.members}
          onClose={closeEditor}
        >
          <EventForm
            key={editor.event.id}
            initial={editor.event}
            birth={
              state.babies.find(item => item.id === editor.event.babyId)
                ?.birth ?? ''
            }
            draft={editor.draft}
            change={draft => setEditor({ ...editor, draft })}
            recent={recent}
            hourSlot={editor.slot}
            hasNextSlot={!editor.members && !!editor.hoursLeft?.length}
            members={editor.members}
            onSaveMembers={
              editor.members
                ? entries =>
                    saveGroupEvents(entries, editor.event.id, {
                      after: () => finishEditor(editor),
                      merge: true,
                    })
                : undefined
            }
            initialHours={
              editor.event.kind === 'other' && editor.slot !== undefined
                ? [editor.slot, ...(editor.hoursLeft ?? [])]
                : undefined
            }
            showDetailsInitially={editor.showDetails}
            supplement={
              editor.event.source === 'plan' ||
              (!editor.existing &&
                (editor.slot !== undefined || editor.event.date < today))
            }
            onSave={event => saveEditedEvent(editor, event)}
            onSaveSlots={
              editor.event.kind === 'other' && !editor.existing
                ? entries =>
                    editor.members
                      ? saveGroupTemplates(entries, editor.members, {
                          after: () => finishEditor(editor),
                          merge: true,
                        })
                      : saveSlots(entries, () => finishEditor(editor))
                : undefined
            }
            onDelete={
              editor.existing ? () => deleteEvent(editor.event) : undefined
            }
            onPlan={
              editor.existing &&
              editor.event.source === 'actual' &&
              editor.event.minute !== undefined &&
              planEligible(editor.event.kind) &&
              kindAvailable(
                editor.event.kind,
                state.babies.find(profile => profile.id === editor.event.babyId)
                  ?.birth ?? '',
                offsetDate(today, 1),
              )
                ? () => addPlan(editor.event)
                : undefined
            }
          />
        </Sheet>
      )}

      {dialog?.type === 'quickFeed' && quickFeedBaby && (
        <Theme.Provider value={dark ? theme : glassTheme}>
          <Sheet
            title={dialog.members ? '记喂养' : `记喂养 · ${babyName(quickFeedBaby)}`}
            headerBadge={
              dialog.members && <ScopeChip members={dialog.members} />
            }
            compactHeader={!dark || !!dialog.members}
            footer={supplementFooter?.dialog === dialog ? supplementFooter.content : undefined}
            onClose={() => setDialog(undefined)}
          >
            <QuickFeedForm
              babyId={dialog.members?.[0].id ?? quickFeedBaby.id}
              birth={dialog.members?.[0].birth ?? quickFeedBaby.birth}
              groupBirths={dialog.members?.map(member => member.birth)}
              settings={settings}
              initialDate={dialog.date}
              lastMilkAmount={dialog.members ? 120 : lastMilkEvent?.amount}
              initialKind={dialog.supplementId ? (
                state.events.find(event => event.id === dialogSupplement?.supplement.feedId && isMilkKind(event.kind))?.kind
                ?? (settings.lastFeedKind && isMilkKind(settings.lastFeedKind) ? settings.lastFeedKind : 'formula')
              ) : undefined}
              fromSupplement={!!dialog.supplementId}
              editSupplement={!!dialog.editSupplement}
              supplementAmount={feedingSupplement?.supplement.expectedAmount}
              supplementTime={!dialog.members && feedingSupplement ? supplementTime(feedingSupplement.supplement.at) : undefined}
              onFooterChange={!dialog.members && supplementPhone && !dialog.supplementId ? changeSupplementFooter : undefined}
              renderSupplementPanel={!dialog.members && supplementPhone && !dialog.supplementId ? (amount, expanded, header, buildFeed) => (
                <SupplementReminderForm
                  key={activeSupplement?.supplement.token ?? quickFeedBaby.id}
                  reminder={activeSupplement}
                  feed={activeSupplement
                    ? events.find(event => event.id === activeSupplement.supplement.feedId)
                    : careStatus.lastFeed}
                  defaultMode={settings.supplementMode ?? 'notification'}
                  now={now.getTime()}
                  amount={amount}
                  expanded={expanded}
                  renderHeader={header}
                  onFooterChange={changeSupplementFooter}
                  buildFeed={activeSupplement ? undefined : buildFeed}
                  onSave={(at, mode, event) => saveSupplement(quickFeedBaby, at, mode, activeSupplement, amount, event)}
                  onCancel={activeSupplement ? async () => {
                    const saved = await finishSupplement(activeSupplement, false);
                    if (saved) setDialog(active => active === dialog ? undefined : active);
                    return saved;
                  } : undefined}
                  onAllowFullScreen={supplementPhone.fullScreenAlarms === false
                    ? () => openSupplementFullScreenSettings().catch(() => notify('无法打开锁屏闹钟设置'))
                    : undefined}
                />
              ) : undefined}
              onSave={(event, linked) =>
                dialog.members
                  ? saveGroupTemplates([event], dialog.members, {
                      after: closeActiveDialog,
                      merge: true,
                      rememberFeedKind: true,
                    })
                  : saveFeedingEvent(event, true, linked ? feedingSupplement : undefined)
              }
              onSaveSlots={entries => saveMilkSlots(entries, dialog.members)}
            />
          </Sheet>
        </Theme.Provider>
      )}

      {dialog?.type === 'supplement' && dialogSupplement && (
        <Sheet title={`${babyNames.get(dialogSupplement.babyId) ?? '宝宝'} · 补奶提醒`}
          onClose={() => setDialog(undefined)}>
            <View style={layout.stack}>
              <Words heading strong size={32}>{supplementTime(dialogSupplement.supplement.at)}</Words>
              {!!dialogSupplement.supplement.expectedAmount && (
                <Words muted>预计补奶 {dialogSupplement.supplement.expectedAmount} mL</Words>
              )}
              <Button label="已补完" tone="primary" onPress={() => finishSupplement(dialogSupplement, true)} />
              <View style={layout.wrap}>
                <Button label="延后 10 分钟" onPress={() => snoozeSupplement(dialogSupplement)} />
                <Button label="停止" onPress={async () => {
                  try {
                    await stopSupplementAlarm(dialogSupplement.id, dialogSupplement.supplement.token);
                    setDialog(undefined);
                  } catch {
                    notify('无法停止闹钟，请重试');
                  }
                }} />
              </View>
            </View>
        </Sheet>
      )}

      {dialog?.type === 'milkSlots' && baby && (
        <Sheet
          title={
            dialog.target.members
              ? `补记${kinds[dialog.kind].label}`
              : `补记${kinds[dialog.kind].label} · ${babyName(baby)}`
          }
          subtitle={dialog.target.date}
          headerBadge={
            dialog.target.members && (
              <ScopeChip members={dialog.target.members} />
            )
          }
          compactHeader={!!dialog.target.members}
          onClose={() => setDialog(undefined)}
        >
          <MilkSlots
            babyId={dialog.target.members?.[0].id ?? baby.id}
            birth={dialog.target.members?.[0].birth ?? baby.birth}
            groupBirths={dialog.target.members?.map(member => member.birth)}
            initialDate={dialog.target.date}
            initialKind={dialog.kind}
            fixedHours={[
              dialog.target.slot,
              ...(dialog.target.hoursLeft ?? []),
            ]}
            onSave={entries => saveMilkSlots(entries, dialog.target.members)}
            onDetails={milkSlotDetails(dialog.kind, dialog.target)}
          />
        </Sheet>
      )}

      {dialog?.type === 'milkRecords' && baby && (
        <Sheet
          title={`瓶喂记录 · ${activeGroupName ?? babyName(baby)}`}
          onClose={() => setDialog(undefined)}
        >
          <MilkRecords
            initialDate={dialog.date}
            entries={timelineEvents}
            renderRecord={event =>
              recordRow(
                event,
                timeLabel(event.minute, event.precision),
                event.date,
              )
            }
          />
        </Sheet>
      )}

      {dialog?.type === 'milkAmount' && baby && (
        <Sheet
          title={`修改奶量 · ${
            babyNames.get(dialog.event.babyId) ?? babyName(baby)
          }`}
          subtitle={`${dialog.event.date} · ${timeLabel(
            dialog.event.minute,
            dialog.event.precision,
          )}`}
          onClose={() => {
            const day = dialog.returnDate;
            setDialog(
              dialog.returnBatch
                ? { type: 'batchEdit', ids: dialog.returnBatch }
                : day
                ? { type: 'milkRecords', date: day }
                : undefined,
            );
          }}
        >
          <MilkAmountForm
            key={dialog.event.id}
            event={dialog.event}
            onSave={event => saveFeedingEvent(event, false)}
            onDetails={amount => {
              setDialog(undefined);
              showFullRecord(dialog.event, true, amount, dialog.returnBatch);
            }}
          />
        </Sheet>
      )}

      {dialog?.type === 'baby' && (
        <Sheet
          title={dialog.initial ? '编辑宝宝' : '添加宝宝'}
          onClose={() => setDialog(undefined)}
        >
          <BabyForm initial={dialog.initial} onSave={saveBaby} />
        </Sheet>
      )}

      {dialog?.type === 'babyGroupManager' && (
        <Sheet
          title="宝宝分组"
          subtitle="多宝同记"
          onClose={() => setDialog(undefined)}
        >
          {state.babies.length < 2 ? (
            <>
              <Words muted>添加至少两位宝宝后，可以建立同记分组。</Words>
              <Button
                label="添加宝宝"
                tone="primary"
                onPress={() => setDialog({ type: 'baby' })}
              />
            </>
          ) : (
            <>
              {groups.length > 0 ? (
                <BabyGroupRows
                  babies={state.babies}
                  groups={groups}
                  activeId={activeGroup?.id}
                  onSelect={id => {
                    selectGroup(id);
                    setDialog(undefined);
                  }}
                  onEdit={initial => setDialog({ type: 'babyGroup', initial })}
                />
              ) : (
                <Words muted>
                  选择常一起照护的宝宝，新建后可从首页切换分组。
                </Words>
              )}
              <Button
                label="新建分组"
                tone="primary"
                onPress={() => setDialog({ type: 'babyGroup' })}
              />
            </>
          )}
        </Sheet>
      )}

      {dialog?.type === 'babyGroup' && (
        <Sheet
          compactHeader
          title={dialog.initial ? '编辑宝宝分组' : '新建宝宝分组'}
          onClose={returnToBabyGroups}
        >
          <BabyGroupForm
            babies={state.babies}
            today={today}
            initial={dialog.initial}
            onSave={saveBabyGroup}
            onDelete={
              dialog.initial
                ? () => deleteBabyGroup(dialog.initial!)
                : undefined
            }
          />
        </Sheet>
      )}

      {dialog?.type === 'familyGroup' && dialog.page === 'review' && (
        <FamilyDayReview
          data={state}
          sync={familySync}
          initialHistory={dialog.reviewHistory}
          onClose={() => {
            familySync.clearError();
            setDialog({ type: 'familyGroup' });
          }}
        />
      )}

      {dialog?.type === 'familyGroup' && dialog.page !== 'review' && (
        <Sheet
          title={
            dialog.addingBaby ? '添加宝宝' :
            dialog.page === 'settings' ? '家庭设置' :
            dialog.page === 'shareInvite' ? '分享家庭邀请' :
            dialog.page === 'invite' ? '邀请家人' :
            dialog.page === 'create' ? '创建家庭组' :
            guestFamily?.name ?? settings.familyGroup?.name ?? '开启家庭协作'
          }
          compactHeader
          compactContent={dialog.page === 'shareInvite'}
          expanded={!dialog.page && (guestFamily ? guestFamily.status === 'joined' : !!settings.familyGroup)}
          subtitle={dialog.page === 'shareInvite' ? '发给家人后，请对方复制整段邀请加入。' : undefined}
          headerBadge={!dialog.page && (guestFamily ? guestFamily.status === 'joined' : !!settings.familyGroup) ? (
            <FamilyTag tone="green" icon={<Glyph name="lock" color={theme.green} size={11} />}>
              局域网加密
            </FamilyTag>
          ) : undefined}
          headerAction={!dialog.page && (guestFamily || settings.familyGroup) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="家庭设置"
              onPress={() => {
                familySync.clearError();
                setDialog({ type: 'familyGroup', page: 'settings' });
              }}
              style={{
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
                minHeight: 42, gap: 4, paddingHorizontal: 9, borderRadius: 22,
                backgroundColor: theme.greenSoft,
              }}
            >
              <Glyph name="gear" color={theme.green} size={16} />
              <Words strong size={13} color={theme.green}>设置</Words>
            </Pressable>
          ) : undefined}
          footer={!dialog.page && settings.familyGroup && !guestFamily ? (
            <Button
              label="邀请家人"
              tone="primary"
              icon={<Glyph name="plus" color={theme.onGreen} size={19} />}
              iconPosition="leading"
              disabled={familySync.busy}
              onPress={() => {
                familySync.clearError();
                setDialog({ type: 'familyGroup', page: 'invite' });
              }}
            />
          ) : undefined}
          onClose={() => {
            familySync.clearError();
            if (dialog.addingBaby) {
              setDialog({ ...dialog, addingBaby: false });
              return;
            }
            if (dialog.page === 'shareInvite') {
              setDialog({ type: 'familyGroup', page: 'invite' });
              return;
            }
            setDialog(dialog.page && dialog.page !== 'create' ? { type: 'familyGroup' } : undefined);
          }}
        >
          {(dialog.page === 'invite' || dialog.page === 'shareInvite') && settings.familyGroup && (
            <FamilyInvitePanel
              data={state}
              sync={familySync}
              shareOpen={dialog.page === 'shareInvite'}
              onShareOpen={() => {
                familySync.clearError();
                setDialog({ type: 'familyGroup', page: 'shareInvite' });
              }}
              onShareClose={() => setDialog({ type: 'familyGroup', page: 'invite' })}
            />
          )}
          {(dialog.page === 'create' || (dialog.page === 'settings' && settings.familyGroup && !guestFamily)) && (
            <FamilyGroupForm
              key={dialog.page}
              babies={state.babies}
              initial={dialog.page === 'settings' ? settings.familyGroup : undefined}
              addingBaby={dialog.addingBaby}
              onAddingBabyChange={addingBaby =>
                setDialog(active =>
                  active?.type === 'familyGroup' && active.page === dialog.page
                    ? { ...active, addingBaby }
                    : active,
                )
              }
              onCreateBaby={entry => saveBaby(entry, false)}
              onSave={saveFamilyGroup}
              onDelete={deleteFamilyGroup}
            />
          )}
          {dialog.page === 'settings' && guestFamily && (
            dialog.addingBaby && guestFamily.status === 'joined' ? (
              <FamilyBabyEditor
                shared
                onSave={async entry => {
                  if (!(await saveBaby(entry, false, guestFamily.memberId))) return false;
                  setDialog(active =>
                    active?.type === 'familyGroup' && active.page === 'settings'
                      ? { ...active, addingBaby: false }
                      : active,
                  );
                  return true;
                }}
              />
            ) : (
              <MemberFamilySettings
                babies={state.babies}
                guest={guestFamily}
                busy={familySync.busy}
                onAddBaby={() => setDialog({ type: 'familyGroup', page: 'settings', addingBaby: true })}
                onLeave={() => showNotice(
                  guestFamily.status === 'pending' ? '取消加入' : '退出家庭组',
                  guestFamily.status === 'removed'
                    ? '宝宝档案和照护记录会留在本机。'
                    : '宝宝档案和照护记录会留在本机。连到管理员后会送达退出通知。',
                  [
                    { text: '返回', style: 'cancel' },
                    { text: '确认退出', style: 'destructive', onPress: () => familySync.closeMembership()
                      .then(() => { setDialog(undefined); notify('已退出家庭组'); })
                      .catch(() => notify('未能退出家庭组，请重试')) },
                  ],
                )}
              />
            )
          )}
          {!dialog.page && (guestFamily ? (
            <JoinedFamily
              data={state}
              guest={guestFamily}
              sync={familySync}
              onJoin={() => familySync.closeMembership().then(openJoinFamily).catch(() => {})}
            />
          ) : settings.familyGroup ? (
            <FamilyMembers
              data={state}
              sync={familySync}
              onReview={history => {
                familySync.clearError();
                setDialog({ type: 'familyGroup', page: 'review', reviewHistory: history });
              }}
            />
          ) : (
            <>
              <Card tone="cream">
                <Words strong size={17}>家人已经建好家庭组</Words>
                <Words muted size={13}>扫家人的二维码，或粘贴发来的邀请。</Words>
                <Button label="加入家庭组" tone="primary" onPress={openJoinFamily} />
              </Card>
              <Card>
                <Words strong size={17}>创建新的家庭组</Words>
                <Words muted size={13}>成为管理员，选择要与家人共享的宝宝。</Words>
                <Button label="创建家庭组" onPress={() => setDialog({ type: 'familyGroup', page: 'create' })} />
              </Card>
            </>
          ))}
        </Sheet>
      )}

      {dialog?.type === 'joinFamily' && (
        <Sheet title="加入家庭组" compactHeader onClose={() => setDialog(undefined)}>
          <JoinFamilyForm
            key={dialog.invitationCode}
            initialCode={dialog.invitationCode}
            sync={familySync}
            onJoined={() => setDialog({ type: 'familyGroup' })}
          />
        </Sheet>
      )}

      {dialog?.type === 'batchEdit' && (
        <Sheet
          compactHeader
          title="单独微调"
          onClose={() => setDialog(undefined)}
        >
          {dialog.ids.map(id => {
            const event = state.events.find(
              item => item.id === id && !item.deleted,
            );
            if (!event) return null;
            return (
              <Button
                key={event.id}
                accessibilityLabel={`微调 ${babyNames.get(
                  event.babyId,
                )}，${timeLabel(event.minute, event.precision)}`}
                label={`${babyNames.get(event.babyId)} · ${eventTitle(event)}`}
                subtitle={`${timeLabel(event.minute, event.precision)}${
                  isMilkKind(event.kind) && event.amount !== undefined
                    ? ` · ${event.amount} mL`
                    : ''
                }`}
                onPress={() => openRecord(event, undefined, dialog.ids)}
              />
            );
          })}
        </Sheet>
      )}

      {dialog?.type === 'babyPicker' && baby && (
        <Sheet title="切换宝宝" onClose={() => setDialog(undefined)}>
          <BabyProfileMenu
            babies={state.babies}
            active={members ? undefined : baby}
            today={today}
            onSelect={id => {
              setDialog(undefined);
              if (members || id !== baby.id) {
                selectBaby(id);
              }
            }}
          />
        </Sheet>
      )}

      {dialog?.type === 'babyManager' && (
        <Sheet title="宝宝档案管理" onClose={() => setDialog(undefined)}>
          {state.babies.map(entry => (
            <Card key={entry.id}>
              <View style={[layout.row, layout.space]}>
                <View style={layout.grow}>
                  <Words strong>{babyName(entry)}</Words>
                  <Words muted size={12}>
                    {entry.birth} · {ageLabel(entry.birth, today)}
                  </Words>
                </View>
                <Button
                  label="编辑"
                  pill
                  compact
                  onPress={() => setDialog({ type: 'baby', initial: entry })}
                />
                <Button
                  label="删除"
                  tone="danger"
                  pill
                  compact
                  onPress={() => deleteBaby(entry)}
                />
              </View>
            </Card>
          ))}
          <Button
            label="添加宝宝"
            tone="primary"
            onPress={() => setDialog({ type: 'baby' })}
          />
        </Sheet>
      )}

      {dialog?.type === 'plansManager' && baby && (
        <Sheet
          title={`每日自动记录 · ${activeGroupName ?? babyName(baby)}`}
          onClose={() => setDialog(undefined)}
        >
          {plans.length === 0 && (
            <Words muted>
              可从一条已保存的实录设为每日记录，或点击下方直接新建。
            </Words>
          )}
          {plans.map(plan => (
            <Card key={plan.id}>
              <View style={[layout.row, layout.space]}>
                <View style={layout.grow}>
                  <Words strong>
                    {members ? `${babyNames.get(plan.babyId)} · ` : ''}
                    {plan.title || kinds[plan.kind].label}
                  </Words>
                  <Words muted size={12}>
                    {timeLabel(plan.minute, plan.precision)} · {plan.from} 起
                    {plan.amount ? ` · 计划 ${plan.amount} mL` : ''}
                  </Words>
                </View>
                <Button
                  label="编辑"
                  pill
                  compact
                  onPress={() => setDialog({ type: 'plan', initial: plan })}
                />
                <Button
                  label="停止"
                  pill
                  compact
                  onPress={() =>
                    commit(
                      value => ({
                        ...value,
                        plans: put(value.plans, {
                          ...plan,
                          until: offsetDate(dateKey(), -1),
                        }),
                      }),
                      () => notify('已停止每日记录'),
                    )
                  }
                />
              </View>
            </Card>
          ))}
          <Button
            label="新增每日计划"
            tone="primary"
            onPress={() => setDialog({ type: 'plan', members })}
          />
        </Sheet>
      )}

      {dialog?.type === 'versionInfo' && (
        <VersionInfoDialog
          onClose={() => setDialog(undefined)}
          onTapVersionNumber={() => tapVersionNumber(true)}
        />
      )}

      {dialog?.type === 'familyNetworkLog' && (
        <FamilyNetworkLogSheet
          onDismiss={() => setDialog(undefined)}
          onDisable={() => changeFamilyDiagnostics(false)}
        />
      )}

      {dialog?.type === 'dataManager' && (
        <Sheet
          title="加密备份与数据管理"
          subtitle="所有记录均以 SQLCipher 本地加密保存，离线可用"
          onClose={() => setDialog(undefined)}
        >
          <Button
            label="导出加密备份"
            tone="primary"
            onPress={() => openBackup('export')}
          />
          <Button label="从备份恢复" onPress={() => openBackup('import')} />
          <Button
            label="开源许可"
            onPress={() => {
              readLicenses()
                .then(text => setDialog({ type: 'licenses', text }))
                .catch(() => notify('无法读取许可'));
            }}
          />
          <View style={[styles.dangerZone, { borderTopColor: theme.line }]}>
            <Words muted size={12}>
              高危操作：清除后本机所有档案、记录与计划将无法找回
            </Words>
            <Button label="清除本机数据" tone="danger" onPress={resetData} />
          </View>
        </Sheet>
      )}

      {dialog?.type === 'measurement' && measurementBaby && (
        <Sheet
          title={`生长发育 · ${babyName(measurementBaby)}`}
          onClose={() => setDialog(undefined)}
        >
          <MeasurementForm
            babyId={measurementBaby.id}
            initial={dialog.initial}
            onSave={item =>
              commit(
                value => ({
                  ...value,
                  measurements: put(value.measurements, item),
                }),
                () => setDialog(undefined),
              )
            }
          />
        </Sheet>
      )}

      {dialog?.type === 'groupMeasurement' && (
        <Sheet
          title="生长发育"
          headerBadge={<ScopeChip members={dialog.members} />}
          compactHeader
          onClose={() => setDialog(undefined)}
        >
          <GroupMeasurementForm
            members={dialog.members}
            onSave={saveGroupMeasurements}
          />
        </Sheet>
      )}

      {dialog?.type === 'gap' && (
        <Sheet title="补记时段" onClose={() => setDialog(undefined)}>
          <TimeRange
            date={dialog.date}
            start={dialog.start}
            end={dialog.end}
            allowMultiple={
              filter !== 'vaccine' &&
              (!members || (filter !== 'sleep' && filter !== 'health'))
            }
            onPick={([slot, ...hoursLeft]) => {
              setDialog({
                type: 'record',
                target: {
                  date: dialog.date,
                  slot,
                  hoursLeft,
                  category: filter === 'all' ? undefined : filter,
                  members,
                },
              });
            }}
          />
        </Sheet>
      )}

      {detailReminder && (
        <Sheet title="待办详情" onClose={() => setDialog(undefined)}>
          <ReminderDetails
            item={detailReminder}
            assignments={detailAssignments}
            babies={reminderBabies}
            today={today}
            saving={savingReminders}
            onComplete={(assignments, completed) =>
              changeReminderCompletion(
                assignments,
                completed,
                detailReminder.batchId ?? detailReminder.id,
              )
            }
            onEdit={() =>
              setDialog({ type: 'reminder', initial: detailReminder })
            }
          />
          {flash?.reminderKey ===
            (detailReminder.batchId ?? detailReminder.id) && (
            <View
              accessibilityLiveRegion="polite"
              style={[layout.row, layout.space]}
            >
              <Words muted size={13}>
                {flash.text}
              </Words>
              {flash.undo && (
                <Button
                  label="撤销"
                  compact
                  pill
                  disabled={savingReminders}
                  onPress={() => {
                    const undo = flash.undo;
                    setFlash(undefined);
                    undo?.();
                  }}
                />
              )}
            </View>
          )}
        </Sheet>
      )}

      {dialog?.type === 'reminder' && (
        <Sheet
          title={editingReminder ? '编辑待办' : '新建宝宝待办'}
          onClose={() =>
            setDialog(
              editingReminder
                ? { type: 'reminderDetail', initial: editingReminder }
                : undefined,
            )
          }
        >
          <ReminderForm
            defaultOwnerIds={reminderOwnerIds}
            babies={reminderProfiles}
            initial={editingReminder}
            recommendation={dialog.recommendation}
            onSave={items =>
              commit(
                value => {
                  const sameTask = (item: Reminder) =>
                    editingReminder?.batchId
                      ? item.batchId === editingReminder.batchId
                      : item.id === editingReminder?.id;
                  const previous = value.reminders.filter(sameTask);
                  const previousByBaby = new Map(
                    previous.map(item => [item.babyId, item]),
                  );
                  const shared = items[0].completionMode === 'shared';
                  const sharedCompleted =
                    previous[0]?.completionMode === 'shared'
                      ? previous.every(item => item.completed)
                      : items.every(
                          item => previousByBaby.get(item.babyId)?.completed,
                        );
                  const updated = items.map(item => {
                    const existing = previousByBaby.get(item.babyId);
                    return {
                      ...item,
                      id: existing?.id ?? item.id,
                      completed: shared ? sharedCompleted : existing?.completed,
                    };
                  });
                  return {
                    ...value,
                    reminders: [
                      ...value.reminders.filter(
                        item =>
                          !sameTask(item) &&
                          (!isUnplannedChecklistRecommendation(item) ||
                            !updated.some(
                              added =>
                                added.babyId === item.babyId &&
                                added.templateKey === item.templateKey,
                            )),
                      ),
                      ...updated,
                    ],
                  };
                },
                () => {
                  setDialog(undefined);
                  if (!editingReminder) setReminderTab('pending');
                  notify('已保存提醒');
                },
              )
            }
            onDelete={() =>
              editingReminder &&
              commit(
                value => ({
                  ...value,
                  reminders: value.reminders.filter(item =>
                    editingReminder.batchId
                      ? item.batchId !== editingReminder.batchId
                      : item.id !== editingReminder.id,
                  ),
                }),
                () => {
                  setDialog(undefined);
                  notify('已删除提醒');
                },
              )
            }
          />
        </Sheet>
      )}

      {dialog?.type === 'record' && (
        <Sheet
          title={
            dialog.fromHomeOther
              ? '其他记录'
              : dialog.target.slot !== undefined || dialog.target.date < today
              ? '补记'
              : '记一笔'
          }
          subtitle={
            dialog.target.slot === undefined
              ? undefined
              : timeLabel(dialog.target.slot * 60, 'hour')
          }
          headerBadge={
            dialog.target.members && (
              <ScopeChip members={dialog.target.members} />
            )
          }
          compactHeader={!!dialog.target.members}
          onClose={() => setDialog(undefined)}
        >
          {(Object.keys(categories) as Category[])
            .filter(
              key =>
                (!dialog.target.category || key === dialog.target.category) &&
                (!dialog.target.hoursLeft?.length ||
                  (key !== 'vaccine' &&
                    (!dialog.target.members ||
                      (key !== 'health' && key !== 'sleep')))),
            )
            .map(key => (
              <View key={key} style={layout.stack}>
                {!dialog.target.category && (
                  <Words strong>{categories[key]}</Words>
                )}
                <View style={layout.wrap}>
                  {kindList
                    .filter(
                      kind =>
                        kinds[kind].category === key &&
                        (!dialog.fromHomeOther || kind !== 'other') &&
                        kindAllowed(kind, dialog.target),
                    )
                    .map(kind => (
                      <Button
                        key={kind}
                        label={kinds[kind].label}
                        pill
                        onPress={() => openEvent(kind, dialog.target)}
                      />
                    ))}
                </View>
              </View>
            ))}
          {dialog.target.members &&
            dialog.target.members.some(
              member => dialog.target.date < member.birth,
            ) && (
              <Words muted size={13}>
                所选日期早于组内宝宝的出生日期，请更换日期。
              </Words>
            )}
          {dialog.fromHomeOther && (
            <Button
              label="自定义记录"
              tone="primary"
              onPress={() => openEvent('other', dialog.target)}
            />
          )}
        </Sheet>
      )}

      {dialog?.type === 'diaper' && baby && (
        <Sheet
          title={dialog.members ? '换尿布' : `换尿布 · ${babyName(baby)}`}
          headerBadge={dialog.members && <ScopeChip members={dialog.members} />}
          compactHeader={!!dialog.members}
          onClose={() => setDialog(undefined)}
        >
          <QuickDiaperGrid
            peeToday={todayStats.pee}
            poopToday={todayStats.poop}
            groupCount={dialog.members?.length}
            onPick={key => recordDiaper(key, closeActiveDialog, dialog.members)}
            onOpenDetail={() =>
              openEvent(
                'diaper',
                { ...timedTarget('care'), members: dialog.members },
                { showDetails: true },
              )
            }
          />
        </Sheet>
      )}

      {dialog?.type === 'licenses' && (
        <Sheet title="开源许可" onClose={() => setDialog(undefined)}>
          <Words strong>SQLCipher Community Edition</Words>
          <Words>{dialog.text}</Words>
        </Sheet>
      )}

      {dialog?.type === 'precision' && (
        <Sheet title="各类别时间精度" onClose={() => setDialog(undefined)}>
          {kindList
            .filter(
              kind =>
                kind !== 'vaccine' &&
                !!baby &&
                kindAvailable(kind, baby.birth, today),
            )
            .map(kind => (
              <View key={kind} style={layout.stack}>
                <Words strong>{kinds[kind].label}</Words>
                <View style={layout.wrap}>
                  <Button
                    label="默认"
                    pill
                    selected={!settings.perKind[kind]}
                    onPress={() =>
                      changeSettings({
                        perKind: { ...settings.perKind, [kind]: undefined },
                      })
                    }
                  />
                  <Button
                    label="按小时"
                    pill
                    selected={settings.perKind[kind] === 'hour'}
                    onPress={() =>
                      changeSettings({
                        perKind: { ...settings.perKind, [kind]: 'hour' },
                      })
                    }
                  />
                  <Button
                    label="按分钟"
                    pill
                    selected={settings.perKind[kind] === 'minute'}
                    onPress={() =>
                      changeSettings({
                        perKind: { ...settings.perKind, [kind]: 'minute' },
                      })
                    }
                  />
                </View>
              </View>
            ))}
        </Sheet>
      )}

      {dialog?.type === 'plan' && baby && (
        <Sheet
          title="每日计划"
          headerBadge={dialog.members && <ScopeChip members={dialog.members} />}
          compactHeader={!!dialog.members}
          onClose={() => setDialog(undefined)}
        >
          <PlanForm
            babyId={dialog.initial?.babyId ?? dialog.members?.[0].id ?? baby.id}
            birth={
              state.babies.find(
                profile => profile.id === dialog.initial?.babyId,
              )?.birth ??
              dialog.members?.[0].birth ??
              baby.birth
            }
            groupBirths={dialog.members?.map(member => member.birth)}
            initial={dialog.initial}
            recent={recent}
            onSave={plan => {
              const prior = dialog.initial;
              if (dialog.members) {
                const recipients = dialog.members;
                if (pendingGroupRecords.current.has('group-plan')) return;
                pendingGroupRecords.current.add('group-plan');
                let created = 0;
                commit(
                  value => {
                    const profiles = value.babies.filter(profile =>
                      recipients.some(member => member.id === profile.id),
                    );
                    if (
                      profiles.length !== recipients.length ||
                      !canRecordTogether(plan.kind, profiles, plan.from)
                    )
                      return value;
                    const entries = profiles
                      .filter(
                        profile =>
                          !value.plans.some(
                            currentPlan =>
                              !currentPlan.until &&
                              currentPlan.babyId === profile.id &&
                              currentPlan.kind === plan.kind &&
                              currentPlan.minute === plan.minute &&
                              currentPlan.precision === plan.precision &&
                              currentPlan.title === plan.title,
                          ),
                      )
                      .map(profile => ({
                        ...plan,
                        id: newId(),
                        babyId: profile.id,
                      }));
                    created = entries.length;
                    return created
                      ? { ...value, plans: [...value.plans, ...entries] }
                      : value;
                  },
                  () => {
                    if (created) closeActiveDialog();
                    notify(
                      created
                        ? `已为 ${created} 位保存每日计划`
                        : '没有新增计划，请检查日期或现有计划',
                    );
                  },
                ).finally(() =>
                  pendingGroupRecords.current.delete('group-plan'),
                );
                return;
              }
              commit(
                value => ({
                  ...value,
                  plans: [
                    ...(prior
                      ? put(value.plans, {
                          ...prior,
                          until: offsetDate(plan.from, -1),
                        })
                      : value.plans),
                    plan,
                  ],
                }),
                () => {
                  setDialog(undefined);
                  notify('已保存每日计划');
                },
              );
            }}
          />
        </Sheet>
      )}

      {dialog?.type === 'backup' && (
        <Sheet
          title={dialog.mode === 'export' ? '导出加密备份' : '从备份恢复'}
          onClose={() => setDialog(undefined)}
        >
          <Field
            label="备份密码"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <Button
            label={dialog.mode === 'export' ? '选择保存位置' : '选择备份文件'}
            tone="primary"
            disabled={pendingBackup || !password.trim()}
            onPress={() => doBackup(dialog.mode)}
          />
        </Sheet>
      )}

      {dialog?.type === 'history' && (
        <Sheet title="历史补充" onClose={() => setDialog(undefined)}>
          <History
            entries={dialog.entries}
            owners={members ? babyNames : undefined}
            onSave={entries => {
              commit(
                value => ({
                  ...value,
                  events: [
                    ...value.events,
                    ...entries.filter(
                      entry => !value.events.some(item => item.id === entry.id),
                    ),
                  ],
                }),
                () => {
                  setDialog(undefined);
                  notify('已补充记录');
                },
              );
            }}
          />
        </Sheet>
      )}
    </SafeAreaView>
  );
  return (
    <Theme.Provider value={theme}>
      <NoticeContext.Provider value={showNotice}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        {content}
        {notices.active && (
          <NoticeDialog notice={notices.active} close={notices.closeNotice} />
        )}
      </NoticeContext.Provider>
    </Theme.Provider>
  );
}

function History({
  entries,
  owners,
  onSave,
}: {
  entries: CareEvent[];
  owners?: ReadonlyMap<string, string>;
  onSave: (entries: CareEvent[]) => void;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  return (
    <>
      {entries.length === 0 && <Words muted>这一天没有可补充的计划</Words>}
      {entries.map(entry => (
        <Card key={entry.id}>
          <Button
            label={`${
              owners ? (owners.get(entry.babyId) ?? '') + ' · ' : ''
            }${timeLabel(entry.minute, entry.precision)} · ${
              entry.title || kinds[entry.kind].label
            }`}
            selected={chosen.includes(entry.id)}
            onPress={() =>
              setChosen(value =>
                value.includes(entry.id)
                  ? value.filter(id => id !== entry.id)
                  : [...value, entry.id],
              )
            }
          />
          {chosen.includes(entry.id) &&
            (entry.kind === 'bottle' || entry.kind === 'formula') && (
              <>
                <View style={layout.wrap}>
                  {milkPresets.map(amount => (
                    <Button
                      key={amount}
                      label={`${amount} mL`}
                      accessibilityLabel={`${timeLabel(
                        entry.minute,
                        entry.precision,
                      )}，奶量 ${amount} mL`}
                      selected={edits[entry.id] === String(amount)}
                      compact
                      onPress={() =>
                        setEdits(value => ({
                          ...value,
                          [entry.id]: String(amount),
                        }))
                      }
                    />
                  ))}
                </View>
                <Field
                  label="奶量（mL）"
                  value={edits[entry.id] ?? ''}
                  keyboardType="decimal-pad"
                  onChangeText={text =>
                    setEdits(value => ({ ...value, [entry.id]: text }))
                  }
                />
              </>
            )}
        </Card>
      ))}
      {!!error && <Words>{error}</Words>}
      {entries.length > 0 && (
        <Button
          label="确认补充"
          tone="primary"
          disabled={!chosen.length}
          onPress={() => {
            if (
              entries.some(
                entry =>
                  chosen.includes(entry.id) &&
                  (entry.kind === 'bottle' || entry.kind === 'formula') &&
                  (!Number.isFinite(Number(edits[entry.id])) ||
                    Number(edits[entry.id]) <= 0),
              )
            ) {
              setError('请填写所选瓶喂记录的奶量');
              return;
            }
            onSave(
              entries
                .filter(entry => chosen.includes(entry.id))
                .map(entry => ({
                  ...entry,
                  source: 'actual',
                  amount: edits[entry.id]?.trim()
                    ? Number(edits[entry.id])
                    : undefined,
                })),
            );
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  pandaBackdrop: {
    position: 'absolute',
    top: 22,
    right: 0,
    width: 150,
    height: 150,
    opacity: 0.34,
  },
  pandaArt: { width: '100%', height: '100%' },
  recordToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 7,
  },
  recordScope: { flex: 1, minWidth: 72 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reminderPage: { gap: 9 },
  reminderFlash: { marginBottom: 8 },
  reminderConfirmBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 18,
    padding: 8,
    paddingLeft: 12,
    marginHorizontal: 12,
    marginBottom: 8,
  },
  reminderFilters: { gap: 7 },
  recommendationTab: {
    minHeight: 36,
    borderRadius: 99,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  insightSegment: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  insightTab: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 9,
  },
  headerMenuLayer: { zIndex: 1 },
  groupMenuHeading: { paddingHorizontal: 8, paddingVertical: 7 },
  singleMenuHeading: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 5 },
  headerMenu: {
    position: 'absolute',
    padding: 6,
    gap: 5,
    borderRadius: 16,
    borderWidth: 1,
    boxShadow: '0 6px 20px #0C1D1726',
  },
  center: { flex: 1, justifyContent: 'center' },
  navOuter: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    paddingTop: 2,
  },
  nav: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  navItem: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  navLabel: { fontSize: 12.5 },
  navLabelActive: { fontWeight: '800' },
  navLabelIdle: { fontWeight: '600' },
  draftRow: { flexDirection: 'row', gap: 8 },
  flash: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    minHeight: 50,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'flex-end',
  },
  flashText: { flexGrow: 1, flexShrink: 1, fontSize: 14, fontWeight: '600' },
  dangerZone: {
    borderTopWidth: 1,
    paddingTop: 14,
    marginTop: 6,
    gap: 10,
  },
});

export default App;
