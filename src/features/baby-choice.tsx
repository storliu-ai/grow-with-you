import { Pressable, StyleSheet } from 'react-native';
import { babyName, type Baby } from '../domain/records';
import { useTheme, Words } from '../ui/components';
import { BabyAvatar } from './baby-avatar';

export function BabyChoice({
  baby,
  selected,
  onPress,
  compact = false,
  disabled = false,
}: {
  baby?: Baby;
  selected: boolean;
  onPress: () => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const name = baby ? babyName(baby) : '全部';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        !baby && styles.all,
        compact && styles.compact,
        {
          backgroundColor: selected ? theme.greenSoft : theme.card,
          borderColor: selected ? theme.green : theme.line,
          opacity: disabled ? 0.58 : pressed ? 0.78 : 1,
        },
      ]}
    >
      {baby && <BabyAvatar {...baby} name={name} size={compact ? 17 : 30} />}
      <Words
        size={compact || baby ? 11.5 : 13}
        strong={selected || !baby}
        color={selected ? theme.green : theme.ink}
        numberOfLines={1}
      >
        {name}
      </Words>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: {
    width: 62,
    minHeight: 58,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  all: { width: 49 },
  compact: {
    width: 'auto',
    minHeight: 34,
    flexDirection: 'row',
    paddingHorizontal: 9,
    borderRadius: 99,
    gap: 4,
  },
});
