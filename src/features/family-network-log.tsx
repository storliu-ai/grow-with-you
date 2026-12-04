import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  clearFamilyNetworkDiagnostics,
  copyFamilyNetworkDiagnostics,
  readFamilyNetworkDiagnostics,
} from '../storage/family-peer';
import { Words, useTheme } from '../ui/components';
import { Glyph } from '../ui/icons';

type LogEntry = {
  id: string;
  time: string;
  offset?: string;
  title: string;
  detail: string;
};

const timestamp = /^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}(?:\.\d+)?)(?:\s+(Z|[+-]\d{2}:?\d{2}))?\s+(.+)$/;

function parseReport(report: string) {
  const datedEntries: { date: string; entry: LogEntry }[] = [];
  const info: string[] = [];
  let emptyHint = '';
  for (const [index, raw] of report.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    const match = timestamp.exec(line);
    if (match) {
      const [, date, time, offset, body] = match;
      const [title, ...details] = body.split(' · ');
      datedEntries.push({
        date,
        entry: { id: String(index), time, offset, title, detail: details.join(' · ') },
      });
    } else if (line.startsWith('暂无家庭网络日志')) {
      emptyHint = line;
    } else {
      const previous = datedEntries.at(-1)?.entry;
      if (previous) {
        previous.detail += (previous.detail ? '\n' : '') + line;
      } else {
        info.push(line);
      }
    }
  }

  const byDate = new Map<string, LogEntry[]>();
  for (const { date, entry } of datedEntries.reverse()) {
    const sameDay = byDate.get(date);
    if (sameDay) sameDay.push(entry);
    else byDate.set(date, [entry]);
  }
  return {
    count: datedEntries.length,
    sections: Array.from(byDate, ([title, data]) => ({ title, data })),
    info: info.join('\n'),
    emptyHint,
  };
}

function LogRow({ entry }: { entry: LogEntry }) {
  const theme = useTheme();
  const failed =
    /失败|异常|无法|拒绝|未连通|超时/.test(entry.title) ||
    /(?:^| · )原因 /.test(entry.detail) ||
    /响应 (?:invalid|removed|unknown)(?:\s|\/|$)/.test(entry.title);
  const succeeded = /成功|已开启|已响应|响应 (?:preview|accepted|joined|ready)/.test(entry.title);
  const accent = failed ? theme.danger : succeeded ? theme.green : theme.muted;

  return (
    <View style={[
      styles.logRow,
      { borderBottomColor: failed ? theme.dangerTint : theme.line },
      failed && { backgroundColor: theme.dangerTint, borderLeftColor: theme.danger },
    ]}>
      <View style={styles.timeRow}>
        <View style={[styles.dot, { backgroundColor: accent }, !failed && !succeeded && styles.quietDot]} />
        <Text style={[styles.mono, { color: failed ? theme.danger : theme.muted }]}>
          {entry.time}
        </Text>
        {!!entry.offset && (
          <Text style={[styles.offset, { color: failed ? theme.danger : theme.muted }]}>
            {entry.offset}
          </Text>
        )}
      </View>
      <View style={styles.logBody}>
        <Words strong size={14}>{entry.title}</Words>
        {!!entry.detail && (
          <Text
            selectable
            style={[
              styles.mono,
              { color: failed ? theme.danger : theme.muted },
              failed && [
                styles.errorDetail,
                { backgroundColor: theme.card, borderColor: theme.line },
              ],
            ]}
          >
            {entry.detail}
          </Text>
        )}
      </View>
    </View>
  );
}

