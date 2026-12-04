import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  familyDayRows,
  familyDayVersion,
  familyRecordDescription,
  matchingFamilyDayRows,
  readCaregiverName,
  type DayImportChoice,
  type FamilyDayImport,
  type FamilyDaySelections,
  type FamilyImportDay,
  type ImportRow,
} from '../domain/family-sync';
import {
  dateKey,
  eventTitle,
  formatMinute,
  kinds,
  summarize,
  timeLabel,
  type Baby,
  type CareEvent,
  type Data,
  type Precision,
} from '../domain/records';
import { Button, Card, layout, Sheet, useTheme, Words } from '../ui/components';
import { CategoryIcon, Glyph } from '../ui/icons';
import { FamilyBabyChip, FamilyTag } from './family-members';
import { timelineTime } from './timeline';
import type { useFamilySync } from './use-family-sync';

type ReviewDate = {
  id: string;
  batch: FamilyDayImport;
  day: FamilyImportDay;
  baby?: Baby;
  original: ImportRow[];
  version: string;
  blocked?: 'scope' | 'updated';
};
type TimelineItem = {
  entry: ImportRow;
  minute?: number;
  precision: Precision;
  identity: string;
};
type TimelinePair = {
  family?: TimelineItem;
  member?: TimelineItem;
  time: TimelineItem;
  equal: boolean;
};

function timelineItem(entry: ImportRow): TimelineItem {
  const row = entry.row;
  const minute = 'minute' in row ? row.minute : undefined;
  const precision =
    'precision' in row
      ? row.precision
      : minute === undefined
      ? 'day'
      : 'minute';
  return {
    entry,
    minute: precision === 'day' ? undefined : minute,
    precision,
    identity:
      'kind' in row ? row.kind : 'title' in row ? row.title : entry.table,
  };
}

function sameSlot(left: TimelineItem, right: TimelineItem) {
  if (
    left.entry.table !== right.entry.table ||
    left.identity !== right.identity
  )
    return false;
  if (left.minute === undefined || right.minute === undefined)
    return left.minute === right.minute;
  if (left.minute === right.minute) return true;
  if (left.precision === right.precision) return false;
  const hour = left.precision === 'hour' ? left.minute : right.minute;
  const exact = left.precision === 'hour' ? right.minute : left.minute;
  return exact >= hour && exact < hour + 60;
}

function comparisonTimeline(
  original: ImportRow[],
  incoming: ImportRow[],
): TimelinePair[] {
  const family = original.map(timelineItem);
  const available = new Set(incoming.map(timelineItem));
  const originals = matchingFamilyDayRows(original, incoming);
  const matched = new Map<ImportRow, TimelineItem>();
  for (const right of available) {
    const left = originals.get(right.entry);
    if (!left) continue;
    matched.set(left, right);
    available.delete(right);
  }
  const pairs = family.map<TimelinePair>(left => {
    const match = matched.get(left.entry);
    const right = match ?? [...available].find(item => sameSlot(left, item));
    if (right) available.delete(right);
    const time =
      right?.precision === 'minute' && left.precision === 'hour' ? right : left;
    return {
      family: left,
      member: right,
      time,
      equal: !!match,
    };
  });
  return [
    ...pairs,
    ...[...available].map(member => ({ member, time: member, equal: false })),
  ].sort((a, b) => (a.time.minute ?? 1440) - (b.time.minute ?? 1440));
}

function shortDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  const label = `${month}月${day}日`;
  return year === Number(dateKey().slice(0, 4)) ? label : `${year}年${label}`;
}

function daySummary(rows: ImportRow[], date: string) {
  const { milk } = summarize(
    rows.flatMap(({ row }) => ('source' in row ? [row] : [])),
    date,
  );
  return milk ? `${rows.length} 条 · ${milk} mL` : `${rows.length} 条`;
}

