import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Button, layout, useTheme, Words } from './components';
import { Glyph } from './icons';

type NoticeAction = {
  text: string;
  style?: 'cancel' | 'destructive';
  onPress?: () => void;
};
type NoticeOptions = {
  cancelable?: boolean;
  onDismiss?: () => void;
  icon?: 'moon';
};
type Notice = {
  title: string;
  message?: string;
  actions?: NoticeAction[];
  options?: NoticeOptions;
};
type ShowNotice = (
  title: string,
  message?: string,
  actions?: NoticeAction[],
  options?: NoticeOptions,
) => void;

export const NoticeContext = createContext<ShowNotice>(() => {});
export const useNotice = () => useContext(NoticeContext);

export function useNoticeQueue() {
  const queue = useRef<Notice[]>([]);
  const [active, setActive] = useState<Notice>();
  const showNotice = useCallback<ShowNotice>(
    (title, message, actions, options) => {
      const notice = { title, message, actions, options };
      queue.current.push(notice);
      if (queue.current.length === 1) {
        Keyboard.dismiss();
        setActive(notice);
      }
    },
    [],
  );
  const closeNotice = (notice: Notice, action?: NoticeAction) => {
    if (queue.current[0] !== notice) {
      return;
    }
    queue.current.shift();
    setActive(queue.current[0]);
    if (action) {
      action.onPress?.();
    } else {
      notice.options?.onDismiss?.();
    }
  };
  return { active, showNotice, closeNotice };
}

export function NoticeDialog({
  notice,
  close,
}: {
  notice: Notice;
  close: (notice: Notice, action?: NoticeAction) => void;
}) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const actions = notice.actions?.length
    ? notice.actions
    : [{ text: '知道了' }];
  const cancelable = notice.options?.cancelable ?? actions.length === 1;
  const dismiss = () => {
    if (cancelable) {
      close(notice);
    }
  };
  const sideBySide = actions.length === 2 && width / fontScale >= 340;
  return (
    <Modal
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
    >
      <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={dismiss}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: theme.card, borderColor: theme.line },
          ]}
        >
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            {notice.options?.icon === 'moon' && (
              <View
                accessibilityElementsHidden
                style={[styles.icon, { backgroundColor: theme.lilac }]}
              >
                <Glyph name="moon" color={theme.plum} size={23} />
              </View>
            )}
            <View style={styles.copy}>
              <Words heading strong size={21}>
                {notice.title}
              </Words>
              {!!notice.message && (
                <Words muted size={14}>
                  {notice.message}
                </Words>
              )}
            </View>
            <View style={sideBySide ? layout.row : layout.stack}>
              {actions.map(action => {
                const tone =
                  action.style === 'destructive'
                    ? 'danger'
                    : action.style === 'cancel'
                    ? 'quiet'
                    : 'primary';
                return (
                  <Button
                    key={action.text}
                    label={action.text}
                    tone={tone}
                    fill={sideBySide}
                    onPress={() => close(notice, action)}
                  />
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 30,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '94%',
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
  },
  content: { padding: 21, gap: 17 },
  copy: { gap: 7 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
