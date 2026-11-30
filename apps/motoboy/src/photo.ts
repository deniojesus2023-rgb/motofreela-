import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import type { ImagePickerAsset } from 'expo-image-picker';

/**
 * Reduz a foto antes de enviar (máx. 1600 px, JPEG 60%): documentos e comprovantes
 * ficam com ~150–300 KB e cabem com folga no armazenamento grátis.
 */
export async function compressPhoto(
  asset: ImagePickerAsset,
): Promise<{ uri: string; mimeType: string; ext: string }> {
  try {
    const big = Math.max(asset.width ?? 0, asset.height ?? 0) > 1600;
    const resize = big
      ? [{ resize: (asset.width ?? 0) >= (asset.height ?? 0) ? { width: 1600 } : { height: 1600 } }]
      : [];
    const out = await manipulateAsync(asset.uri, resize, {
      compress: 0.6,
      format: SaveFormat.JPEG,
    });
    return { uri: out.uri, mimeType: 'image/jpeg', ext: 'jpg' };
  } catch {
    const type = asset.mimeType ?? 'image/jpeg';
    return { uri: asset.uri, mimeType: type, ext: type.includes('png') ? 'png' : 'jpg' };
  }
}
