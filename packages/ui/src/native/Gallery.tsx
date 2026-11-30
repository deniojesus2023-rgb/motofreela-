import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatBRL, quoteExpress } from '@motofreela/core';
import { light, palette, radius } from '../tokens';
import { Badge, Chip } from './Chip';
import { Button, IconButton } from './Button';
import { Card, ListGroup, ListItem } from './Card';
import { EmptyState, Skeleton, SkeletonCard } from './Feedback';
import { Icon } from './Icon';
import { Input, Segmented, Switch } from './Input';
import { Logo, LogoSymbol } from './Logo';
import { BottomSheet, Modal } from './Overlay';
import { Screen } from './Screen';
import { TAB_BAR_CLEARANCE, TabBar, type TabItem } from './TabBar';
import { SectionLabel, Text } from './Text';
import { useTheme, type ThemePreference } from './theme';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionLabel>{title}</SectionLabel>
      {children}
    </View>
  );
}

export interface ComponentGalleryProps<K extends string> {
  app: 'cliente' | 'motoboy';
  tabs: TabItem<K>[];
  /** Só o app do motoboy expõe a troca de tema por enquanto. */
  themePreference?: ThemePreference;
  onThemeChange?: (p: ThemePreference) => void;
}

/**
 * Prévia viva do design system (substitui o Storybook nos apps Expo).
 * Rota `/preview` em cada app.
 */
