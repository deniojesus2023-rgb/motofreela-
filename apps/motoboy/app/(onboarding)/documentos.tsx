import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '@motofreela/auth';
import type { DocumentKind } from '@motofreela/core';
import { palette, radius } from '@motofreela/ui';
import {
  AuthLayout,
  Button,
  FormError,
  Icon,
  StepProgress,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { compressPhoto } from '../../src/photo';
import { DOCUMENT_LABELS, sentDocs, useOnboarding } from '../../src/onboarding';

const KINDS: DocumentKind[] = ['cnh_frente', 'cnh_verso', 'crlv', 'selfie'];

/** C3 · Fotografe seus documentos (bucket privado `documentos/{id}/…`) */
export default function Documentos() {
  const { client, profile } = useAuth();
  const { colors } = useTheme();
  const { data, reload } = useOnboarding();
  const [uploading, setUploading] = useState<DocumentKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const missing = 4 - sentDocs(data);

  const pick = async (kind: DocumentKind) => {
    if (!profile || uploading) return;
    setError(null);
    const useCamera = Platform.OS !== 'web';
    if (useCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError('Permita o acesso à câmera para fotografar o documento.');
    }
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: false,
    };
    const res = useCamera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return;
    setUploading(kind);
    try {
      const small = await compressPhoto(asset);
      const body = await (await fetch(small.uri)).arrayBuffer();
      const type = small.mimeType;
      const ext = small.ext;
      const path = `${profile.id}/${kind}-${Date.now()}.${ext}`;
      const up = await client.storage
        .from('documentos')
        .upload(path, body, { contentType: type, upsert: false });
      if (up.error) throw up.error;
      const ins = await client
        .from('courier_documents')
        .insert({ courier_id: profile.id, kind, storage_path: path });
      if (ins.error) throw ins.error;
      await reload();
    } catch {
      setError('Não foi possível enviar a foto. Tente de novo.');
    } finally {
      setUploading(null);
    }
  };

  return (
    <AuthLayout
      onBack={() => router.back()}
      step="Etapa 3 de 5"
      top={<StepProgress total={5} current={3} />}
      title="Fotografe seus documentos"
      subtitle="Toque em cada quadro para enviar. Boa luz e sem reflexo."
      footer={
        <>
          <FormError message={error} />
          <Button
            label={missing > 0 ? `Envie os ${missing} que faltam` : 'Continuar'}
            disabled={missing > 0}
            onPress={() => router.back()}
          />
        </>
      }
    >
      <View style={styles.grid}>
        {KINDS.map((k) => {
          const st = data?.documentos[k];
          const sent = st && st !== 'recusado';
          return (
            <Pressable
              key={k}
              onPress={() => pick(k)}
              accessibilityRole="button"
              accessibilityLabel={`${DOCUMENT_LABELS[k]}, ${sent ? 'enviado' : 'toque para fotografar'}`}
              style={[
                styles.tile,
                sent
                  ? {
                      backgroundColor: '#F0FBF3',
                      borderColor: palette.success,
                      borderStyle: 'solid',
                    }
                  : {
                      backgroundColor: colors.surface,
                      borderColor: colors.inputBorder,
                      borderStyle: 'dashed',
                    },
              ]}
            >
              {uploading === k ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <Icon
                  name={sent ? 'CircleCheck' : 'Camera'}
                  size={22}
                  color={sent ? palette.success : colors.text}
                />
              )}
              <Text variant="bodyStrong" align="center" color={sent ? palette.graphite : undefined}>
                {DOCUMENT_LABELS[k]}
              </Text>
              <Text variant="caption" align="center" tone="secondary">
                {st === 'recusado'
                  ? 'Recusado · envie de novo'
                  : sent
                    ? 'Enviado'
                    : 'Toque para fotografar'}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    minHeight: 128,
    borderWidth: 1.5,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 12,
  },
});