function eventDetails(event: CareEvent, date: string) {
  return [
    timelineTime(event, date),
    event.duration === undefined
      ? undefined
      : `${event.estimatedDuration ? '约 ' : ''}${event.duration} 分钟`,
    event.detail,
    event.note ? `备注 ${event.note}` : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
}

function ComparisonRecord({
  item,
  name,
  side,
  selection,
  shared = false,
  date,
}: {
  item?: TimelineItem;
  name: string;
  side: DayImportChoice;
  selection?: DayImportChoice;
  shared?: boolean;
  date: string;
}) {
  const theme = useTheme();
  const chosen = selection === side;
  const dimmed = !!selection && !chosen && !shared;
  const family = side === 'family';
  const color = family ? theme.green : theme.amber;
  const borderColor = family ? theme.summaryBorder : theme.creamBorder;
  const event = item && 'source' in item.entry.row ? item.entry.row : undefined;
  const amount = event?.amount;
  const unit =
    event?.unit ??
    (event?.kind === 'formula' || event?.kind === 'bottle' ? 'mL' : '');
  const title = event
    ? `${event.kind === 'diaper' ? '换尿布 · ' : ''}${eventTitle(event)}${
        amount === undefined ? '' : ` ${amount}${unit}`
      }`
    : item
    ? familyRecordDescription(item.entry.row)
    : '';
  return (
    <View
      style={[
        styles.record,
        {
          backgroundColor: shared
            ? theme.mint
            : !item || dimmed
            ? family
              ? theme.summaryBg
              : theme.planBg
            : family
            ? theme.greenSoft
            : theme.cream,
          borderColor: shared ? theme.line : borderColor,
        },
        (!item || dimmed) && styles.dashed,
        item &&
          chosen &&
          !shared &&
          (family
            ? { borderRightWidth: 3, borderRightColor: color }
            : { borderLeftWidth: 3, borderLeftColor: color }),
      ]}
    >
      {item ? (
        <>
          <View style={styles.recordTitle}>
            {!!event && (
              <CategoryIcon category={kinds[event.kind].category} size={13} />
            )}
            <View style={layout.grow}>
              <Words strong size={12} muted={dimmed}>
                {title}
              </Words>
            </View>
          </View>
          {!!event && (
            <Words size={11} muted>
              {eventDetails(event, date)}
            </Words>
          )}
          {shared && (
            <Words size={11} color={theme.mintInk}>
              相同记录 · 已合并
            </Words>
          )}
        </>
      ) : (
        <View style={styles.missing}>
          <Words size={11} muted>
            {name}未记
          </Words>
        </View>
      )}
    </View>
  );
}

function ChoiceButton({
  name,
  side,
  selected,
  disabled,
  onPress,
  bulk = false,
}: {
  name: string;
  side: DayImportChoice;
  selected?: boolean;
  disabled: boolean;
  onPress: () => void;
  bulk?: boolean;
}) {
  const theme = useTheme();
  const color = side === 'family' ? theme.green : theme.amber;
  const label = bulk ? `全用${name}` : `采用 ${name}`;
  const foreground = selected
    ? side === 'family'
      ? theme.onGreen
      : theme.card
    : color;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        bulk ? styles.bulkChoice : layout.grow,
        {
          backgroundColor: selected ? color : theme.card,
          borderColor: selected
            ? color
            : side === 'family'
            ? theme.summaryBorder
            : theme.creamBorder,
          opacity: disabled ? 0.5 : pressed ? 0.78 : 1,
        },
      ]}
    >
      {!!selected && <Glyph name="check" color={foreground} size={14} />}
      <View style={styles.choiceLabel}>
        <Words size={12} strong color={foreground}>
          {label}
        </Words>
      </View>
    </Pressable>
  );
}

