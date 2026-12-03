import { StyleSheet, View } from 'react-native';
import type { RecommendationTag } from '../domain/child-checklist';
import { useTheme, Words } from '../ui/components';

export function ReminderTag({ tag }: { tag: RecommendationTag }) {
  const theme = useTheme();
  const colors = {
    疫苗: [theme.lilac, theme.plum],
    儿保: [theme.greenSoft, theme.green],
    医保: [theme.mint, theme.mintInk],
    证件: [theme.wakeButton, theme.onWakeButton],
    补贴: [theme.cream, theme.amber],
    日常照护: [theme.dangerTint, theme.danger],
    入托入学: [theme.surfaceSoft, theme.ink],
  };
  const [backgroundColor, color] = colors[tag];
  return (
    <View style={[styles.tag, { backgroundColor }]}>
      <Words strong size={12} color={color}>
        {tag}
      </Words>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    borderRadius: 99,
    paddingHorizontal: 9,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
});
