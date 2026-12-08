'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle, SectionLabel } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DataTable, ErrorNote, Page, PageHeader } from '@/components/page';
import { ADMIN_ROLE_LABEL } from '@/lib/supabase';
import { dt, useRpc } from '@/lib/admin';
import { adminSoundsOn, setAdminSounds } from '@/components/admin-sounds';

type Member = {
  id: string;
  nome: string;
  email: string | null;
  papel: string;
  desde: string;
  ultimo_acesso: string | null;
};
type Audit = {
  id: number;
  action: string;
  entity: string;
  entity_id: string | null;
  diff: unknown;
  created_at: string;
  admin: { full_name: string } | null;
};

/** Nomes legíveis das tabelas na auditoria. */
const ENTITY: Record<string, string> = {
  restaurants: 'restaurante',
  restaurant_members: 'equipe da loja',
  restaurant_invites: 'convite da loja',
  food_orders: 'pedido do Food',
  reward_rules: 'regra de pontos',
  reward_tiers: 'nível',
  reward_prizes: 'prêmio',
  reward_missions: 'missão',
  reward_coupons: 'cupom',
  reward_redemptions: 'resgate',
  reward_ledger: 'pontos',
  customer_referrals: 'indicação de cliente',
  settings: 'configuração',
  pricing_rules: 'regra de preço',
  orders: 'pedido',
  couriers: 'motoboy',
  profiles: 'perfil',
};

