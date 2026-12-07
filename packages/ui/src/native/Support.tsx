import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { palette } from '../tokens';
import { AuthLayout } from './AuthSteps';
import { Button } from './Button';
import { Card, ListGroup, ListItem } from './Card';
import { Badge, Chip } from './Chip';
import { FormError } from './Form';
import { Icon, type IconName } from './Icon';
import { Input } from './Input';
import { SectionLabel, Text } from './Text';
import { useTheme } from './theme';

export interface SupportTopic {
  icon: IconName;
  t: string;
  category: string;
}
export interface Faq {
  q: string;
  a: string;
}
export interface SupportTicketItem {
  id: string;
  subject: string;
  statusLabel: string;
  done: boolean;
  when: string;
}

export interface SupportHomeProps {
  onBack: () => void;
  /** Cartão "Emergência na rua?" (app do parceiro). */
  emergency?: boolean;
  topics: SupportTopic[];
  faqs: Faq[];
  tickets: SupportTicketItem[];
  onTopic: (category: string) => void;
  onNew: () => void;
  onOpenTicket: (id: string) => void;
}

/** 08 · Suporte: emergência, busca, temas, perguntas frequentes e chamados. */
export function SupportHome({
  onBack,
  emergency,
  topics,
  faqs,
  tickets,
  onTopic,
  onNew,
  onOpenTicket,
}: SupportHomeProps) {
  const { colors } = useTheme();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const shown = faqs.filter(
    (f) => !q.trim() || `${f.q} ${f.a}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <AuthLayout
      onBack={onBack}
      headerTitle="Suporte"
      footer={<Button label="Falar com o suporte · 24h" iconLeft="MessageCircle" onPress={onNew} />}
    >
      {emergency ? (
        <View style={styles.emergency}>
          <View style={styles.row}>
            <View style={styles.siren}>
              <Icon name="Siren" size={20} color="#FFFFFF" />
            </View>
            <View style={styles.flex}>
              <Text variant="title3" color={colors.text}>
                Emergência na rua?
              </Text>
              <Text variant="small" tone="secondary">
                Acidente, assalto ou risco
              </Text>
            </View>
            <Button
              label="Ligar 190"
              variant="danger"
              size="sm"
              onPress={() => void Linking.openURL('tel:190')}
            />
          </View>
        </View>
      ) : null}
      <Input
        label="Como podemos ajudar?"
        value={q}
        onChangeText={setQ}
        placeholder="Busque uma dúvida"
      />
      <View style={styles.topics}>
        {topics.map((t) => (
          <Pressable
            key={t.t}
            onPress={() => onTopic(t.category)}
            accessibilityRole="button"
            style={[styles.topic, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Icon name={t.icon} size={20} color={colors.text} />
            <Text variant="small">{t.t}</Text>
          </Pressable>
        ))}
      </View>
      {tickets.length ? (
        <>
          <SectionLabel>Seus chamados</SectionLabel>
          <ListGroup>
            {tickets.map((t) => (
              <ListItem
                key={t.id}
                icon="MessagesSquare"
                title={t.subject}
                subtitle={t.when}
                right={<Badge label={t.statusLabel} tone={t.done ? 'success' : 'warning'} />}
                onPress={() => onOpenTicket(t.id)}
              />
            ))}
          </ListGroup>
        </>
      ) : null}
      <SectionLabel>Perguntas frequentes</SectionLabel>
      <Card padding={0}>
        {shown.map((f, i) => (
          <Pressable
            key={f.q}
            onPress={() => setOpen(open === i ? null : i)}
            style={[styles.faq, i ? { borderTopWidth: 1, borderTopColor: colors.border } : null]}
            accessibilityRole="button"
            accessibilityState={{ expanded: open === i }}
          >
            <View style={styles.row}>
              <Text variant="bodyStrong" style={styles.flex}>
                {f.q}
              </Text>
              <Icon
                name={open === i ? 'ChevronUp' : 'ChevronDown'}
                size={18}
                color={colors.textSecondary}
              />
            </View>
            {open === i ? (
              <Text tone="secondary" style={{ marginTop: 6 }}>
                {f.a}
              </Text>
            ) : null}
          </Pressable>
        ))}
        {!shown.length ? (
          <Text tone="secondary" style={styles.faq}>
            Nada encontrado. Fale com o suporte.
          </Text>
        ) : null}
      </Card>
    </AuthLayout>
  );
}

export interface SupportNewProps {
  onBack: () => void;
  categories: { value: string; label: string }[];
  initialCategory?: string;
  context?: string;
  onSubmit: (input: { category: string; subject: string; message: string }) => Promise<void>;
}

/** Novo chamado: tema, assunto e mensagem. */
export function SupportNew({
  onBack,
  categories,
  initialCategory,
  context,
  onSubmit,
}: SupportNewProps) {
  const [category, setCategory] = useState(initialCategory ?? categories[0]?.value ?? 'outros');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        category,
        subject: subject.trim() || (categories.find((c) => c.value === category)?.label ?? 'Ajuda'),
        message,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir o chamado.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <AuthLayout
      onBack={onBack}
      headerTitle="Falar com o suporte"
      subtitle={context ?? 'Respondemos por aqui, 24 horas por dia.'}
      footer={
        <Button
          label="Enviar"
          loading={busy}
          disabled={message.trim().length < 5}
          onPress={() => void submit()}
        />
      }
    >
      <SectionLabel>Sobre o quê?</SectionLabel>
      <View style={styles.chips}>
        {categories.map((c) => (
          <Chip
            key={c.value}
            label={c.label}
            size="sm"
            selected={c.value === category}
            onPress={() => setCategory(c.value)}
          />
        ))}
      </View>
      <Input
        label="Assunto (opcional)"
        value={subject}
        onChangeText={setSubject}
        maxLength={120}
        placeholder="Resumo em poucas palavras"
      />
      <Input
        label="Conte o que aconteceu"
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={2000}
        placeholder="Quanto mais detalhes, mais rápido resolvemos."
      />
      <FormError message={error} />
    </AuthLayout>
  );
}

export interface ReportFormProps {
  onBack: () => void;
  who: string;
  reasons: string[];
  onSubmit: (reason: string, details: string) => Promise<void>;
}

/** Denúncia ligada a um pedido. */
export function ReportForm({ onBack, who, reasons, onSubmit }: ReportFormProps) {
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const submit = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(reason, details.trim());
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar.');
    } finally {
      setBusy(false);
    }
  };
  if (done) {
    return (
      <AuthLayout
        onBack={onBack}
        headerTitle="Denúncia enviada"
        footer={<Button label="Fechar" onPress={onBack} />}
      >
        <Card tone="limeSoft">
          <Text variant="title3">Recebemos sua denúncia</Text>
          <Text tone="secondary">
            Nossa equipe analisa em até 24 horas. {who} não fica sabendo quem denunciou.
          </Text>
        </Card>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      onBack={onBack}
      headerTitle="Denunciar"
      title={`O que aconteceu com ${who}?`}
      subtitle="A denúncia é sigilosa e vai para a equipe de segurança."
      footer={
        <Button
          label="Enviar denúncia"
          variant="danger"
          loading={busy}
          disabled={!reason}
          onPress={() => void submit()}
        />
      }
    >
      <ListGroup>
        {reasons.map((r) => (
          <ListItem
            key={r}
            title={r}
            icon={reason === r ? 'CircleCheck' : 'Circle'}
            onPress={() => setReason(r)}
          />
        ))}
      </ListGroup>
      <Input
        label="Detalhes (opcional)"
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={1000}
      />
      <FormError message={error} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  emergency: { backgroundColor: '#FEF2F2', borderRadius: 24, padding: 16 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  siren: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: palette.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  topic: { width: '48%', flexGrow: 1, borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  faq: { padding: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
