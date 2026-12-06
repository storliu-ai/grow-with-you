import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GlassTint, glassStyles, type GlassTone } from './daylight-glass';

export const lightTheme = {
  isDark: false,
  isPanda: false,
  background: '#FAF8F4',
  card: '#FFFFFF',
  surfaceSoft: '#F3F2EC',
  event: '#FFFFFF',
  sleepButton: '#EEE7F6',
  onSleepButton: '#554267',
  wakeButton: '#D4E6F2',
  onWakeButton: '#26475F',
  ink: '#1B2E26',
  muted: '#5D7165',
  green: '#23614C',
  greenSoft: '#E3F1E8',
  onGreen: '#FFFFFF',
  tinted: '#E5F2EA',
  line: '#E6ECE4',
  amber: '#8E5A14',
  amberAccent: '#C7771E',
  cream: '#FFF5E2',
  creamBorder: '#E9C892',
  plum: '#5D477C',
  lilac: '#F3EEF9',
  lilacBorder: '#DDD1EE',
  mint: '#E7F5F2',
  mintInk: '#146359',
  danger: '#C43E37',
  dangerTint: '#FDEBE9',
  planBg: '#FFFBF2',
  planBorder: '#DFB974',
  summaryBg: '#EAF4EE',
  summaryBorder: '#D5E8DC',
  barMilk: '#F3D6A4',
  barMilkToday: '#E5B469',
  barSleep: '#D4C8EB',
  barSleepToday: '#A894CE',
  sleepBannerBg: '#F4EFFB',
  sleepBannerBorder: '#D4C5EB',
  sleepBannerInk: '#281C3E',
  sleepBannerCtaBg: '#2A223A',
  sleepBannerCtaInk: '#FFF7E4',
  overlay: '#0F1D1773',
  shadow: '#1B2E2614',
};

export type AppTheme = typeof lightTheme & { glass?: boolean };

export const darkTheme: AppTheme = {
  isDark: true,
  isPanda: false,
  background: '#242B29',
  card: '#303834',
  surfaceSoft: '#39433E',
  event: '#333D38',
  sleepButton: '#504858',
  onSleepButton: '#EEE5F5',
  wakeButton: '#424F55',
  onWakeButton: '#DEEAED',
  ink: '#ECEDE4',
  muted: '#BDC6BC',
  green: '#B8CDAA',
  greenSoft: '#414F43',
  onGreen: '#293426',
  tinted: '#3B493E',
  line: '#505D54',
  amber: '#E4CAA0',
  amberAccent: '#D3B486',
  cream: '#423A2F',
  creamBorder: '#685943',
  plum: '#D4C6DE',
  lilac: '#433B49',
  lilacBorder: '#61546A',
  mint: '#374B46',
  mintInk: '#BFDDD2',
  danger: '#F0BAAE',
  dangerTint: '#543D39',
  planBg: '#3C382F',
  planBorder: '#705F48',
  summaryBg: '#35433A',
  summaryBorder: '#526352',
  barMilk: '#AD8F63',
  barMilkToday: '#E2C18A',
  barSleep: '#988AA8',
  barSleepToday: '#C8B8D4',
  sleepBannerBg: '#3A3442',
  sleepBannerBorder: '#5E5268',
  sleepBannerInk: '#EEE7F0',
  sleepBannerCtaBg: '#E2D0AC',
  sleepBannerCtaInk: '#3C3225',
  overlay: '#161C1990',
  shadow: '#161C1940',
};

export const pandaBambooTheme: AppTheme = {
  ...lightTheme,
  isDark: false,
  isPanda: true,
  background: '#EDF6EA',
  card: '#FDFEFB',
  surfaceSoft: '#EBF4E8',
  event: '#FDFEFB',
  sleepButton: '#E9E0F3',
  onSleepButton: '#5D4A7C',
  wakeButton: '#D8EBE0',
  onWakeButton: '#1F4D34',
  ink: '#1F3528',
  muted: '#577261',
  green: '#2A6A47',
  greenSoft: '#DFF0DF',
  onGreen: '#FFFFFF',
  tinted: '#E3F2E2',
  line: '#D6E6D3',
  amber: '#8B5A15',
  amberAccent: '#C98324',
  cream: '#FFF6E1',
  creamBorder: '#E5C88E',
  plum: '#5D4A7C',
  lilac: '#F4F0FA',
  lilacBorder: '#D7C8EC',
  mint: '#E5F4E8',
  mintInk: '#225E3F',
  planBg: '#FFFBF0',
  planBorder: '#DFB974',
  summaryBg: '#E2F2DF',
  summaryBorder: '#C8E2C5',
  barMilk: '#F3D7A6',
  barMilkToday: '#E5B469',
  barSleep: '#B5DEC0',
  barSleepToday: '#6AB483',
  sleepBannerBg: '#F4EFFB',
  sleepBannerBorder: '#D2C3EA',
  sleepBannerInk: '#271D3C',
  sleepBannerCtaBg: '#272E2A',
  sleepBannerCtaInk: '#FFF7E4',
  overlay: '#152C1D68',
  shadow: '#244E3414',
};

