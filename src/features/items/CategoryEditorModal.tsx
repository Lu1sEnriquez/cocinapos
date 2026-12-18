import { Image } from 'expo-image';
import { Check, ImagePlus, Tag, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import type { SeedCategory } from '@/data/seed/taqueriaSeed';
import { ModalSafeAreaView } from '@/ui/ModalSafeArea';
import { useAppTheme } from '@/ui/useAppTheme';
import { pickImageAsDataUri } from '@/utils/imagePicker';
import { resolveProductImageSource } from '@/utils/productImage';

interface CategoryEditorModalProps {
  visible: boolean;
  category: SeedCategory | null;
  swatches: readonly string[];
  onClose: () => void;
  onSave: (input: {
    categoryId?: string;
    name: string;
    color: string;
    imageUrl: string | null;
  }) => void;
  onToast: (message: string) => void;
}

function CategoryEditorForm({
  category,
  swatches,
  onClose,
  onSave,
  onToast,
}: Omit<CategoryEditorModalProps, 'visible'>) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;

  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState(category?.color ?? swatches[0] ?? '#0F4C5C');
  const [imageUrl, setImageUrl] = useState(category?.imageUrl ?? '');

  const handlePickPhoto = async () => {
    try {
      const dataUri = await pickImageAsDataUri([1, 1], { quality: 0.72 });
      if (dataUri) {
        setImageUrl(dataUri);
        onToast('Foto de categoría lista');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
  };

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      onToast('Escribe el nombre de la categoría');
      return;
    }
    onSave({
      categoryId: category?.id,
      name: trimmed,
      color,
      imageUrl: imageUrl.trim() || null,
    });
    onClose();
  };

  const cardBody = (
    <View
      style={[
        styles.sheet,
        isFullScreen
          ? [styles.sheetFull, { backgroundColor: colors.canvas }]
          : [
              styles.sheetCard,
              { backgroundColor: colors.surface, borderColor: colors.borderStrong },
            ],
      ]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View style={styles.headerTitleRow}>
          <Tag size={18} color={colors.primary} />
          <Text style={[styles.headerTitle, { color: colors.ink }]}>
            {category ? 'Editar categoría' : 'Nueva categoría'}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle }]}>
          <X size={18} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag">
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <Text style={[styles.label, { color: colors.ink }]}>Nombre</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Ej. Tacos, Burros, Bebidas, Postres..."
            placeholderTextColor={colors.inkMuted}
            returnKeyType="done"
            style={[
              styles.input,
              {
                borderColor: colors.borderStrong,
                backgroundColor: colors.surfaceSubtle,
                color: colors.ink,
              },
            ]}
          />

          <Text style={[styles.label, { color: colors.ink }]}>Color</Text>
          <View style={styles.swatchRow}>
            {swatches.map((hex) => (
              <Pressable
                key={hex}
                onPress={() => setColor(hex)}
                style={[
                  styles.colorDot,
                  { backgroundColor: hex },
                  color === hex && styles.colorDotSelected,
                ]}>
                {color === hex ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
              </Pressable>
            ))}
          </View>

          <Text style={[styles.label, { color: colors.ink }]}>
            Fotografía (para páginas personalizadas)
          </Text>
          <View style={styles.photoRow}>
            <View
              style={[
                styles.photoPreview,
                {
                  backgroundColor: imageUrl ? '#FFFFFF' : color,
                  borderColor: colors.borderStrong,
                },
              ]}>
              {imageUrl ? (
                <Image
                  source={resolveProductImageSource(imageUrl)}
                  style={styles.fillImg}
                  contentFit="cover"
                />
              ) : (
                <ImagePlus size={22} color="#FFFFFF" />
              )}
            </View>
            <View style={styles.photoActions}>
              <Pressable
                onPress={() => void handlePickPhoto()}
                style={[
                  styles.actionChip,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                  },
                ]}>
                <ImagePlus size={15} color={colors.primary} />
                <Text style={[styles.actionChipText, { color: colors.primary }]}>
                  {imageUrl ? 'Cambiar foto' : 'Subir foto opcional'}
                </Text>
              </Pressable>
              {imageUrl ? (
                <Pressable
                  onPress={() => setImageUrl('')}
                  style={[
                    styles.actionChip,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.borderStrong,
                    },
                  ]}>
                  <Text style={[styles.actionChipText, { color: colors.danger }]}>
                    Quitar foto
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}>
        <Pressable
          onPress={onClose}
          style={[
            styles.cancelBtn,
            { borderColor: colors.borderStrong, backgroundColor: colors.surfaceSubtle },
          ]}>
          <Text style={[styles.cancelText, { color: colors.inkSecondary }]}>Cancelar</Text>
        </Pressable>
        <Pressable
          onPress={handleSubmit}
          style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
          <Check size={16} color="#FFFFFF" />
          <Text style={styles.saveText}>
            {category ? 'Guardar cambios' : 'Crear categoría'}
          </Text>
        </Pressable>
      </View>
    </View>
  );

  if (isFullScreen) {
    return (
      <ModalSafeAreaView style={[styles.fullRoot, { backgroundColor: colors.surface }]}>
        <KeyboardAvoidingView
          style={styles.fullRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {cardBody}
        </KeyboardAvoidingView>
      </ModalSafeAreaView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.backdrop}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {cardBody}
    </KeyboardAvoidingView>
  );
}

export function CategoryEditorModal({
  visible,
  category,
  swatches,
  onClose,
  onSave,
  onToast,
}: CategoryEditorModalProps) {
  const { width } = useWindowDimensions();
  const isFullScreen = width < 780;
  if (!visible) return null;
  return (
    <Modal
      visible={visible}
      animationType={isFullScreen ? 'slide' : 'fade'}
      transparent={!isFullScreen}
      presentationStyle={isFullScreen ? 'fullScreen' : 'overFullScreen'}
      onRequestClose={onClose}>
      <CategoryEditorForm
        key={category?.id ?? 'new-category'}
        category={category}
        swatches={swatches}
        onClose={onClose}
        onSave={onSave}
        onToast={onToast}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullRoot: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: {
    overflow: 'hidden',
  },
  sheetFull: {
    flex: 1,
  },
  sheetCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '88%',
    borderRadius: 18,
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    gap: 14,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorDot: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
    elevation: 3,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  photoPreview: {
    width: 68,
    height: 68,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
  photoActions: {
    flex: 1,
    gap: 8,
    alignItems: 'flex-start',
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
