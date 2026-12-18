import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAppTheme } from '@/ui/useAppTheme';

interface NumericKeyboardAccessoryProps {
  nativeID: string;
  label?: string;
}

/**
 * Renders an iOS-only toolbar with a "Listo" button above numeric/decimal keyboards
 * (which have no native Return/Done key on iPhone). No-op on Android and Web.
 */
export function NumericKeyboardAccessory({
  nativeID,
  label = 'Listo',
}: NumericKeyboardAccessoryProps) {
  const { colors } = useAppTheme();

  if (Platform.OS !== 'ios') {
    return null;
  }

  return (
    <InputAccessoryView nativeID={nativeID}>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.borderStrong,
          },
        ]}>
        <Pressable
          onPress={() => Keyboard.dismiss()}
          hitSlop={8}
          style={[styles.doneBtn, { backgroundColor: colors.primary }]}>
          <Text style={styles.doneText}>{label}</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  doneBtn: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 8,
  },
  doneText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
