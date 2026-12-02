'use client';

import { useCallback, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { formatPhone, isValidPhoneBR, maskPhoneInput } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { ROLE_LABEL, useCurrentRestaurant, type MemberRole } from '@/lib/restaurant';

interface Team {
  members: { profile_id: string; name: string; phone: string | null; role: MemberRole }[];
  invites: { phone: string; role: MemberRole; created_at: string }[];
}

const ROLE_HELP: Record<MemberRole, string> = {
  dono: 'Tudo, inclusive convidar a equipe.',
  gerente: 'Cardápio, perfil da loja e pedidos.',
  atendente: 'Pedidos, abrir/fechar e marcar esgotado.',
};

/** Equipe da loja: quem acessa o painel. Convite pelo celular; vale no primeiro acesso. */
export default function Equipe() {
  const { client } = useAuth();
  const r = useCurrentRestaurant();
  const [team, setTeam] = useState<Team | null>(null);
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<MemberRole>('atendente');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await client.rpc('restaurant_team', { p_restaurant: r.id });
    if (e) return setError(rpcMessage(e));
    setTeam((data as unknown as Team) ?? { members: [], invites: [] });
  }, [client, r.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const invite = async () => {
    if (!isValidPhoneBR(phone, { mobileOnly: true })) return setError('Confira o celular com DDD.');
    setBusy(true);
    setError(null);
    setDone(null);
    const e164 = `+55${phone.replace(/\D/g, '')}`;
    const { error: e } = await client.rpc('invite_restaurant_member', {
      p_restaurant: r.id,
      p_phone: e164,
      p_role: role,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setPhone('');
    setDone(`Pronto! ${formatPhone(e164)} entra no painel com esse celular.`);
    await load();
  };

  if (r.role !== 'dono') {
    return (
      <Page>
        <PageHeader title="Equipe" />
        <Card>Só o dono da loja gerencia a equipe.</Card>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader title="Equipe" subtitle="Quem acessa o painel da loja." />
      <ErrorNote message={error} />
      <Card className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Input
            label="Celular da pessoa"
            inputMode="tel"
            placeholder="(31) 99999-9999"
            value={phone}
            onChange={(e) => setPhone(maskPhoneInput(e.target.value))}
            onKeyDown={(e) => e.key === 'Enter' && void invite()}
          />
          <Button disabled={busy} onClick={() => void invite()}>
            <UserPlus /> Convidar
          </Button>
        </div>
        <div className="flex flex-col gap-1.5">
          <Segmented
            label="Papel"
            value={role}
            onChange={setRole}
            options={(['atendente', 'gerente', 'dono'] as const).map((v) => ({
              value: v,
              label: ROLE_LABEL[v],
            }))}
          />
          <span className="text-caption text-fg-secondary">{ROLE_HELP[role]}</span>
        </div>
        {done ? <p className="text-sm font-semibold text-success-fg">{done}</p> : null}
      </Card>

      <SectionLabel>Na equipe</SectionLabel>
      {team === null ? (
        <Skeleton className="h-40" />
      ) : (
        <Card className="flex flex-col p-0">
          {team.members.map((m, i) => (
            <div
              key={m.profile_id}
              className={`flex items-center gap-3 px-4 py-3 ${i ? 'border-t border-[#F0F2EE]' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{m.name || 'Sem nome'}</div>
                <div className="text-caption text-fg-secondary">
                  {m.phone ? formatPhone(m.phone) : '—'}
                </div>
              </div>
              <Badge tone={m.role === 'dono' ? 'dark' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>
            </div>
          ))}
          {team.invites.map((inv) => (
            <div
              key={inv.phone}
              className="flex items-center gap-3 border-t border-[#F0F2EE] px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{formatPhone(inv.phone)}</div>
                <div className="text-caption text-fg-secondary">
                  Convite enviado · entra no primeiro acesso
                </div>
              </div>
              <Badge tone="warning">{ROLE_LABEL[inv.role]}</Badge>
            </div>
          ))}
        </Card>
      )}
    </Page>
  );
}
