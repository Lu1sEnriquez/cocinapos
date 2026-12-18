import { AlertTriangle } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from './useAppTheme';

export interface AppAlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface AppAlertRequest {
  title: string;
  message?: string;
  buttons: AppAlertButton[];
  onDismiss?: () => void;
}

type Listener = (req: AppAlertRequest | null) => void;

const listeners = new Set<Listener>();

/**
 * Displays a theme-aware in-app alert modal on Android, iOS, and Web.
 * Avoids OEM Android `Alert.alert` contrast bugs (white text on white background in dark mode).
 */
export function showAppAlert(request: AppAlertRequest): void {
  if (listeners.size === 0) {
    // Fallback if called outside mounted root
    const fallback = request.buttons.find((b) => b.style !== 'cancel');
    fallback?.onPress?.();
    return;
  }
  for (const listener of listeners) {
    listener(request);
  }
}

export function AppAlertHost() {
  const { colors } = useAppTheme();
  const [request, setRequest] = useState<AppAlertRequest | null>(null);

  useEffect(() => {
    const handler: Listener = (next) => setRequest(next);
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  if (!request) return null;

  const hasDestructive = request.buttons.some((b) => b.style === 'destructive');
  const stackButtons = request.buttons.length >= 3;

  const handleClose = () => {
    const dismiss = request.onDismiss;
    setRequest(null);
    dismiss?.();
  };

  const handlePressButton = (btn: AppAlertButton) => {
    setRequest(null);
    btn.onPress?.();
  };

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleClose}>
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Pressable
          onPress={() => {}}
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderStrong,
            },
          ]}>
          {hasDestructive ? (
            <View
              style={[
                styles.iconWrap,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                },
              ]}>
              <AlertTriangle size={22} color={colors.danger} />
            </View>
          ) : null}

          <Text style={[styles.title, { color: colors.ink }]}>{request.title}</Text>
          {request.message ? (
            <Text style={[styles.message, { color: colors.inkSecondary }]}>
              {request.message}
            </Text>
          ) : null}

          <View style={[styles.actions, stackButtons && styles.actionsStacked]}>
            {request.buttons.map((btn, idx) => {
              const isCancel = btn.style === 'cancel';
              const isDestructive = btn.style === 'destructive';
              const bg = isDestructive
                ? colors.danger
                : isCancel
                  ? colors.surfaceSubtle
                  : colors.primary;
              const border = isDestructive
                ? colors.danger
                : isCancel
                  ? colors.borderStrong
                  : colors.primary;
              const textColor = isCancel ? colors.ink : '#FFFFFF';
              return (
                <Pressable
                  key={`${btn.text}-${idx}`}
                  onPress={() => handlePressButton(btn)}
                  style={({ pressed }) => [
                    styles.btn,
                    !stackButtons && styles.btnFlex,
                    {
                      backgroundColor: bg,
                      borderColor: border,
                      opacity: pressed ? 0.86 : 1,
                    },
                  ]}>
                  <Text style={[styles.btnText, { color: textColor }]}>{btn.text}</Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    gap: 10,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  actionsStacked: {
    flexDirection: 'column',
    gap: 8,
  },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnFlex: {
    flex: 1,
  },
  btnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
