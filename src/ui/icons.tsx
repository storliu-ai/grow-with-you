import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Category } from '../domain/records';
import { useTheme } from './components';

const paths = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-5h4v5h5V10',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0',
  group:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M10 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm7 0a4 4 0 0 1 0 8',
  chart: 'M4 20h16M6 16v-4m6 4V8m6 8V4',
  timeline: 'M4 5h1m-1 7h1m-1 7h1m4-14h11M9 12h11M9 19h11',
  milk: 'M9 7V5a3 3 0 0 1 6 0v2M7 7h10v4H7zM8 11v9a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-9m-3 4h3m-3 3h3',
  moon: 'M20.8 15.4A9 9 0 0 1 8.6 3.2 9 9 0 1 0 20.8 15.4Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  bell: 'M5 17h14l-2-3v-4a5 5 0 0 0-10 0v4l-2 3Zm5 3a2 2 0 0 0 4 0',
  bellOff:
    'm3 3 18 18M7 7a5 5 0 0 0-1 3v4l-2 3h13M9 20a2 2 0 0 0 4 0m5-7v-3a5 5 0 0 0-8-4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2',
  alarm:
    'M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 9v4l2.5 1.5M4 6l3-3m10 0 3 3',
  calendar:
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm3-2v4m8-4v4M3 10h18',
  diaper: 'M3 6h18v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8V6Zm0 4h4l2 3m12-3h-4l-2 3',
  drop: 'M12 3c-2 4-6 7.3-6 11a6 6 0 0 0 12 0c0-3.7-4-7-6-11Z',
  stool:
    'M7 12c0-2 2-3 4-3 1-1 1-2 1-4 4 1 6 4 5 7a3 3 0 0 1 2 4 2 2 0 0 1 0 4H5a2 2 0 0 1 0-4 3 3 0 0 1 2-4Zm0 0h10M5 16h14',
  health: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  vaccine: 'M17 3l4 4m-2-2-4 4m-2-2 4 4m-3-3-8 8v3h3l8-8M6 19l-3 3m7-11 3 3',
  repeat: 'M20 7H7l-3 3m16-3-3-3m-13 13h13l3-3m-16 3 3 3',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  check: 'm5 12 4 4L19 6',
  copy: 'M9 9h11v12H9zM15 9V3H4v12h5',
  refresh: 'M20 11a8 8 0 1 0-2.4 6M20 4v7h-7',
  trash: 'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5',
  power: 'M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0',
  wifi: 'M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0m-4 4h.01',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  scan: 'M8 4H4v4m12-4h4v4m0 8v4h-4m-8 0H4v-4M4 12h16',
  chevronDown: 'm6 9 6 6 6-6',
  gear: 'm10 2-1 3-2 1-3-.5-2 3 2 2v3l-2 2 2 3 3-.5 2 1 1 3h4l1-3 2-1 3 .5 2-3-2-2v-3l2-2-2-3-3 .5-2-1-1-3Zm6 10a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  lock: 'M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  edit: 'm4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4',
  settings: 'M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-5 1v4',
} as const;

type GlyphProps = { color: string; size?: number };

export function Glyph({
  name,
  color,
  size = 20,
}: GlyphProps & { name: keyof typeof paths }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessible={false}
      importantForAccessibility="no"
    >
      <Path
        d={paths[name]}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export const DiaperGlyph = (props: GlyphProps) => (
  <Glyph name="diaper" {...props} />
);
export const ProfileGlyph = (props: GlyphProps) => (
  <Glyph name="profile" size={18} {...props} />
);
export const ChartGlyph = (props: GlyphProps) => (
  <Glyph name="chart" size={18} {...props} />
);
export const HomeGlyph = (props: GlyphProps) => (
  <Glyph name="home" size={18} {...props} />
);
export const TimelineGlyph = (props: GlyphProps) => (
  <Glyph name="timeline" size={18} {...props} />
);

const categoryGlyph = {
  feeding: 'milk',
  sleep: 'moon',
  care: 'diaper',
  health: 'health',
  vaccine: 'vaccine',
} as const;

export function CategoryIcon({
  category,
  size = 16,
}: {
  category: Category;
  size?: number;
}) {
  const theme = useTheme();
  return <Glyph name={categoryGlyph[category]} size={size} color={theme.ink} />;
}

export function MiniPandaFace({
  size = 24,
  sleepy = false,
}: {
  size?: number;
  sleepy?: boolean;
}) {
  const s = size / 28;
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <View style={[styles.pandaWrap, { transform: [{ scale: s }] }]}>
        <View style={[styles.pandaEar, styles.pandaEarL]} />
        <View style={[styles.pandaEar, styles.pandaEarR]} />
        <View style={styles.pandaHead}>
          <View style={styles.pandaEyesRow}>
            <View style={[styles.pandaPatch, styles.pandaPatchL]}>
              {sleepy ? (
                <View style={styles.sleepEyeArc} />
              ) : (
                <View style={styles.pandaPupil} />
              )}
            </View>
            <View style={[styles.pandaPatch, styles.pandaPatchR]}>
              {sleepy ? (
                <View style={styles.sleepEyeArc} />
              ) : (
                <View style={styles.pandaPupil} />
              )}
            </View>
          </View>
          <View style={styles.pandaNose} />
          <View style={[styles.pandaBlush, styles.pandaBlushL]} />
          <View style={[styles.pandaBlush, styles.pandaBlushR]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  pandaWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pandaEar: {
    position: 'absolute',
    top: 2,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#2A322E',
  },
  pandaEarL: { left: 2 },
  pandaEarR: { right: 2 },
  pandaHead: {
    width: 22,
    height: 20,
    marginTop: 4,
    borderRadius: 11,
    backgroundColor: '#FFFDF9',
    borderWidth: 1.6,
    borderColor: '#2A322E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pandaEyesRow: { flexDirection: 'row', gap: 4, marginTop: 1 },
  pandaPatch: {
    width: 6,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#2A322E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pandaPatchL: { transform: [{ rotate: '-12deg' }] },
  pandaPatchR: { transform: [{ rotate: '12deg' }] },
  pandaPupil: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
  sleepEyeArc: {
    width: 4,
    height: 1.5,
    borderRadius: 1,
    backgroundColor: '#FFFDF9',
  },
  pandaNose: {
    width: 3,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#2A322E',
    marginTop: 1,
  },
  pandaBlush: {
    position: 'absolute',
    bottom: 3,
    width: 3.5,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#F6B2AE',
  },
  pandaBlushL: { left: 2 },
  pandaBlushR: { right: 2 },
});
