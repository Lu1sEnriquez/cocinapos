import { ArrowLeft, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ModalSafeBackdrop } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';

export interface AppSheetModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  leadingIcon?: ReactNode;
  headerRight?: ReactNode;
  showBackArrow?: boolean;
  maxWidth?: number;
  sheetHeight?: `${number}%` | number;
  avoidKeyboard?: boolean;
  gestureEnabled?: boolean;
  onClose: () => void;
  onBack?: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

export function AppSheetModal({
  visible,
  title,
  subtitle,
  leadingIcon,
  headerRight,
  showBackArrow = false,
  maxWidth = 560,
  sheetHeight = '84%',
  avoidKeyboard = true,
  gestureEnabled = false,
  onClose,
  onBack,
  footer,
  children,
}: AppSheetModalProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  if (!visible) return null;

  const content = (
    <ModalSafeBackdrop
      isFullScreen={isFullScreen}
      avoidKeyboard={avoidKeyboard}
      style={[styles.backdrop, isFullScreen && styles.backdropFullScreen]}>
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.surface,
            borderColor: colors.borderStrong,
            maxWidth: isFullScreen ? '100%' : maxWidth,
            height: isFullScreen ? '100%' : sheetHeight,
          },
          isFullScreen && styles.sheetFullScreen,
        ]}>
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
            },
          ]}>
          <View style={styles.headerLeft}>
            <Pressable
              onPress={showBackArrow && onBack ? onBack : onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={showBackArrow ? 'Regresar' : 'Cerrar'}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surfaceSubtle },
              ]}>
              {showBackArrow ? (
                <ArrowLeft size={18} color={colors.ink} />
              ) : (
                <X size={18} color={colors.ink} />
              )}
            </Pressable>
            {leadingIcon ? <View style={styles.leadingIcon}>{leadingIcon}</View> : null}
            <View style={styles.titleCol}>
              <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text
                  style={[styles.subtitle, { color: colors.inkSecondary }]}
                  numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>

          {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
        </View>

        <View style={styles.body}>{children}</View>

        {footer ? (
          <View
            style={[
              styles.footer,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
              },
            ]}>
            {footer}
          </View>
        ) : null}
      </View>
    </ModalSafeBackdrop>
  );

  return (
    <Modal
      visible
      transparent
      animationType={isFullScreen ? 'slide' : 'fade'}
      onRequestClose={onClose}>
      {gestureEnabled ? (
        <GestureHandlerRootView style={styles.gestureRoot}>
          {content}
        </GestureHandlerRootView>
      ) : (
        content
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 30, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdropFullScreen: {
    padding: 0,
  },
  sheet: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetFullScreen: {
    borderRadius: 0,
    borderWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  leadingIcon: {
    flexShrink: 0,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  body: {
    flex: 1,
    minHeight: 0,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
