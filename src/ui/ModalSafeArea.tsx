import { useEffect, useState, type ReactNode } from 'react';
import {
  Keyboard,
  LayoutAnimation,
  Platform,
  useWindowDimensions,
  View,
  type KeyboardEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/ui/useAppTheme';

type Edge = 'top' | 'bottom' | 'left' | 'right';

const ALL_EDGES: readonly Edge[] = ['top', 'bottom', 'left', 'right'];
const MAX_SYSTEM_BAR_INSET = 64;

/**
 * Tracks keyboard visibility and iOS keyboard overlap height from the bottom of the window.
 * On Android, full-screen Dialog modals resize natively, so we only need to know when the
 * keyboard is open to drop extra bottom safe-area padding (and guard against IME insets leaking
 * into `useSafeAreaInsets().bottom` on Android 15 / HyperOS).
 */
export function useModalKeyboardAvoidance() {
  const { height: windowHeight } = useWindowDimensions();
  const [iosKeyboardHeight, setIosKeyboardHeight] = useState(0);
  const [androidKeyboardOpen, setAndroidKeyboardOpen] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    if (Platform.OS === 'ios') {
      const handleIosFrame = (event: KeyboardEvent) => {
        const endY = event.endCoordinates?.screenY;
        const reportedHeight = event.endCoordinates?.height ?? 0;
        const nextHeight =
          typeof endY === 'number'
            ? Math.max(0, Math.round(windowHeight - endY))
            : Math.max(0, Math.round(reportedHeight));

        if (event.duration && event.duration > 0) {
          LayoutAnimation.configureNext({
            duration: Math.max(120, event.duration),
            update: { type: LayoutAnimation.Types.keyboard },
          });
        }
        setIosKeyboardHeight(nextHeight < 12 ? 0 : nextHeight);
      };

      const handleIosHide = (event: KeyboardEvent) => {
        if (event.duration && event.duration > 0) {
          LayoutAnimation.configureNext({
            duration: Math.max(120, event.duration),
            update: { type: LayoutAnimation.Types.keyboard },
          });
        }
        setIosKeyboardHeight(0);
      };

      const subShow = Keyboard.addListener('keyboardWillShow', handleIosFrame);
      const subFrame = Keyboard.addListener('keyboardWillChangeFrame', handleIosFrame);
      const subHide = Keyboard.addListener('keyboardWillHide', handleIosHide);
      return () => {
        subShow.remove();
        subFrame.remove();
        subHide.remove();
      };
    }

    const subAndroidShow = Keyboard.addListener('keyboardDidShow', () => {
      setAndroidKeyboardOpen(true);
    });
    const subAndroidHide = Keyboard.addListener('keyboardDidHide', () => {
      setAndroidKeyboardOpen(false);
    });
    return () => {
      subAndroidShow.remove();
      subAndroidHide.remove();
    };
  }, [windowHeight]);

  return {
    isKeyboardVisible:
      Platform.OS === 'ios' ? iosKeyboardHeight > 0 : androidKeyboardOpen,
    iosKeyboardHeight,
  };
}

function getSafeSystemBottomInset(rawBottom: number, isKeyboardVisible: boolean): number {
  if (isKeyboardVisible) return 0;
  // System navigation / home-indicator bars never exceed 64dp; larger values indicate leaked IME insets.
  return Math.min(Math.max(0, rawBottom), MAX_SYSTEM_BAR_INSET);
}

interface ModalSafeAreaViewProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: readonly Edge[];
  avoidKeyboard?: boolean;
}

/**
 * Applies root SafeAreaProvider insets inside native `<Modal>` windows (where
 * `<SafeAreaView>` on iOS can lose Dynamic Island / home-indicator insets), and handles
 * exact bottom keyboard avoidance on iOS without breaking Android's native resize.
 */
export function ModalSafeAreaView({
  children,
  style,
  edges = ALL_EDGES,
  avoidKeyboard = false,
}: ModalSafeAreaViewProps) {
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible, iosKeyboardHeight } = useModalKeyboardAvoidance();

  const includeBottom = edges.includes('bottom');
  let paddingBottom = 0;

  if (avoidKeyboard && Platform.OS === 'ios' && iosKeyboardHeight > 0) {
    paddingBottom = iosKeyboardHeight;
  } else if (includeBottom) {
    paddingBottom = getSafeSystemBottomInset(insets.bottom, isKeyboardVisible);
  }

  const insetStyle: ViewStyle = {
    paddingTop: edges.includes('top') ? insets.top : 0,
    paddingBottom,
    paddingLeft: edges.includes('left') ? insets.left : 0,
    paddingRight: edges.includes('right') ? insets.right : 0,
  };

  return <View style={[insetStyle, style]}>{children}</View>;
}

interface ModalSafeBackdropProps {
  isFullScreen: boolean;
  style?: StyleProp<ViewStyle>;
  fullScreenBackgroundColor?: string;
  avoidKeyboard?: boolean;
  children: ReactNode;
}

/**
 * Responsive modal backdrop that applies root safe-area insets on full-screen phone modals
 * so headers, close (X) buttons, and footers never collide with the iPhone Dynamic Island
 * or home indicator, and handles keyboard height cleanly on both iOS and Android.
 */
export function ModalSafeBackdrop({
  isFullScreen,
  style,
  fullScreenBackgroundColor,
  avoidKeyboard = false,
  children,
}: ModalSafeBackdropProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { isKeyboardVisible, iosKeyboardHeight } = useModalKeyboardAvoidance();

  if (!isFullScreen) {
    const tabletBottomPadding =
      avoidKeyboard && Platform.OS === 'ios' && iosKeyboardHeight > 0
        ? iosKeyboardHeight
        : undefined;
    return (
      <View
        style={[
          style,
          tabletBottomPadding !== undefined && { paddingBottom: tabletBottomPadding },
        ]}>
        {children}
      </View>
    );
  }

  const paddingBottom =
    avoidKeyboard && Platform.OS === 'ios' && iosKeyboardHeight > 0
      ? iosKeyboardHeight
      : getSafeSystemBottomInset(insets.bottom, isKeyboardVisible);

  return (
    <View
      style={[
        style,
        {
          backgroundColor: fullScreenBackgroundColor ?? colors.surface,
          paddingTop: insets.top,
          paddingBottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}>
      {children}
    </View>
  );
}
