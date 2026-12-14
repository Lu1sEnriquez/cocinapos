import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/**
 * Opens the native photo library (iOS/Android) or browser file picker (Web)
 * and returns a ready-to-render data URI (base64) or local URI.
 */
export async function pickImageAsDataUri(aspect: [number, number] = [1, 1]): Promise<string | null> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Se necesita permiso para acceder a la galería de fotos.');
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.65,
    base64: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  if (asset.base64) {
    const mime = asset.mimeType && asset.mimeType.startsWith('image/')
      ? asset.mimeType
      : 'image/jpeg';
    return `data:${mime};base64,${asset.base64}`;
  }
  return asset.uri ?? null;
}