function ReviewDay({
  entry,
  familyName,
  memberName,
  selection,
  expanded,
  busy,
  toggle,
  choose,
}: {
  entry: ReviewDate;
  familyName: string;
  memberName: string;
  selection?: DayImportChoice;
  expanded: boolean;
  busy: boolean;
  toggle: () => void;
  choose: (side: DayImportChoice) => void;
}) {
  const theme = useTheme();
  const [showMerged, setShowMerged] = useState(false);
  const { day, original, baby, blocked } = entry;
  const timeline = useMemo(
    () => (expanded ? comparisonTimeline(original, day.rows) : []),
    [expanded, original, day.rows],
  );
  const differences = timeline.filter(pair => !pair.equal);
  const mergedCount = timeline.length - differences.length;
  const visibleRows = showMerged ? timeline : differences;
  const mergedLabel = showMerged
    ? '收起已合并记录'
    : `展开 ${mergedCount} 条已合并记录`;
  const pickedName = selection === 'family' ? familyName : memberName;
  const decided = !!day.decision && selection === day.decision.choice;
  return (
    <Card
      style={[
        styles.dateCard,
        selection === 'member' &&
          !blocked && { borderColor: theme.creamBorder },
      ]}
    >
      <View style={[layout.row, layout.space]}>
        <View style={[layout.grow, styles.dateHeading]}>
          <Words heading strong size={15}>
            {shortDate(day.date)}
          </Words>
          {baby && <FamilyBabyChip baby={baby} />}
        </View>
        {blocked ? (
          <FamilyTag tone="amber">
            {blocked === 'scope' ? '已取消共享' : '有新变动'}
          </FamilyTag>
        ) : (
          selection && (
            <FamilyTag tone={selection === 'family' ? 'green' : 'amber'}>
              {decided ? '已采用' : '已选'} · {pickedName}
            </FamilyTag>
          )
        )}
      </View>
      {blocked ? (
        <Words muted size={12}>
          {blocked === 'scope'
            ? '这个宝宝已不在共享范围内。'
            : '当天记录已有新变动，当前数据继续生效。'}
        </Words>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${day.date} ${
            expanded ? '收起对比' : day.decision ? '改选' : '展开对比'
          }`}
          accessibilityState={{ expanded }}
          onPress={() => {
            setShowMerged(false);
            toggle();
          }}
          style={[styles.expandBar, { backgroundColor: theme.surfaceSoft }]}
        >
          <Words strong size={12} color={theme.green}>
            {expanded ? '收起对比' : day.decision ? '改选' : '展开对比'}
          </Words>
          <Glyph name="chevronDown" color={theme.green} size={13} />
        </Pressable>
      )}
      {!expanded && !blocked && (
        <View style={[layout.row, layout.space]}>
          <View style={layout.grow}>
            <Words muted size={11}>
              {familyName} · {daySummary(original, day.date)}
            </Words>
          </View>
          <View style={layout.grow}>
            <Words size={11} color={theme.amber}>
              {memberName} · {daySummary(day.rows, day.date)}
            </Words>
          </View>
        </View>
      )}
      {expanded && !blocked && (
        <>
          <View
            style={[
              styles.timelineRow,
              styles.timelineHeading,
              { backgroundColor: theme.surfaceSoft },
            ]}
          >
            <View
              style={[
                layout.grow,
                styles.sideHeading,
                { backgroundColor: theme.greenSoft },
              ]}
            >
              <Words strong size={12} color={theme.green}>
                {familyName}
              </Words>
            </View>
            <View style={styles.axis}>
              <Words muted size={10}>
                时间线
              </Words>
            </View>
            <View
              style={[
                layout.grow,
                styles.sideHeading,
                { backgroundColor: theme.cream },
              ]}
            >
              <Words strong size={12} color={theme.amber}>
                {memberName}
              </Words>
            </View>
          </View>
          {!!visibleRows.length && (
            <View style={styles.timeline}>
              <View
                pointerEvents="none"
                style={[
                  styles.timelineLine,
                  { backgroundColor: theme.summaryBorder },
                ]}
              />
              {visibleRows.map(({ family, member, time, equal }, index) => (
                <View key={index} style={styles.timelineRow}>
                  {equal ? (
                    <ComparisonRecord
                      item={family}
                      name={familyName}
                      side="family"
                      shared
                      date={day.date}
                    />
                  ) : (
                    <>
                      <ComparisonRecord
                        item={family}
                        name={familyName}
                        side="family"
                        selection={selection}
                        date={day.date}
                      />
                      <View style={styles.axis}>
                        <View
                          style={[
                            styles.timePill,
                            {
                              backgroundColor: theme.card,
                              borderColor:
                                family && member
                                  ? theme.line
                                  : family
                                  ? theme.green
                                  : theme.amberAccent,
                            },
                          ]}
                        >
                          <Words strong size={10}>
                            {time.minute === undefined
                              ? time.precision === 'day'
                                ? '全天'
                                : '未记时间'
                              : time.precision === 'hour'
                              ? timeLabel(time.minute, 'hour').replace(
                                  /:00/g,
                                  '',
                                )
                              : formatMinute(time.minute)}
                          </Words>
                        </View>
                      </View>
                      <ComparisonRecord
                        item={member}
                        name={memberName}
                        side="member"
                        selection={selection}
                        date={day.date}
                      />
                    </>
                  )}
                </View>
              ))}
            </View>
          )}
          {!!mergedCount && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={mergedLabel}
              accessibilityState={{ expanded: showMerged }}
              onPress={() => setShowMerged(current => !current)}
              style={styles.mergedToggle}
            >
              <Words size={12} muted>
                {mergedLabel}
              </Words>
              <View style={showMerged && styles.arrowUp}>
                <Glyph name="chevronDown" color={theme.muted} size={13} />
              </View>
            </Pressable>
          )}
          <View style={styles.timelineRow}>
            <ChoiceButton
              name={familyName}
              side="family"
              selected={selection === 'family'}
              disabled={busy}
              onPress={() => choose('family')}
            />
            <ChoiceButton
              name={memberName}
              side="member"
              selected={selection === 'member'}
              disabled={busy}
              onPress={() => choose('member')}
            />
          </View>
        </>
      )}
    </Card>
  );
}

export function FamilyDayReview({
  data,
  sync,
  initialHistory,
  onClose,
}: {
  data: Data;
  sync: ReturnType<typeof useFamilySync>;
  initialHistory?: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState<string | null>();
  const [selections, setSelections] = useState<FamilyDaySelections>({});
  const nickname = readCaregiverName(
    data.settings[0]?.familyGroup?.caregiverName,
  );
  const familyName = nickname ? `${nickname}（家庭）` : '家庭';
  const dates = useMemo<ReviewDate[]>(() => {
    const prefs = data.settings[0];
    const allowed = new Set(prefs?.familyGroup?.babyIds);
    return (prefs?.familyHost?.dayImports ?? []).flatMap(batch =>
      [...batch.days]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(day => {
          const current = familyDayRows(data, day.babyId, day.date);
          const version = familyDayVersion(current);
          return {
            id: JSON.stringify([batch.id, day.key]),
            batch,
            day,
            version,
            baby: data.babies.find(baby => baby.id === day.babyId),
            original: day.decision?.original ?? current,
            blocked: !allowed.has(day.babyId)
              ? ('scope' as const)
              : day.decision && version !== day.decision.applied
              ? ('updated' as const)
              : undefined,
          };
        }),
    );
  }, [data]);
  const pending = dates.filter(({ day }) => !day.decision);
  const resolved = dates.filter(({ day }) => day.decision);
  const history = !!initialHistory || (!pending.length && !!resolved.length);
  const visible = history ? resolved : pending;
  const active =
    expanded === undefined
      ? !history && pending.find(entry => !entry.blocked)?.id
      : expanded;
  const selected = visible.filter(entry => {
    const choice = selections[entry.id];
    return (
      !entry.blocked &&
      choice?.version === entry.version &&
      choice.choice !== entry.day.decision?.choice
    );
  });
  const familyCount = selected.filter(
    entry => selections[entry.id].choice === 'family',
  ).length;
  const stale = visible.some(
    entry =>
      selections[entry.id] && selections[entry.id].version !== entry.version,
  );
  const batches = new Set(visible.map(entry => entry.batch));

  const choose = (entries: ReviewDate[], choice: DayImportChoice) => {
    sync.clearError();
    setSelections(previous => {
      const next = { ...previous };
      for (const entry of entries) {
        for (const other of dates) {
          if (other.day.key === entry.day.key) delete next[other.id];
        }
        if (entry.day.decision?.choice !== choice)
          next[entry.id] = { choice, version: entry.version };
      }
      return next;
    });
  };
  const confirm = async () => {
    const submissions = new Map<string, FamilyDaySelections>();
    for (const entry of selected) {
      const batch = submissions.get(entry.batch.id) ?? {};
      batch[entry.day.key] = selections[entry.id];
      submissions.set(entry.batch.id, batch);
    }
    if (
      await sync.resolveDays(
        [...submissions].map(([batchId, choices]) => ({
          batchId,
          selections: choices,
        })),
      )
    ) {
      const confirmedIds = new Set(selected.map(entry => entry.id));
      setSelections(previous =>
        Object.fromEntries(
          Object.entries(previous).filter(([id]) => !confirmedIds.has(id)),
        ),
      );
      setExpanded(undefined);
    }
  };

  return (
    <Sheet
      title={history ? '核对历史' : '按日期核对'}
      subtitle={
        history ? undefined : '相同记录自动合并，有差异的日期按整天选择。'
      }
      compactHeader
      expanded
      onClose={onClose}
      footer={
        (history ? selected.length > 0 : pending.length > 0) && (
          <View style={layout.row}>
            <View accessibilityLiveRegion="polite" style={layout.grow}>
              <Words strong size={13}>
                {history
                  ? `改选 ${selected.length} 个日期`
                  : `已选 ${selected.length} / ${pending.length} 个日期`}
              </Words>
              <Words muted size={11}>
                {selected.length
                  ? `${familyName} ${familyCount} 天 · 成员 ${
                      selected.length - familyCount
                    } 天`
                  : '请选择当天采用的记录'}
              </Words>
            </View>
            <Button
              label={
                selected.length
                  ? `确认所选（${selected.length} 天）`
                  : '确认所选'
              }
              tone="primary"
              compact
              disabled={!selected.length || sync.busy}
              onPress={confirm}
            />
          </View>
        )
      }
    >
      {!!(sync.error || stale) && (
        <Card tone="cream" style={styles.dateCard}>
          <Words size={13} color={theme.amber}>
            {sync.error || '当天记录有新变动，请重新选择。'}
          </Words>
        </Card>
      )}
      {!visible.length && (
        <Card style={styles.dateCard}>
          <Words muted>{history ? '暂无核对历史' : '所有日期均已核对'}</Words>
        </Card>
      )}
      {[...batches].map(batch => {
        const entries = visible.filter(entry => entry.batch === batch);
        const available = entries.filter(entry => !entry.blocked);
        return (
          <View key={batch.id} style={styles.batch}>
            {!history && (
              <Card tone="summary" style={styles.batchHeader}>
                <View style={styles.batchTitle}>
                  <Words strong size={14}>
                    {batch.member}提交的旧记录
                  </Words>
                  <Words size={11} muted>
                    {entries.length} 个日期待核对
                  </Words>
                </View>
                {!!available.length && (
                  <View style={styles.bulk}>
                    <ChoiceButton
                      name={nickname || '家庭'}
                      side="family"
                      bulk
                      disabled={sync.busy}
                      onPress={() => choose(available, 'family')}
                    />
                    <ChoiceButton
                      name={batch.member}
                      side="member"
                      bulk
                      disabled={sync.busy}
                      onPress={() => choose(available, 'member')}
                    />
                  </View>
                )}
              </Card>
            )}
            {entries.map(entry => (
              <ReviewDay
                key={entry.id}
                entry={entry}
                selection={
                  selections[entry.id]?.version === entry.version
                    ? selections[entry.id].choice
                    : entry.day.decision?.choice
                }
                familyName={familyName}
                memberName={batch.member}
                busy={sync.busy}
                expanded={active === entry.id}
                toggle={() =>
                  setExpanded(active === entry.id ? null : entry.id)
                }
                choose={choice => choose([entry], choice)}
              />
            ))}
          </View>
        );
      })}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  batch: { gap: 9 },
  batchHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 15,
  },
  batchTitle: { flexGrow: 1, flexShrink: 1, flexBasis: 112, minWidth: 0 },
  bulk: {
    flexDirection: 'row',
    maxWidth: '100%',
    marginLeft: 'auto',
    gap: 6,
  },
  dateCard: { padding: 10, gap: 9, borderRadius: 17 },
  dateHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  expandBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    minHeight: 34,
    borderRadius: 8,
  },
  mergedToggle: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  arrowUp: { transform: [{ rotate: '180deg' }] },
  timeline: { gap: 6 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  timelineLine: {
    position: 'absolute',
    left: '50%',
    width: 1,
    top: 14,
    bottom: 14,
  },
  timelineHeading: { padding: 6, borderRadius: 9 },
  sideHeading: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6 },
  axis: { width: 50, alignItems: 'center', justifyContent: 'center' },
  timePill: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 3,
  },
  record: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    padding: 6,
    gap: 3,
  },
  recordTitle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dashed: { borderStyle: 'dashed' },
  missing: { alignItems: 'center' },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 43,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  bulkChoice: { flexShrink: 1, minWidth: 0, minHeight: 36, borderRadius: 20 },
  choiceLabel: { flexShrink: 1 },
});
