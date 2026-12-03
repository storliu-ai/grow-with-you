import { Image, StyleSheet, Text, View } from 'react-native';
import type { AvatarKind, Baby } from '../domain/records';
import { useTheme } from '../ui/components';

export const avatarOptions = ['panda', 'kitten', 'puppy', 'horse'] as const;
const avatars = {
  panda: {
    label: '熊猫',
    image: require('../assets/panda.png'),
    bow: require('../assets/panda-bow.png'),
  },
  kitten: {
    label: '小猫',
    image: require('../assets/kitten.png'),
    bow: require('../assets/kitten-bow.png'),
  },
  puppy: {
    label: '小狗',
    image: require('../assets/puppy.png'),
    bow: require('../assets/puppy-bow.png'),
  },
  horse: {
    label: '小马',
    image: require('../assets/horse.png'),
    bow: require('../assets/horse-bow.png'),
  },
};

export const avatarLabel = (avatar: AvatarKind) => avatars[avatar].label;

export function currentAvatar(avatar: Baby['avatar']): AvatarKind | undefined {
  switch (avatar) {
    case 'panda':
    case 'redPanda':
    case 'bear':
      return 'panda';
    case 'kitten':
    case 'rabbit':
      return 'kitten';
    case 'puppy':
    case 'fox':
      return 'puppy';
    case 'horse':
      return 'horse';
    default:
      return undefined;
  }
}

export function BabyAvatar({
  avatar,
  avatarPhoto,
  sex,
  name,
  size = 42,
}: Pick<Baby, 'avatar' | 'avatarPhoto' | 'sex' | 'name'> & { size?: number }) {
  const theme = useTheme();
  const animal = currentAvatar(avatar);
  const art = animal && !avatarPhoto ? avatars[animal] : undefined;
  const frame = { width: size, height: size };
  const circle = { borderRadius: size / 2 };
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.avatar,
        frame,
        circle,
        !art && { backgroundColor: theme.cream },
      ]}
    >
      {avatarPhoto ? (
        <Image
          source={{ uri: `data:image/jpeg;base64,${avatarPhoto}` }}
          style={[frame, circle]}
        />
      ) : art ? (
        <Image source={sex === 'female' ? art.bow : art.image} style={frame} />
      ) : (
        <Text
          style={[
            styles.initials,
            size < 42 && {
              fontSize: Math.min(12, Math.max(8, Math.floor(size * 0.42))),
            },
            { color: theme.amber },
          ]}
          numberOfLines={1}
        >
          {Array.from(name).slice(0, 2).join('')}
        </Text>
      )}
      {sex === 'female' && !art && (
        <View style={[styles.bow, size < 42 && styles.smallBow]}>
          <View style={[styles.loop, styles.leftLoop]} />
          <View style={[styles.loop, styles.rightLoop]} />
          <View style={styles.knot} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontSize: 15, fontWeight: '700' },
  smallBow: {
    top: 2,
    right: 0,
    transform: [{ rotate: '18deg' }, { scale: 0.75 }],
  },
  bow: {
    position: 'absolute',
    top: 5,
    right: 1,
    flexDirection: 'row',
    alignItems: 'center',
    transform: [{ rotate: '18deg' }],
  },
  loop: {
    width: 8,
    height: 9,
    backgroundColor: '#F397B8',
    borderColor: '#A94E71',
    borderWidth: 1,
  },
  leftLoop: {
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    borderTopRightRadius: 3,
  },
  rightLoop: {
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    borderTopLeftRadius: 3,
  },
  knot: {
    position: 'absolute',
    left: 6,
    width: 4,
    height: 5,
    borderRadius: 2,
    backgroundColor: '#FFCEE0',
    borderColor: '#A94E71',
    borderWidth: 1,
  },
});