export default function Configuracoes() {
  const { client, profile } = useAuth();
  const isSuper = profile?.admin_role === 'super_admin';
  const settings = useRpc<Record<string, unknown>>('admin_settings');
  const team = useRpc<Member[]>('admin_team');
  const [audit, setAudit] = useState<Audit[] | null>(null);
  const [fee, setFee] = useState('');
  const [min, setMin] = useState('');
  const [radius, setRadius] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [sons, setSons] = useState(true);
  useEffect(() => setSons(adminSoundsOn()), []);

  useEffect(() => {
    if (!settings.data) return;
    setFee(String(settings.data.payout_fee ?? '').replace('.', ','));
    setMin(String(settings.data.payout_min ?? '').replace('.', ','));
    setRadius(String(settings.data.dispatch_radius_km ?? 15).replace('.', ','));
  }, [settings.data]);
  useEffect(() => {
    if (!isSuper) return;
    void client
      .from('admin_audit')
      .select('id, action, entity, entity_id, diff, created_at, admin:profiles(full_name)')
      .order('created_at', { ascending: false })
      .limit(80)
      .then(({ data }) => setAudit((data as unknown as Audit[]) ?? []));
  }, [client, isSuper]);

  const set = async (key: string, value: unknown, label: string) => {
    setError(null);
    setOk(null);
    const { error: e } = await client.rpc('admin_set_setting', {
      p_key: key,
      p_value: value as never,
    });
    if (e) return setError(rpcMessage(e));
    setOk(`${label} salvo.`);
    await settings.reload();
  };
  const role = async (id: string, r: string) => {
    const { error: e } = await client.rpc('admin_set_role', { p_profile: id, p_role: r as never });
    if (e) setError(rpcMessage(e));
    await team.reload();
  };
  const simulation = settings.data?.simulation === true;

  return (
    <Page>
      <PageHeader
        title="Configurações"
        subtitle={
          isSuper
            ? 'Ajustes da operação, equipe e auditoria'
            : 'Somente o super-admin altera estas configurações'
        }
      />
      <ErrorNote message={error ?? settings.error} />
      {ok ? (
        <p className="rounded-xl bg-success-bg px-4 py-3 text-sm text-success-fg">{ok}</p>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <CardTitle>Motoboy simulado</CardTitle>
          <CardDescription>
            Para testar sem entregadores reais: um motoboy simulado aceita, coleta e entrega. Só
            funciona com esta opção ligada e com o app em modo de teste. Em produção, deixe
            desligado.
          </CardDescription>
          <div className="flex items-center gap-3">
            <Badge tone={simulation ? 'warning' : 'success'} dot>
              {simulation ? 'Ligado' : 'Desligado'}
            </Badge>
            {isSuper ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void set('simulation', !simulation, 'Simulação')}
              >
                {simulation ? 'Desligar' : 'Ligar'}
              </Button>
            ) : null}
          </div>
        </Card>
        <Card className="flex flex-col gap-3">
          <CardTitle>Sons do painel</CardTitle>
          <CardDescription>
            Alerta para chamado urgente, pedido sem profissionais, denúncia nova e cadastro na fila.
            Vale só para este navegador.
          </CardDescription>
          <div className="flex items-center gap-3">
            <Badge tone={sons ? 'success' : 'neutral'} dot>
              {sons ? 'Ligados' : 'Desligados'}
            </Badge>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setAdminSounds(!sons);
                setSons(!sons);
                if (!sons) void new Audio('/sounds/aviso.wav').play().catch(() => undefined);
              }}
            >
              {sons ? 'Desligar' : 'Ligar e testar'}
            </Button>
          </div>
        </Card>
        <Card className="flex flex-col gap-3">
          <CardTitle>Raio das ofertas</CardTitle>
          <CardDescription>
            Só recebe a oferta de entrega o motoboy que estiver a até esta distância do local de
            retirada. Evita mandar oferta para quem está longe da cidade.
          </CardDescription>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Distância máxima (km)"
              value={radius}
              onChange={(e) => setRadius(e.target.value.replace(/[^\d,]/g, ''))}
              disabled={!isSuper}
              inputMode="decimal"
            />
          </div>
          {isSuper ? (
            <div>
              <Button
                size="sm"
                onClick={() =>
                  void set(
                    'dispatch_radius_km',
                    Number(radius.replace(',', '.')),
                    'Raio das ofertas',
                  )
                }
              >
                Salvar
              </Button>
            </div>
          ) : null}
        </Card>
        <Card className="flex flex-col gap-3">
          <CardTitle>Saques via Pix</CardTitle>
          <CardDescription>
            O primeiro saque do dia é grátis; a partir do segundo vale a taxa abaixo.
          </CardDescription>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Taxa (R$)"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              disabled={!isSuper}
              inputMode="decimal"
            />
            <Input
              label="Saque mínimo (R$)"
              value={min}
              onChange={(e) => setMin(e.target.value)}
              disabled={!isSuper}
              inputMode="decimal"
            />
          </div>
          {isSuper ? (
            <div>
              <Button
                size="sm"
                onClick={() =>
                  void (async () => {
                    await set('payout_fee', Number(fee.replace(',', '.')), 'Taxa de saque');
                    await set('payout_min', Number(min.replace(',', '.')), 'Saque mínimo');
                  })()
                }
              >
                Salvar
              </Button>
            </div>
          ) : null}
        </Card>
      </div>
      <SectionLabel>Equipe do painel</SectionLabel>
      <DataTable
        rows={team.data}
        rowKey={(m) => m.id}
        columns={[
          {
            key: 'n',
            label: 'Pessoa',
            render: (m) => (
              <div>
                <div className="font-semibold">{m.nome}</div>
                <div className="text-caption text-fg-secondary">{m.email ?? '—'}</div>
              </div>
            ),
          },
          {
            key: 'p',
            label: 'Papel',
            render: (m) =>
              isSuper && m.id !== profile?.id ? (
                <select
                  className="h-10 rounded-xl border border-input-border bg-surface px-3 text-sm"
                  value={m.papel}
                  onChange={(e) => void role(m.id, e.target.value)}
                  aria-label={`Papel de ${m.nome}`}
                >
                  {Object.entries(ADMIN_ROLE_LABEL).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : (
                <Badge tone="neutral">{ADMIN_ROLE_LABEL[m.papel] ?? m.papel}</Badge>
              ),
          },
          { key: 'u', label: 'Último acesso', render: (m) => dt(m.ultimo_acesso) },
        ]}
      />
      <p className="text-sm text-fg-secondary">
        Operação: motoboys, mapa e preços · Financeiro: repasses e preços · Suporte: chamados e
        denúncias · Super-admin: tudo, inclusive equipe e configurações.
      </p>
      {isSuper ? (
        <>
          <SectionLabel>Auditoria · últimas ações da equipe</SectionLabel>
          <DataTable
            rows={audit}
            rowKey={(a) => String(a.id)}
            columns={[
              { key: 'w', label: 'Quando', render: (a) => dt(a.created_at) },
              { key: 'q', label: 'Quem', render: (a) => a.admin?.full_name ?? '—' },
              {
                key: 'a',
                label: 'Ação',
                render: (a) => `${a.action} · ${ENTITY[a.entity] ?? a.entity}`,
              },
              {
                key: 'd',
                label: 'Detalhes',
                render: (a) => (
                  <code className="line-clamp-2 max-w-[420px] break-all text-caption">
                    {JSON.stringify(a.diff)}
                  </code>
                ),
              },
            ]}
          />
        </>
      ) : null}
    </Page>
  );
}
