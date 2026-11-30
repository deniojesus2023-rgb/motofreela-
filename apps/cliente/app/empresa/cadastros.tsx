import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import {
  formatPhone,
  isValidPhoneBR,
  maskMoneyInput,
  maskPhoneInput,
  toE164BR,
} from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import {
  AuthLayout,
  Badge,
  BottomSheet,
  Button,
  EmptyState,
  FormError,
  Input,
  ListGroup,
  ListItem,
  Segmented,
  Text,
} from '@motofreela/ui/native';
import { useCompanyMode } from '../../src/company';
import { formatPoint, type Point } from '../../src/orders';
import { brl } from '../../src/shifts';

type Aba = 'enderecos' | 'destinatarios' | 'equipe';
type Addr = Point & { id: string };
type Recipient = { id: string; name: string; phone: string | null; address_id: string | null };
type Team = {
  members: {
    profile_id: string;
    name: string;
    phone: string | null;
    role: 'admin' | 'solicitante';
    monthly_limit: number | null;
    spent: number;
  }[];
  invites: { id: string; phone: string; monthly_limit: number | null }[];
};
const money = (s: string) => (s ? maskMoneyInput(s).cents / 100 || null : null);
const mask = (t: string) => maskMoneyInput(t).text;

/** 06 · Cadastros da empresa: endereços, destinatários e equipe. */
export default function Cadastros() {
  const { client, profile } = useAuth();
  const { company } = useCompanyMode();
  const [aba, setAba] = useState<Aba>('enderecos');
  const [addrs, setAddrs] = useState<Addr[]>([]);
  const [recips, setRecips] = useState<Recipient[]>([]);
  const [team, setTeam] = useState<Team | null>(null);
  const [sheet, setSheet] = useState<
    null | 'endereco' | 'destinatario' | 'convite' | { limite: string }
  >(null);
  const [f1, setF1] = useState('');
  const [f2, setF2] = useState('');
  const [places, setPlaces] = useState<Point[]>([]);
  const [picked, setPicked] = useState<Point | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = team?.members.find((m) => m.profile_id === profile?.id)?.role === 'admin';

  const load = useCallback(async () => {
    if (!company) return;
    const [a, r, t] = await Promise.all([
      client
        .from('addresses')
        .select('id, label, street, number, district, lat, lng')
        .eq('company_id', company.id)
        .order('created_at'),
      client
        .from('recipients')
        .select('id, name, phone, address_id')
        .eq('company_id', company.id)
        .order('name'),
      client.rpc('company_team', { p_company: company.id }),
    ]);
    setAddrs(((a.data ?? []) as Addr[]).map((x) => ({ ...x, address_id: x.id })));
    setRecips((r.data as Recipient[]) ?? []);
    setTeam(t.data as unknown as Team);
  }, [client, company]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (sheet !== 'endereco') return;
    const t = setTimeout(async () => {
      const { data } = await client.rpc('search_places', { p_query: f2 });
      setPlaces((data ?? []).filter((p) => p.source === 'cidade').slice(0, 5));
    }, 250);
    return () => clearTimeout(t);
  }, [client, f2, sheet]);

  const open = (s: typeof sheet) => {
    setF1('');
    setF2('');
    setPicked(null);
    setError(null);
    setSheet(s);
  };
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setError(null);
    const { error: e } = await fn();
    if (e) return setError(rpcMessage(e as never));
    setSheet(null);
    await load();
  };

  if (!company) {
    return (
      <AuthLayout onBack={() => router.back()} headerTitle="Cadastros">
        <EmptyState
          icon="Building2"
          title="Escolha a empresa"
          description="No Início, troque para o modo empresa."
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      onBack={() => router.back()}
      headerTitle="Cadastros"
      subtitle="Colaboradores autorizados pedem entregas e contratam turnos usando o pagamento da empresa, dentro do limite mensal definido."
      footer={
        aba === 'enderecos' ? (
          <Button label="Adicionar endereço" iconLeft="Plus" onPress={() => open('endereco')} />
        ) : aba === 'destinatarios' ? (
          <Button
            label="Adicionar destinatário"
            iconLeft="Plus"
            onPress={() => open('destinatario')}
          />
        ) : isAdmin ? (
          <Button
            label="Convidar colaborador"
            iconLeft="UserPlus"
            onPress={() => open('convite')}
          />
        ) : null
      }
    >
      <Segmented
        accessibilityLabel="Cadastro"
        value={aba}
        onChange={setAba}
        options={[
          { value: 'enderecos', label: 'Endereços' },
          { value: 'destinatarios', label: 'Destinatários' },
          { value: 'equipe', label: 'Equipe' },
        ]}
      />
      {aba === 'enderecos' ? (
        addrs.length ? (
          <ListGroup>
            {addrs.map((a) => (
              <ListItem
                key={a.id}
                icon="Store"
                title={a.label ?? a.street}
                subtitle={formatPoint(a)}
                right={
                  isAdmin ? (
                    <Button
                      label="Remover"
                      variant="ghost"
                      size="sm"
                      onPress={() =>
                        void run(() => client.from('addresses').delete().eq('id', a.id))
                      }
                    />
                  ) : undefined
                }
              />
            ))}
          </ListGroup>
        ) : (
          <EmptyState
            icon="MapPin"
            title="Nenhum endereço"
            description="Cadastre a loja, o depósito ou outros pontos de retirada."
          />
        )
      ) : null}
      {aba === 'destinatarios' ? (
        recips.length ? (
          <ListGroup>
            {recips.map((r) => (
              <ListItem
                key={r.id}
                icon="UserRound"
                title={r.name}
                subtitle={r.phone ? formatPhone(r.phone.replace(/^\+55/, '')) : 'Sem WhatsApp'}
                right={
                  <Button
                    label="Remover"
                    variant="ghost"
                    size="sm"
                    onPress={() =>
                      void run(() => client.from('recipients').delete().eq('id', r.id))
                    }
                  />
                }
              />
            ))}
          </ListGroup>
        ) : (
          <EmptyState
            icon="Users"
            title="Nenhum destinatário"
            description="Salve clientes frequentes para pedir mais rápido."
          />
        )
      ) : null}
      {aba === 'equipe' && team ? (
        <>
          <ListGroup>
            {team.members.map((m) => (
              <ListItem
                key={m.profile_id}
                icon={m.role === 'admin' ? 'ShieldCheck' : 'UserRound'}
                title={`${m.name}${m.profile_id === profile?.id ? ' (você)' : ''}`}
                subtitle={
                  m.role === 'admin'
                    ? 'Administrador · sem limite'
                    : `Usou ${brl(m.spent)} de ${m.monthly_limit != null ? brl(m.monthly_limit) : 'sem limite'} no mês`
                }
                right={
                  isAdmin && m.role !== 'admin' ? (
                    <Button
                      label="Limite"
                      variant="ghost"
                      size="sm"
                      onPress={() => {
                        open({ limite: m.profile_id });
                        setF1(
                          m.monthly_limit != null
                            ? mask(String(Math.round(m.monthly_limit * 100)))
                            : '',
                        );
                      }}
                    />
                  ) : undefined
                }
              />
            ))}
          </ListGroup>
          {team.invites.length ? (
            <>
              <Text variant="title3">Convites pendentes</Text>
              <ListGroup>
                {team.invites.map((i) => (
                  <ListItem
                    key={i.id}
                    icon="Mail"
                    title={formatPhone(i.phone.replace(/^\+55/, ''))}
                    subtitle={
                      i.monthly_limit != null ? `Limite ${brl(i.monthly_limit)}` : 'Sem limite'
                    }
                    right={
                      isAdmin ? (
                        <Button
                          label="Cancelar"
                          variant="ghost"
                          size="sm"
                          onPress={() =>
                            void run(() => client.from('company_invites').delete().eq('id', i.id))
                          }
                        />
                      ) : (
                        <Badge label="Pendente" tone="warning" />
                      )
                    }
                  />
                ))}
              </ListGroup>
              <Text variant="caption" tone="secondary">
                A pessoa entra na equipe ao criar a conta com esse celular.
              </Text>
            </>
          ) : null}
        </>
      ) : null}
      <FormError message={sheet ? null : error} />

      <BottomSheet
        visible={sheet !== null}
        onClose={() => setSheet(null)}
        title={
          sheet === 'endereco'
            ? 'Novo endereço'
            : sheet === 'destinatario'
              ? 'Novo destinatário'
              : sheet === 'convite'
                ? 'Convidar colaborador'
                : 'Limite mensal'
        }
      >
        {sheet === 'endereco' ? (
          <>
            <Input label="Nome (ex.: Depósito)" value={f1} onChangeText={setF1} />
            <Input
              label="Buscar endereço"
              value={f2}
              onChangeText={setF2}
              placeholder="Rua ou lugar em Mateus Leme"
            />
            <ListGroup>
              {places.map((p) => (
                <ListItem
                  key={`${p.street}${p.number}`}
                  icon={picked === p ? 'CircleCheck' : 'MapPin'}
                  title={p.label ?? p.street}
                  subtitle={formatPoint(p)}
                  onPress={() => setPicked(p)}
                />
              ))}
            </ListGroup>
            <Button
              label="Salvar endereço"
              disabled={!picked}
              onPress={() =>
                picked &&
                void run(() =>
                  client.from('addresses').insert({
                    company_id: company.id,
                    city_id: profile?.city_id ?? '',
                    label: f1.trim() || picked.label || null,
                    street: picked.street,
                    number: picked.number ?? 's/n',
                    district: picked.district,
                    lat: picked.lat,
                    lng: picked.lng,
                  }),
                )
              }
            />
          </>
        ) : sheet === 'destinatario' ? (
          <>
            <Input label="Nome" value={f1} onChangeText={setF1} autoCapitalize="words" />
            <Input
              label="WhatsApp (opcional)"
              value={f2}
              onChangeText={(t) => setF2(maskPhoneInput(t))}
              keyboardType="phone-pad"
            />
            <Button
              label="Salvar destinatário"
              disabled={f1.trim().length < 2 || (f2 !== '' && !isValidPhoneBR(f2))}
              onPress={() =>
                void run(() =>
                  client
                    .from('recipients')
                    .insert({
                      company_id: company.id,
                      name: f1.trim(),
                      phone: f2 ? toE164BR(f2) : null,
                    }),
                )
              }
            />
          </>
        ) : sheet === 'convite' ? (
          <>
            <Input
              label="Celular com DDD"
              value={f1}
              onChangeText={(t) => setF1(maskPhoneInput(t))}
              keyboardType="phone-pad"
            />
            <Input
              label="Limite mensal (opcional)"
              value={f2}
              onChangeText={(t) => setF2(t.replace(/\D/g, '') ? mask(t) : '')}
              keyboardType="number-pad"
              placeholder="R$ 0,00"
            />
            <Button
              label="Enviar convite"
              disabled={!isValidPhoneBR(f1, { mobileOnly: true })}
              onPress={() =>
                void run(() =>
                  client.rpc('invite_company_member', {
                    p_company: company.id,
                    p_phone: toE164BR(f1) ?? '',
                    p_monthly_limit: money(f2) ?? undefined,
                  }),
                )
              }
            />
          </>
        ) : sheet ? (
          <>
            <Input
              label="Limite mensal"
              value={f1}
              onChangeText={(t) => setF1(t.replace(/\D/g, '') ? mask(t) : '')}
              keyboardType="number-pad"
              placeholder="Vazio = sem limite"
            />
            <Button
              label="Salvar limite"
              onPress={() =>
                void run(() =>
                  client
                    .from('company_members')
                    .update({ monthly_limit: money(f1) })
                    .eq('company_id', company.id)
                    .eq('profile_id', (sheet as { limite: string }).limite),
                )
              }
            />
          </>
        ) : null}
        <FormError message={error} />
      </BottomSheet>
    </AuthLayout>
  );
}
