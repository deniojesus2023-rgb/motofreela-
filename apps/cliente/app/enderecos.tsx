import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import {
  AuthLayout,
  BottomSheet,
  Button,
  EmptyState,
  FormError,
  Icon,
  Input,
  Skeleton,
  Text,
} from '@motofreela/ui/native';
import { formatPoint } from '../src/orders';
import { LimeButton } from '../src/PointFields';
import { visual } from '../src/visual';
import { goBack } from '../src/nav';

interface Addr {
  id: string;
  label: string | null;
  street: string;
  number: string;
  district: string;
}

const iconFor = (label: string | null) => {
  const l = (label ?? '').toLowerCase();
  return l === 'casa' ? 'House' : l === 'trabalho' ? 'BriefcaseBusiness' : 'MapPin';
};

/** Endereços salvos do cliente: lista, editar nome, remover e adicionar. */
export default function Enderecos() {
  const { client, profile } = useAuth();
  const [list, setList] = useState<Addr[] | null>(null);
  const [edit, setEdit] = useState<Addr | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await client
      .from('addresses')
      .select('id, label, street, number, district')
      .eq('owner_profile_id', profile.id)
      .eq('is_favorite', true)
      .order('created_at');
    setList((data as Addr[] | null) ?? []);
  }, [client, profile]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client
      .from('addresses')
      .update({ label: name.trim() || null })
      .eq('id', edit.id);
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setEdit(null);
    void load();
  };

  // Endereços usados em pedidos antigos não podem ser apagados: saem só da lista de salvos.
  const remove = async () => {
    if (!edit) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client
      .from('addresses')
      .update({ is_favorite: false })
      .eq('id', edit.id);
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setEdit(null);
    void load();
  };

  return (
    <AuthLayout
      onBack={() => goBack('/(tabs)/perfil')}
      headerTitle="Endereços"
      footer={
        <LimeButton
          label="Adicionar endereço"
          right={<Icon name="Plus" size={20} color={visual.ink} />}
          onPress={() => router.push({ pathname: '/pedido/endereco', params: { alvo: 'salvar' } })}
        />
      }
    >
      {list === null ? (
        <Skeleton height={180} rounded={18} />
      ) : list.length ? (
        <View>
          {list.map((a, i) => (
            <View key={a.id} style={s.row}>
              <View style={s.circle}>
                <Icon name={iconFor(a.label)} size={18} color={visual.ink} />
              </View>
              <View style={[s.body, i < list.length - 1 && s.line]}>
                <View style={s.flex}>
                  <Text style={s.title} numberOfLines={1}>
                    {a.label || a.street}
                  </Text>
                  <Text style={s.sub} numberOfLines={1}>
                    {formatPoint(a).replace(' — ', ' · ')}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${a.label || a.street}`}
                  hitSlop={8}
                  onPress={() => {
                    setName(a.label ?? '');
                    setError(null);
                    setEdit(a);
                  }}
                >
                  <Text style={s.edit}>Editar</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <EmptyState
          icon="MapPin"
          title="Nenhum endereço salvo"
          description="Salve Casa e Trabalho para pedir com um toque."
        />
      )}

      <BottomSheet visible={!!edit} onClose={() => setEdit(null)} title="Editar endereço">
        {edit ? <Text style={s.sub}>{formatPoint(edit)}</Text> : null}
        <Input
          label="Nome (ex.: Casa, Trabalho)"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          maxLength={40}
        />
        <FormError message={error} />
        <LimeButton label="Salvar" disabled={busy} onPress={() => void save()} />
        <Button label="Remover dos salvos" variant="ghost" onPress={() => void remove()} />
      </BottomSheet>
    </AuthLayout>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  circle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: visual.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  line: { borderBottomWidth: 1, borderBottomColor: visual.line },
  title: { fontFamily: fontFamily.bodySemibold, fontSize: 16, lineHeight: 22, color: visual.ink },
  sub: { fontSize: 13, lineHeight: 18, color: visual.sub },
  edit: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
});
