import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatPhone } from '@motofreela/core';
import { palette, radius } from '../tokens';
import { Badge } from './Chip';
import { ListGroup, ListItem } from './Card';
import { FormError } from './Form';
import { Modal } from './Overlay';
import { Screen } from './Screen';
import { TAB_BAR_CLEARANCE } from './TabBar';
import { SectionLabel, Text } from './Text';

export interface AccountScreenProps {
  name: string;
  phone: string | null;
  email?: string | null;
  cpfMasked?: string | null;
  roleLabel: string;
  /** Blocos extras (Aparência no app do motoboy, empresa no cliente…). */
  children?: ReactNode;
  onSignOut: () => Promise<void>;
  /** LGPD. Deve lançar Error com mensagem amigável se não puder excluir. */
  onDeleteAccount: () => Promise<void>;
}

/** Aba Perfil: dados da conta, sair e excluir conta. */
export function AccountScreen({
  name,
  phone,
  email,
  cpfMasked,
  roleLabel,
  children,
  onSignOut,
  onDeleteAccount,
}: AccountScreenProps) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <Screen bottomInset={TAB_BAR_CLEARANCE}>
      <View style={styles.head}>
        <View style={styles.avatar}>
          <Text variant="title3" color={palette.lime}>
            {initials || '•'}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="title2">{name}</Text>
          <Badge label={roleLabel} tone="limeSoft" />
        </View>
      </View>

      <SectionLabel>Conta</SectionLabel>
      <ListGroup>
        <ListItem icon="Smartphone" title="Celular" value={phone ? formatPhone(phone) : '—'} />
        {email ? <ListItem icon="Mail" title="E-mail" value={email} /> : null}
        {cpfMasked ? <ListItem icon="IdCard" title="CPF" value={cpfMasked} /> : null}
      </ListGroup>

      {children}

      <SectionLabel>Privacidade</SectionLabel>
      <ListGroup>
        <ListItem
          icon="FileText"
          title="Termos de Uso e Privacidade"
          subtitle="Aceitos na versão 2026-11"
        />
        <ListItem icon="LogOut" title="Sair" onPress={() => void onSignOut()} />
        <ListItem
          icon="Trash2"
          title="Excluir conta"
          destructive
          onPress={() => setConfirm(true)}
        />
      </ListGroup>
      <FormError message={error} />

      <Modal
        visible={confirm}
        onClose={() => setConfirm(false)}
        icon="TriangleAlert"
        tone="danger"
        title="Excluir sua conta?"
        description="Seus dados pessoais são apagados e você não consegue mais entrar. O histórico de pedidos fica guardado sem identificação, como exige a lei."
        confirmLabel="Excluir conta"
        onConfirm={async () => {
          setConfirm(false);
          setError(null);
          try {
            await onDeleteAccount();
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Não foi possível excluir agora.');
          }
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16, marginBottom: 8 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: radius.lg,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