export const Theme = createContext<AppTheme>(lightTheme);
export const useTheme = () => useContext(Theme);

export const layout = StyleSheet.create({
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  space: { justifyContent: 'space-between' },
  stack: { gap: 12 },
  section: { gap: 12, marginTop: 8 },
  page: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24, gap: 14 },
});

export function Words({
  children,
  size = 15,
  strong = false,
  muted = false,
  heading = false,
  color,
  numberOfLines,
}: {
  children: ReactNode;
  size?: number;
  strong?: boolean;
  muted?: boolean;
  heading?: boolean;
  color?: string;
  numberOfLines?: number;
}) {
  const t = useTheme();
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      numberOfLines={numberOfLines}
      style={[
        strong && styles.strong,
        { color: color ?? (muted ? t.muted : t.ink), fontSize: size },
      ]}
    >
      {children}
    </Text>
  );
}

export function Card({
  children,
  tone = 'card',
  glassTone,
  dashed = false,
  style,
}: {
  children: ReactNode;
  tone?: 'card' | 'cream' | 'tinted' | 'lilac' | 'mint' | 'summary' | 'plan';
  glassTone?: GlassTone;
  dashed?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const bgMap = {
    card: t.card,
    cream: t.cream,
    tinted: t.tinted,
    lilac: t.lilac,
    mint: t.mint,
    summary: t.summaryBg,
    plan: t.planBg,
  };
  const borderMap = {
    card: t.line,
    cream: t.creamBorder,
    tinted: t.line,
    lilac: t.lilacBorder,
    mint: t.line,
    summary: t.summaryBorder,
    plan: t.planBorder,
  };
  return (
    <View
      style={[
        styles.card,
        dashed && styles.cardDashed,
        {
          backgroundColor: bgMap[tone],
          borderColor: borderMap[tone],
        },
        t.glass && tone !== 'plan'
          ? glassStyles.raised
          : !t.isDark && tone === 'card' && styles.cardElevation,
        style,
      ]}
    >
      {t.glass && glassTone && <GlassTint tone={glassTone} />}
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  tone = 'quiet',
  selected,
  expanded,
  disabled = false,
  fill = false,
  grow = false,
  accessibilityLabel,
  icon,
  iconPosition = 'above',
  compact = false,
  pill = false,
  subtitle,
}: {
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'quiet' | 'danger' | 'sleep' | 'wake' | 'mint';
  selected?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  fill?: boolean;
  grow?: boolean;
  accessibilityLabel?: string;
  icon?: ReactNode;
  iconPosition?: 'above' | 'leading';
  compact?: boolean;
  pill?: boolean;
  subtitle?: string;
}) {
  const t = useTheme();
  const filledTones = {
    primary: { background: t.green, ink: t.onGreen },
    sleep: { background: t.sleepButton, ink: t.onSleepButton },
    wake: { background: t.wakeButton, ink: t.onWakeButton },
    mint: { background: t.mint, ink: t.mintInk },
  };
  const colors =
    tone === 'quiet' || tone === 'danger' ? undefined : filledTones[tone];
  const labelColor =
    colors?.ink ?? (tone === 'danger' ? t.danger : selected ? t.green : t.ink);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (icon ? label : undefined)}
      accessibilityState={{ selected, expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compactButton,
        pill && styles.pillButton,
        !!icon &&
          (iconPosition === 'leading'
            ? styles.inlineIconButton
            : styles.iconButton),
        {
          flex: fill ? 1 : undefined,
          flexGrow: grow ? 1 : undefined,
          minWidth: fill ? 0 : undefined,
          backgroundColor:
            colors?.background ??
            (selected
              ? t.greenSoft
              : tone === 'danger'
              ? t.dangerTint
              : t.card),
          borderColor: selected
            ? t.green
            : tone === 'danger'
            ? t.dangerTint
            : colors?.background ?? t.line,
          opacity: disabled ? 0.48 : pressed ? 0.82 : 1,
          transform: pressed && !disabled ? [{ scale: 0.97 }] : undefined,
        },
      ]}
    >
      {!!icon && <View accessibilityElementsHidden>{icon}</View>}
      {!!label && (
        <Text
          style={[
            styles.buttonLabel,
            pill && styles.pillLabel,
            { color: labelColor },
          ]}
        >
          {label}
        </Text>
      )}
      {!!subtitle && (
        <Text
          numberOfLines={1}
          style={[
            styles.buttonSubtitle,
            { color: colors ? colors.ink : t.muted },
          ]}
        >
          {subtitle}
        </Text>
      )}
    </Pressable>
  );
}

export function PromptInput({
  placeholder,
  onFocus,
  onBlur,
  ...props
}: TextInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      {...props}
      placeholder={focused ? undefined : placeholder}
      onFocus={event => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={event => {
        setFocused(false);
        onBlur?.(event);
      }}
    />
  );
}

export function Field({
  label,
  hideLabel = false,
  ...props
}: TextInputProps & { label: string; hideLabel?: boolean }) {
  const t = useTheme();
  return (
    <View style={styles.field}>
      {!hideLabel && (
        <Words size={13} strong>
          {label}
        </Words>
      )}
      <PromptInput
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        {...props}
        style={[
          styles.input,
          {
            color: t.ink,
            backgroundColor: t.surfaceSoft,
            borderColor: t.line,
          },
          props.style,
        ]}
      />
    </View>
  );
}