export function FamilyNetworkLogSheet({
  onDismiss,
  onDisable,
}: {
  onDismiss: () => void;
  onDisable: () => Promise<void>;
}) {
  const theme = useTheme();
  const [working, setWorking] = useState(false);
  const [report, setReport] = useState('');
  const [status, setStatus] = useState('正在读取日志…');
  const { count, sections, info, emptyHint } = useMemo(() => parseReport(report), [report]);
  const surface = theme.isDark ? theme.card : '#FAFCF9';

  const refresh = useCallback(async () => {
    setWorking(true);
    try {
      setReport(await readFamilyNetworkDiagnostics());
      setStatus('');
    } catch {
      setStatus('无法读取家庭网络日志。');
    } finally {
      setWorking(false);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const copy = async () => {
    try {
      await copyFamilyNetworkDiagnostics(report);
      setStatus('已复制日志');
    } catch {
      setStatus('复制失败，请重试。');
    }
  };

  const disable = async () => {
    setWorking(true);
    try {
      await onDisable();
      onDismiss();
    } catch {
      setWorking(false);
      setStatus('无法关闭日志记录，请重试。');
    }
  };

  const clear = async () => {
    setWorking(true);
    try {
      await clearFamilyNetworkDiagnostics();
      setReport('');
      setReport(await readFamilyNetworkDiagnostics());
      setStatus('已清空日志');
    } catch {
      setStatus('无法清空日志或更新显示，请重试。');
    } finally {
      setWorking(false);
    }
  };

  const close = () => {
    if (!working) onDismiss();
  };

  return (
    <Modal transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
        <Pressable accessible={false} onPress={close} style={styles.backdrop} />
        <SafeAreaView
          edges={['bottom']}
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: surface, borderColor: theme.summaryBorder }]}
        >
          <View style={[styles.handle, { backgroundColor: theme.summaryBorder }]} />
          <View style={[styles.header, { borderBottomColor: theme.summaryBorder }]}>
            <View style={styles.headerText}>
              <View style={styles.headingRow}>
                <Words heading strong size={21}>家庭网络日志</Words>
                <View style={[styles.badge, { backgroundColor: theme.greenSoft }]}>
                  <View style={[styles.dot, { backgroundColor: theme.green }]} />
                  <Words strong size={12} color={theme.green}>记录中</Words>
                </View>
              </View>
              <Words muted size={13}>共 {count} 条记录 · 仅保存在本机</Words>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="关闭"
              disabled={working}
              onPress={close}
              style={({ pressed }) => [
                styles.dismiss,
                { backgroundColor: theme.summaryBg },
                pressed && styles.pressed,
              ]}
            >
              <Glyph name="close" size={21} color={theme.muted} />
            </Pressable>
          </View>

          <View style={styles.content}>
            <View style={styles.toolbar}>
              <View style={styles.toolbarTitle}>
                <Words heading strong size={15}>诊断记录</Words>
                <Words muted size={13}>最新在前</Words>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="刷新日志"
                disabled={working}
                onPress={refresh}
                style={({ pressed }) => [
                  styles.tool,
                  { backgroundColor: theme.card, borderColor: theme.summaryBorder },
                  (working || pressed) && styles.pressed,
                ]}
              >
                <Glyph name="refresh" size={20} color={theme.ink} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="复制日志"
                disabled={working || !report}
                onPress={copy}
                style={({ pressed }) => [
                  styles.tool,
                  { backgroundColor: theme.green, borderColor: theme.green },
                  (working || !report || pressed) && styles.pressed,
                ]}
              >
                <Glyph name="copy" size={19} color={theme.onGreen} />
              </Pressable>
            </View>
            {!!status && (
              <View style={styles.feedback} accessibilityLiveRegion="polite">
                <Words muted size={12}>{status}</Words>
              </View>
            )}
            <SectionList
              sections={sections}
              stickySectionHeadersEnabled={false}
              keyExtractor={entry => entry.id}
              renderItem={({ item }) => <LogRow entry={item} />}
              renderSectionHeader={({ section }) => (
                <View style={[styles.dateHeader, { backgroundColor: theme.summaryBg, borderColor: theme.summaryBorder }]}>
                  <Text style={[styles.dateText, { color: theme.muted }]}>{section.title}</Text>
                </View>
              )}
              ListEmptyComponent={report ? (
                <View style={styles.listNote}>
                  <Words muted size={13}>{emptyHint || '暂无诊断记录。'}</Words>
                </View>
              ) : undefined}
              ListFooterComponent={info ? (
                <View style={[styles.listNote, { backgroundColor: theme.summaryBg }]}>
                  <Words strong size={12}>报告信息</Words>
                  <Text selectable style={[styles.mono, { color: theme.muted }]}>{info}</Text>
                </View>
              ) : undefined}
              style={[styles.list, { backgroundColor: theme.event, borderColor: theme.summaryBorder }]}
            />
          </View>

          <View style={[styles.footer, { borderTopColor: theme.summaryBorder }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="清空日志"
              disabled={working}
              onPress={clear}
              style={({ pressed }) => [
                styles.footerButton,
                styles.clearButton,
                { backgroundColor: theme.card, borderColor: theme.summaryBorder },
                (working || pressed) && styles.pressed,
              ]}
            >
              <Glyph name="trash" size={17} color={theme.muted} />
              <Words strong size={14}>清空日志</Words>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="关闭开发者模式"
              disabled={working}
              onPress={disable}
              style={({ pressed }) => [
                styles.footerButton,
                styles.disableButton,
                { backgroundColor: theme.dangerTint, borderColor: theme.dangerTint },
                (working || pressed) && styles.pressed,
              ]}
            >
              <Glyph name="power" size={17} color={theme.danger} />
              <Words strong size={14} color={theme.danger}>关闭开发者模式</Words>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1 },
  sheet: {
    width: '100%', maxWidth: 620, height: '95%', alignSelf: 'center',
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth, overflow: 'hidden',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: 10 },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 13, paddingBottom: 14, borderBottomWidth: 1,
  },
  headerText: { flex: 1, gap: 4 },
  headingRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 16, paddingHorizontal: 9, paddingVertical: 3 },
  dismiss: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  content: { flex: 1, minHeight: 0, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 13 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 11 },
  toolbarTitle: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 7 },
  tool: { width: 42, height: 42, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: 13 },
  feedback: { marginBottom: 8 },
  list: { flex: 1, borderWidth: 1, borderRadius: 17, overflow: 'hidden' },
  dateHeader: { paddingHorizontal: 14, paddingVertical: 6, borderBottomWidth: 1 },
  dateText: { fontFamily: 'monospace', fontWeight: '700', fontSize: 12 },
  logRow: { borderBottomWidth: 1, borderLeftWidth: 3, borderLeftColor: 'transparent', paddingVertical: 10, paddingLeft: 12, paddingRight: 14, gap: 3 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  quietDot: { opacity: 0.65 },
  logBody: { paddingLeft: 12, gap: 3 },
  mono: { fontFamily: 'monospace', fontSize: 12, lineHeight: 17 },
  offset: { fontFamily: 'monospace', fontSize: 10 },
  errorDetail: { borderWidth: 1, borderRadius: 9, paddingVertical: 6, paddingHorizontal: 9, marginTop: 4 },
  listNote: { padding: 14, gap: 4 },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, borderTopWidth: 1 },
  footerButton: {
    minHeight: 46, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center',
    paddingVertical: 8, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1,
  },
  clearButton: { flex: 0.85 },
  disableButton: { flex: 1.15 },
  pressed: { opacity: 0.55 },
});
