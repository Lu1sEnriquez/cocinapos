import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/ui/useAppTheme';

type Edge = 'top' | 'bottom' | 'left' | 'right';

interface ModalSafeAreaViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: readonly Edge[];
}

const ALL_EDGES: readonly Edge[] = ['top', 'bottom', 'left', 'right'];

/**
 * Applies root SafeAreaProvider insets inside native `<Modal>` windows (where
 * `SafeAreaView` on iOS can lose Dynamic Island / home-indicator insets).
 */
export function ModalSafeAreaView({
  children,
  style,
  edges = ALL_EDGES,
}: ModalSafeAreaViewProps) {
  const insets = useSafeAreaInsets();
  const insetStyle: ViewStyle = {
    paddingTop: edges.includes('top') ? insets.top : 0,
    paddingBottom: edges.includes('bottom') ? insets.bottom : 0,
    paddingLeft: edges.includes('left') ? insets.left : 0,
    paddingRight: edges.includes('right') ? insets.right : 0,
  };

  return <View style={[insetStyle, style]}>{children}</View>;
}

interface ModalSafeBackdropProps {
  isFullScreen: boolean;
  style?: StyleProp<ViewStyle>;
  fullScreenBackgroundColor?: string;
  children: ReactNode;
}

/**
 * Responsive modal backdrop that applies root safe-area insets on full-screen phone modals
 * so headers, close (X) buttons, and footers never collide with the iPhone Dynamic Island
 * or home indicator.
 */
export function ModalSafeBackdrop({
  isFullScreen,
  style,
  fullScreenBackgroundColor,
  children,
}: ModalSafeBackdropProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();

  if (!isFullScreen) {
    return <View style={style}>{children}</View>;
  }

  return (
    <View
      style={[
        style,
        {
          backgroundColor: fullScreenBackgroundColor ?? colors.surface,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}>
      {children}
    </View>
  );
}