export function Sheet({
  title,
  subtitle,
  headerBadge,
  headerAction,
  compactHeader = false,
  compactContent = false,
  expanded = false,
  footer,
  children,
  onClose,
}: {
  title: string;
  subtitle?: string;
  headerBadge?: ReactNode;
  headerAction?: ReactNode;
  compactHeader?: boolean;
  compactContent?: boolean;
  expanded?: boolean;
  footer?: ReactNode;
  children: ReactNode;
  onClose: () => void;
}) {
  const t = useTheme();
  return (
    <Modal
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.overlay, { backgroundColor: t.overlay }]}
      >
        <Pressable accessible={false} onPress={onClose} style={layout.grow} />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            t.glass && styles.glassSheet,
            compactContent && styles.compactSheet,
            expanded && styles.expandedSheet,
            !!footer && styles.sheetWithFooter,
            {
              backgroundColor: t.glass ? '#F7FDF9F2' : t.card,
              borderColor: t.line,
            },
          ]}
        >
          {t.glass && <GlassTint tone="mint" radius={28} />}
          {compactHeader && (
            <View
              style={[
                styles.sheetHandle,
                { backgroundColor: t.glass ? '#57756955' : t.line },
              ]}
            />
          )}
          <View
            style={[
              layout.row,
              layout.space,
              styles.sheetTitle,
              compactContent && styles.compactSheetTitle,
              { borderBottomColor: t.line },
            ]}
          >
            <View style={layout.grow}>
              <View style={headerBadge ? styles.sheetHeadingRow : undefined}>
                <Words heading strong size={20}>
                  {title}
                </Words>
                {headerBadge}
              </View>
              {!!subtitle && (
                <Words muted size={12}>
                  {subtitle}
                </Words>
              )}
            </View>
            {headerAction}
            {compactHeader ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="关闭"
                hitSlop={8}
                onPress={onClose}
                style={({ pressed }) => [
                  styles.sheetDismiss,
                  {
                    backgroundColor: t.surfaceSoft,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Words size={20} color={t.muted}>
                  ×
                </Words>
              </Pressable>
            ) : (
              <Button label="关闭" pill compact onPress={onClose} />
            )}
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.sheetContent,
              expanded && styles.expandedSheetContent,
              compactContent && styles.compactSheetContent,
            ]}
          >
            {children}
          </ScrollView>
          {!!footer && (
            <SafeAreaView
              edges={['bottom']}
              style={[
                styles.sheetFooter,
                {
                  backgroundColor: t.glass ? '#F4FBF8EB' : t.card,
                  borderColor: t.glass ? '#DCE8E2' : t.line,
                },
              ]}
            >
              {footer}
            </SafeAreaView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Drawer({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <Modal
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.drawerOverlay, { backgroundColor: theme.overlay }]}>
        <SafeAreaView
          accessibilityViewIsModal
          style={[styles.drawer, { backgroundColor: theme.card }]}
        >
          <ScrollView contentContainerStyle={styles.sheetContent}>
            {children}
          </ScrollView>
        </SafeAreaView>
        <Pressable accessible={false} onPress={onClose} style={layout.grow} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  strong: { fontWeight: '700' },
  buttonLabel: { fontWeight: '700', fontSize: 14, textAlign: 'center' },
  buttonSubtitle: { fontSize: 10.5, opacity: 0.85, textAlign: 'center' },
  pillButton: {
    minHeight: 36,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },
  pillLabel: { fontSize: 13 },
  card: { padding: 15, borderWidth: 1, borderRadius: 20, gap: 8 },
  cardDashed: { borderStyle: 'dashed' },
  cardElevation: {
    boxShadow: '0 4px 14px #1B2E260D',
  },
  button: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  compactButton: { paddingHorizontal: 8, minWidth: 44 },
  iconButton: { alignItems: 'center', gap: 4, minHeight: 68 },
  inlineIconButton: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  field: { gap: 6 },
  input: {
    minHeight: 48,
    fontSize: 16,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 14,
  },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  drawerOverlay: { flex: 1, flexDirection: 'row' },
  drawer: { width: '78%', maxWidth: 360 },
  sheet: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 640,
    maxHeight: '90%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: 24,
  },
  glassSheet: {
    borderTopWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
    boxShadow: '0 -7px 26px #173D3A38',
  },
  compactSheet: { maxHeight: '64%', paddingBottom: 16 },
  expandedSheet: { height: '90%' },
  sheetWithFooter: { paddingBottom: 0 },
  sheetTitle: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  compactSheetTitle: { paddingTop: 10, paddingBottom: 7, borderBottomWidth: 0 },
  sheetHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 4,
    marginTop: 10,
  },
  sheetDismiss: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 12,
    gap: 13,
  },
  compactSheetContent: { paddingTop: 4, paddingBottom: 10, gap: 11 },
  expandedSheetContent: { flexGrow: 1 },
  sheetFooter: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
