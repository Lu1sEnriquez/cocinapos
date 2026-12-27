import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { showAppAlert } from '@/ui/AppAlertHost';

export interface PickedImageAssetResult {
  dataUri: string;
  width: number;
  height: number;
}

async function launchSelectedImageSourceAsset(
  source: 'CAMERA' | 'LIBRARY',
  aspect: [number, number] | null,
  options?: { allowsEditing?: boolean; quality?: number }
): Promise<PickedImageAssetResult | null> {
  const allowsEditing = options?.allowsEditing ?? true;
  const quality = options?.quality ?? 0.65;
  const pickerOpts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing,
    ...(allowsEditing && aspect ? { aspect } : {}),
    quality,
    base64: true,
    ...(Platform.OS === 'ios'
      ? {
          preferredAssetRepresentationMode:
            ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        }
      : {}),
  };

  if (source === 'CAMERA') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Se necesita permiso para usar la cámara y tomar la foto.');
    }
    const result = await ImagePicker.launchCameraAsync(pickerOpts);
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }
    const asset = result.assets[0];
    const dataUri = asset.base64
      ? `data:${
          asset.mimeType && asset.mimeType.startsWith('image/')
            ? asset.mimeType
            : 'image/jpeg'
        };base64,${asset.base64}`
      : (asset.uri ?? null);
    if (!dataUri) return null;
    return {
      dataUri,
      width: asset.width ?? 0,
      height: asset.height ?? 0,
    };
  }

  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Se necesita permiso para acceder a la galería de fotos.');
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync(pickerOpts);

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  const dataUri = asset.base64
    ? `data:${
        asset.mimeType && asset.mimeType.startsWith('image/')
          ? asset.mimeType
          : 'image/jpeg'
      };base64,${asset.base64}`
    : (asset.uri ?? null);
  if (!dataUri) return null;
  return {
    dataUri,
    width: asset.width ?? 0,
    height: asset.height ?? 0,
  };
}

/**
 * Lets staff take a photo with the device camera or pick one from the gallery (iOS/Android),
 * or opens the browser file picker on Web, returning a data URI plus natural dimensions.
 */
export async function pickImageWithDimensionsAsDataUri(
  aspect: [number, number] | null = null,
  options?: { allowsEditing?: boolean; quality?: number; dialogTitle?: string }
): Promise<PickedImageAssetResult | null> {
  if (Platform.OS === 'web') {
    return launchSelectedImageSourceAsset('LIBRARY', aspect, options);
  }

  const choice = await new Promise<'CAMERA' | 'LIBRARY' | null>((resolve) => {
    let settled = false;
    const finish = (val: 'CAMERA' | 'LIBRARY' | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    showAppAlert({
      title: options?.dialogTitle ?? 'Foto del artículo o negocio',
      message: '¿Cómo deseas agregar la imagen?',
      buttons: [
        { text: 'Tomar foto', onPress: () => finish('CAMERA') },
        { text: 'Elegir de galería', onPress: () => finish('LIBRARY') },
        { text: 'Cancelar', style: 'cancel', onPress: () => finish(null) },
      ],
      onDismiss: () => finish(null),
    });
  });

  if (!choice) return null;
  return launchSelectedImageSourceAsset(choice, aspect, options);
}

/**
 * Lets staff take a photo with the device camera or pick one from the gallery (iOS/Android),
 * or opens the browser file picker on Web, returning a ready-to-render data URI.
 */
export async function pickImageAsDataUri(
  aspect: [number, number] | null = [1, 1],
  options?: { allowsEditing?: boolean; quality?: number }
): Promise<string | null> {
  const picked = await pickImageWithDimensionsAsDataUri(aspect, options);
  return picked ? picked.dataUri : null;
}
