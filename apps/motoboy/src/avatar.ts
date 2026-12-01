import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { uploadAvatar } from '@motofreela/db';
import { supabase } from './supabase';

/**
 * Escolhe uma foto da galeria, recorta quadrada, reduz para 512 px e envia como foto do perfil.
 * Retorna false se a pessoa cancelou.
 */
export async function pickAndUploadAvatar(userId: string): Promise<boolean> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Permita o acesso às fotos para escolher a imagem do perfil.');
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return false;
  let file = { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg', ext: 'jpg' };
  try {
    const side = Math.min(asset.width || 512, asset.height || 512);
    const crop =
      asset.width && asset.height && asset.width !== asset.height
        ? [
            {
              crop: {
                originX: Math.round((asset.width - side) / 2),
                originY: Math.round((asset.height - side) / 2),
                width: side,
                height: side,
              },
            },
          ]
        : [];
    const out = await manipulateAsync(asset.uri, [...crop, { resize: { width: 512 } }], {
      compress: 0.7,
      format: SaveFormat.JPEG,
    });
    file = { uri: out.uri, mimeType: 'image/jpeg', ext: 'jpg' };
  } catch {
    // Sem redimensionar: o bucket aceita até 2 MB.
  }
  await uploadAvatar(supabase, userId, file);
  return true;
}
