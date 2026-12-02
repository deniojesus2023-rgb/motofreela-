import * as ImagePicker from 'expo-image-picker';
import { type ChatMessage, type ChatPhoto, useChatPhoto } from '@motofreela/auth';
import { ChatImage, type ChatItem } from '@motofreela/ui/native';
import { compressPhoto } from './photo';
import { supabase } from './supabase';

/** Escolhe uma foto da galeria (reduzida) para mandar na conversa. */
export async function pickChatPhoto(): Promise<ChatPhoto | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Permita o acesso às fotos para enviar uma imagem.');
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  const asset = res.canceled ? null : res.assets[0];
  return asset ? compressPhoto(asset) : null;
}

function ChatPhotoView({ path }: { path: string }) {
  return <ChatImage uri={useChatPhoto(supabase, path)} />;
}

/** Mensagens do banco no formato da tela de conversa (com foto e visto). */
export const chatItems = (messages: ChatMessage[], myId: string | undefined): ChatItem[] =>
  messages.map((m) => ({
    id: m.id,
    body: m.body,
    at: m.created_at,
    mine: m.sender_id === myId,
    read: !!m.read_at,
    image: m.attachment_path ? <ChatPhotoView path={m.attachment_path} /> : undefined,
  }));
