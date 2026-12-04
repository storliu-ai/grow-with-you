import { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { copyAppVersion, installedAppVersion } from '../storage/local';
import { Button, layout, useTheme, Words } from '../ui/components';
import { Glyph } from '../ui/icons';

const appIcon = require('../../android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png');

export function VersionInfoDialog({
  onClose,
  onTapVersionNumber,
}: {
  onClose: () => void;
  onTapVersionNumber: () => void;
}) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const version = installedAppVersion();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const sideBySide = width / fontScale >= 350;
  if (!version) return null;

  const copy = async () => {
    try {
      await copyAppVersion();
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopied(false);
      setCopyError(true);
    }
  };

  const surface = theme.isDark ? theme.card : '#FAFCF8';
  const rule = theme.isDark ? theme.line : '#D8E8D7';
  const panel = theme.isDark ? theme.surfaceSoft : '#F0F6EE';
  return (
    <Modal
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: theme.overlay }]}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          style={[styles.card, { backgroundColor: surface, borderColor: rule }]}
        >
          <View
            pointerEvents="none"
            style={[
              styles.glow,
              {
                experimental_backgroundImage: theme.isDark
                  ? 'linear-gradient(to bottom, #3D4B40, #30383400)'
                  : 'linear-gradient(to bottom, #E2F4E4, #FAFCF800)',
              },
            ]}
          />
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            <View style={styles.brand}>
              <View
                style={[
                  styles.iconFrame,
                  { backgroundColor: surface, borderColor: rule },
                ]}
              >
                <Image
                  source={appIcon}
                  style={styles.icon}
                  resizeMode="contain"
                />
              </View>
              <Words heading strong size={25}>
                伴宝成长
              </Words>
              <Words strong muted size={13}>
                GroWithYou
              </Words>
              <View
                style={[
                  styles.slogan,
                  { backgroundColor: surface, borderColor: rule },
                ]}
              >
                <Words strong size={12} color={theme.green}>
                  少一点记录，多一点陪伴
                </Words>
              </View>
            </View>

            <View
              style={[
                styles.info,
                { backgroundColor: panel, borderColor: rule },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="当前版本的版本号"
                accessibilityHint={version.version}
                onPress={onTapVersionNumber}
                style={styles.row}
              >
                <Words muted strong size={13}>
                  当前版本
                </Words>
                <View style={styles.versionValue}>
                  <Words strong size={14}>
                    v{version.version}
                  </Words>
                  {version.build !== undefined && (
                    <View
                      style={[
                        styles.build,
                        { backgroundColor: surface, borderColor: rule },
                      ]}
                    >
                      <Text style={[styles.buildText, { color: theme.green }]}>
                        Build {version.build}
                      </Text>
                    </View>
                  )}
                </View>
              </Pressable>
              <View style={[styles.row, styles.divider, { borderColor: rule }]}>
                <Words muted strong size={13}>
                  数据隐私
                </Words>
                <View style={styles.privacy}>
                  <Glyph name="lock" size={14} color={theme.green} />
                  <Words strong size={12} color={theme.green}>
                    本地加密 · 局域网直连
                  </Words>
                </View>
              </View>
              <View style={[styles.row, styles.divider, { borderColor: rule }]}>
                <Words muted strong size={13}>
                  开源许可
                </Words>
              </View>
            </View>

            <View style={sideBySide ? layout.row : layout.stack}>
              <Button
                label={copied ? '已复制版本' : '复制版本信息'}
                tone="mint"
                fill={sideBySide}
                icon={
                  <Glyph
                    name={copied ? 'check' : 'copy'}
                    size={17}
                    color={theme.mintInk}
                  />
                }
                iconPosition="leading"
                onPress={copy}
              />
              <Button
                label="知道了"
                tone="primary"
                fill={sideBySide}
                onPress={onClose}
              />
            </View>
            {copyError && (
              <View accessibilityLiveRegion="polite">
                <Words color={theme.danger} size={12}>
                  复制失败，请重试。
                </Words>
              </View>
            )}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭"
            onPress={onClose}
            hitSlop={5}
            style={[
              styles.dismiss,
              { backgroundColor: surface, borderColor: rule },
            ]}
          >
            <Words strong color={theme.muted} size={20}>
              ×
            </Words>
          </Pressable>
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
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  card: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '94%',
    borderRadius: 28,
    borderWidth: 1,
    elevation: 12,
  },
  glow: { ...StyleSheet.absoluteFill, borderRadius: 28 },
  content: { padding: 19, paddingTop: 22, gap: 15 },
  brand: { alignItems: 'center', gap: 5, paddingBottom: 3 },
  iconFrame: {
    padding: 7,
    borderWidth: 1,
    borderRadius: 24,
    marginBottom: 5,
    elevation: 4,
  },
  icon: { width: 68, height: 68, borderRadius: 17 },
  slogan: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderRadius: 20,
    marginTop: 5,
  },
  info: { borderWidth: 1, borderRadius: 17, paddingHorizontal: 12 },
  row: {
    minHeight: 43,
    paddingVertical: 8,
    gap: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  versionValue: {
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
  },
  build: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderWidth: 1,
    borderRadius: 6,
  },
  buildText: { fontFamily: 'monospace', fontSize: 11, fontWeight: '700' },
  privacy: {
    flexDirection: 'row',
    flexShrink: 1,
    alignItems: 'center',
    gap: 4,
  },
  dismiss: {
    position: 'absolute',
    top: 13,
    right: 13,
    width: 35,
    height: 35,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