export function ComponentGallery<K extends string>({
  app,
  tabs,
  themePreference,
  onThemeChange,
}: ComponentGalleryProps<K>) {
  const { colors, scheme } = useTheme();
  const [cat, setCat] = useState('docs');
  const [tags, setTags] = useState<string[]>(['Pontual']);
  const [self, setSelf] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [modal, setModal] = useState(false);
  const [tab, setTab] = useState<K>(tabs[0]?.key as K);
  const [name, setName] = useState('Marcos Lima');
  const q = quoteExpress({ distanceKm: 3.2, size: 'M', hour: 14 });

  return (
    <View style={styles.flex}>
      <Screen bottomInset={TAB_BAR_CLEARANCE}>
        <View style={styles.header}>
          <Logo on={scheme === 'dark' ? 'escuro' : 'claro'} />
          <Badge label={app === 'cliente' ? 'App do Cliente' : 'App Parceiro'} tone="limeSoft" />
        </View>
        <Text variant="display">Design system</Text>
        <Text tone="secondary">Componentes base da Etapa 1. Compare com as telas em design/.</Text>

        {onThemeChange && themePreference ? (
          <Section title="Aparência">
            <Segmented
              accessibilityLabel="Aparência"
              value={themePreference}
              onChange={onThemeChange}
              options={[
                { value: 'claro', label: 'Claro' },
                { value: 'escuro', label: 'Escuro' },
                { value: 'sistema', label: 'Sistema' },
              ]}
            />
          </Section>
        ) : null}

        <Section title="Cores">
          <View style={styles.swatches}>
            {(
              [
                ['Limão', palette.lime],
                ['Grafite', palette.graphite],
                ['Fundo', colors.bg],
                ['Superfície', colors.surface],
                ['Preench.', colors.fill],
                ['Borda', colors.border],
                ['Sucesso', palette.success],
                ['Alerta', palette.warning],
                ['Erro', palette.error],
              ] as const
            ).map(([n, c]) => (
              <View key={n} style={styles.swatch}>
                <View
                  style={[
                    styles.swatchColor,
                    { backgroundColor: c, borderColor: colors.inputBorder },
                  ]}
                />
                <Text variant="caption" tone="secondary">
                  {n}
                </Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Tipografia">
          <Text variant="hero">Boa tarde, Juliana.</Text>
          <Text variant="title1">Entrega concluída</Text>
          <Text variant="title3">O que vai ser entregue?</Text>
          <Text>Inter 15 — texto corrido do app.</Text>
          <Text variant="small" tone="secondary">
            Inter 14 secundário · Mateus Leme, MG
          </Text>
          <Text variant="number">{formatBRL(q.total)}</Text>
        </Section>

        <Section title="Botões">
          <Button label="Chamar motoboy" trailing={formatBRL(q.total)} />
          <Button label="Continuar" iconRight="ArrowRight" />
          <Button label="Confirmar coleta" variant="dark" size="lg" />
          <Button label="Ver detalhes" variant="outline" />
          <Button label="Adicionar endereço" variant="dashed" iconLeft="Plus" />
          <Button label="Enviar avaliação" disabled />
          <Button label="Cancelar pedido" variant="danger" size="sm" />
          <View style={styles.row}>
            <IconButton icon="ArrowLeft" accessibilityLabel="Voltar" />
            <IconButton icon="Bell" accessibilityLabel="Notificações" variant="plain" badge />
            <IconButton icon="ArrowUpRight" accessibilityLabel="Abrir" variant="dark" />
            <IconButton icon="X" accessibilityLabel="Fechar" />
          </View>
        </Section>

        <Section title="Chips e selos">
          <View style={styles.wrap}>
            {[
              ['docs', 'Documentos', 'FileText'],
              ['compras', 'Compras', 'ShoppingBag'],
              ['pecas', 'Peças', 'Wrench'],
              ['presente', 'Presente', 'Gift'],
              ['outros', 'Outros', 'Package'],
            ].map(([k, l, i]) => (
              <Chip
                key={k}
                label={l as string}
                icon={i as 'FileText'}
                selected={cat === k}
                onPress={() => setCat(k as string)}
              />
            ))}
          </View>
          <View style={styles.wrap}>
            {['Pontual', 'Cuidadoso', 'Educado', 'Boa comunicação', 'Rápido'].map((t) => (
              <Chip
                key={t}
                size="sm"
                label={t}
                selected={tags.includes(t)}
                onPress={() =>
                  setTags((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]))
                }
              />
            ))}
          </View>
          <View style={styles.wrap}>
            <Badge label="Concluída" tone="success" />
            <Badge label="Em andamento" tone="warning" dot />
            <Badge label="Cancelada" tone="error" />
            <Badge label="Express" tone="neutral" />
            <Badge label="Novo" tone="lime" />
            <Badge label="4827 confirmado" tone="success" icon="CircleCheck" />
          </View>
        </Section>

        <Section title="Campos">
          <Card padding={14} style={styles.rowCard}>
            <Text variant="bodyMedium" style={styles.flex}>
              Eu mesma vou receber
            </Text>
            <Switch
              value={self}
              onValueChange={setSelf}
              accessibilityLabel="Eu mesma vou receber"
            />
          </Card>
          <Input label="Nome do destinatário" value={name} onChangeText={setName} />
          <Input
            label="WhatsApp do destinatário"
            defaultValue="(31) 99812-4410"
            keyboardType="phone-pad"
            helper="Ele recebe o link de acompanhamento e o código de entrega."
          />
          <Input label="CPF" defaultValue="111.111.111-11" error="CPF inválido" iconLeft="IdCard" />
          <Input
            label="Observações (opcional)"
            multiline
            defaultValue="Envelope lacrado. Entregar na recepção."
          />
        </Section>

        <Section title="Cartões e listas">
          <Card
            tone="lime"
            onPress={() => undefined}
            accessibilityLabel="Enviar objeto"
            style={styles.rowCard}
          >
            <View style={styles.flex}>
              <Text variant="title3" color={palette.graphite}>
                Enviar objeto
              </Text>
              <Text variant="small" color={palette.graphite}>
                Coleta em cerca de 6 min
              </Text>
            </View>
            <View style={styles.arrowTile}>
              <Icon name="ArrowUpRight" color={palette.lime} />
            </View>
          </Card>
          <Card tone="ink">
            <Text variant="label" color={palette.lime}>
              Ganhos hoje
            </Text>
            <Text variant="display" color="#FFFFFF">
              R$ 186,40
            </Text>
            <Badge label="Online" tone="lime" dot />
          </Card>
          <ListGroup>
            <ListItem icon="Receipt" title="Pedido" value="#MF-20481" />
            {q.lines.map((l) => (
              <ListItem key={l.label} title={l.label} value={formatBRL(l.amount)} />
            ))}
            <ListItem
              icon="House"
              title="Casa"
              subtitle="R. Coronel Bento, 88 — Centro"
              chevron
              onPress={() => undefined}
            />
            <ListItem icon="LogOut" title="Excluir conta" destructive onPress={() => undefined} />
          </ListGroup>
        </Section>

        <Section title="Carregamento e vazio">
          <SkeletonCard />
          <View style={styles.row}>
            <Skeleton width={120} height={24} />
            <Skeleton width={60} height={24} rounded={999} />
          </View>
          <Card>
            <EmptyState
              icon="Inbox"
              title="Sem oportunidades agora"
              description="Fique online. Avisamos quando surgir uma entrega perto de você."
              actionLabel="Atualizar"
              onAction={() => undefined}
            />
          </Card>
        </Section>

        <Section title="Sobreposições">
          <View style={styles.row}>
            <Button
              label="Abrir folha"
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={() => setSheet(true)}
              style={styles.flex}
            />
            <Button
              label="Abrir modal"
              variant="outline"
              size="sm"
              fullWidth={false}
              onPress={() => setModal(true)}
              style={styles.flex}
            />
          </View>
        </Section>

        <Section title="Marca">
          <View style={[styles.row, styles.brand]}>
            <LogoSymbol size={48} />
            <View style={[styles.brandTile, { backgroundColor: palette.graphite }]}>
              <LogoSymbol size={40} on="escuro" />
            </View>
            <View style={[styles.brandTile, { backgroundColor: palette.lime }]}>
              <LogoSymbol size={40} on="limao" />
            </View>
          </View>
        </Section>
      </Screen>

      <TabBar items={tabs} active={tab} onChange={setTab} />

      <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Forma de pagamento">
        <ListGroup>
          <ListItem
            icon="QrCode"
            title="Pix"
            subtitle="Aprovação na hora"
            onPress={() => setSheet(false)}
          />
          <ListItem
            icon="CreditCard"
            title="Cartão de crédito"
            subtitle="Visa •••• 4242"
            onPress={() => setSheet(false)}
          />
          <ListItem
            icon="Banknote"
            title="Dinheiro"
            subtitle="Pague ao motoboy"
            onPress={() => setSheet(false)}
          />
        </ListGroup>
      </BottomSheet>

      <Modal
        visible={modal}
        onClose={() => setModal(false)}
        icon="TriangleAlert"
        tone="danger"
        title="Cancelar entrega?"
        description="O motoboy já está a caminho da retirada. Informe o motivo para cancelar."
        confirmLabel="Cancelar entrega"
        onConfirm={() => setModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  section: { gap: 10, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowCard: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  swatch: { alignItems: 'center', gap: 4, width: 64 },
  swatchColor: { width: 48, height: 48, borderRadius: radius.smPlus, borderWidth: 1 },
  arrowTile: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: light.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { gap: 16 },
  brandTile: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
