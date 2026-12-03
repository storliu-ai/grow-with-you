import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { AppTheme } from './components';

export function createDaylightGlassTheme(base: AppTheme): AppTheme {
  return {
    ...base,
    glass: true,
    card: '#FFFFFFB8',
    event: '#FFFFFFCC',
    surfaceSoft: base.isPanda ? '#EDF7E6D6' : '#EDF6F4D6',
    greenSoft: base.isPanda ? '#D8EDCDEC' : '#DEF5EAEC',
    tinted: base.isPanda ? '#DCF0D1C9' : '#DFF7EAC9',
    line: '#FFFFFFED',
    cream: '#FFF2D9D9',
    creamBorder: '#FFFAEDF5',
    lilac: '#EDE5F8CC',
    lilacBorder: '#FAF5FFED',
    mint: base.isPanda ? '#DCF1DDD9' : '#DAF4ECD9',
    summaryBg: base.isPanda ? '#DEF1D6D5' : '#DEF5EAD5',
    summaryBorder: '#F9FFFBF5',
    overlay: '#183B345C',
  };
}

const skyLayers = [
  { id: 'daylightMint', cx: '5%', cy: '10%', rx: '97%', ry: '38%' },
  { id: 'daylightGold', cx: '97%', cy: '34%', rx: '76%', ry: '30%' },
  { id: 'daylightLilac', cx: '4%', cy: '73%', rx: '88%', ry: '33%' },
  { id: 'daylightTeal', cx: '98%', cy: '98%', rx: '80%', ry: '23%' },
] as const;

const warmLight = ['#B8EADB', '#F4DDAA', '#CCC2EE', '#A5DFDD'];
const bambooLight = ['#AFE0C3', '#F0D39A', '#D4CAED', '#B0DDC9'];

export function DaylightBackdrop({ panda }: { panda: boolean }) {
  const colors = panda ? bambooLight : warmLight;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Svg width="100%" height="100%">
        <Defs>
          {skyLayers.map(({ id, ...position }, index) => (
            <RadialGradient key={id} id={id} {...position}>
              <Stop offset="0%" stopColor={colors[index]} stopOpacity={0.94} />
              <Stop offset="45%" stopColor={colors[index]} stopOpacity={0.64} />
              <Stop offset="100%" stopColor={colors[index]} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {skyLayers.map(({ id }) => (
          <Rect key={id} width="100%" height="100%" fill={`url(#${id})`} />
        ))}
      </Svg>
    </View>
  );
}

const tints = {
  mint: 'linear-gradient(to bottom right, #EDFFFABD, #D1F3EB8A)',
  cream: 'linear-gradient(to bottom right, #FFFEF8BD, #FCE3B38A)',
  lilac: 'linear-gradient(to bottom right, #FCF9FFBD, #DFD3F58A)',
};

export type GlassTone = keyof typeof tints;

export const GlassTint = memo(function GlassTintView({
  tone,
  radius = 18,
}: {
  tone: GlassTone;
  radius?: number;
}) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.tint,
        { borderRadius: radius, experimental_backgroundImage: tints[tone] },
      ]}
    />
  );
});

export const glassStyles = StyleSheet.create({
  raised: {
    borderTopColor: '#FFFFFF',
    borderLeftColor: '#FFFFFFE0',
    boxShadow: '0 7px 19px #344D481C',
  },
  floating: {
    borderTopColor: '#FFFFFF',
    borderLeftColor: '#FFFFFFF2',
    boxShadow: '0 10px 26px #344D4824',
  },
});

const styles = StyleSheet.create({
  tint: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
});
