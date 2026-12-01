'use client';

import { useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { isValidPhoneBR, maskPhoneInput, toE164BR } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/feedback';
import { brl, dt, phone as fmtPhone, useRpc } from '@/lib/data';
import { useCurrentCompany } from '@/lib/company';
import type { Team } from '@/lib/team';

export default function Equipe() {
  const { client } = useAuth();
  const company = useCurrentCompany();
  const { data, error, reload } = useRpc<Team>('company_team', { p_company: company.id });
  const [phone, setPhone] = useState('');
  const [limit, setLimit] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  if (company.role !== 'admin') {
    return (
      <Page>
        <PageHeader title="Equipe" />
        <Card>
          <p className="text-sm text-fg-secondary">
            Só o administrador da empresa gerencia a equipe.
          </p>
        </Card>
      </Page>
    );
  }

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    const e164 = toE164BR(phone);
    if (!e164 || !isValidPhoneBR(phone, { mobileOnly: true })) {
      setFormError('Confira o celular com DDD.');
      return;
    }
    const value = limit.trim() ? Number(limit.replace(/\./g, '').replace(',', '.')) : null;
    if (value != null && (!Number.isFinite(value) || value < 0)) {
      setFormError('Confira o limite: use um valor em reais, como 500.');
      return;
    }
    setBusy(true);
    setFormError(null);
    const { error: err } = await client.rpc('invite_company_member', {
      p_company: company.id,
      p_phone: e164,
      p_monthly_limit: value ?? undefined,
    });
    setBusy(false);
    if (err) return setFormError(rpcMessage(err));
    setOk(`Convite enviado para ${phone}.`);
    setPhone('');
    setLimit('');
    await reload();
  };

  return (
    <Page>
      <PageHeader
        title="Equipe"
        subtitle="Quem pode pedir entregas em nome da empresa e quanto cada um pode gastar por mês."
      />
      <ErrorNote message={error} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="flex flex-col gap-3">
          <SectionLabel>Colaboradores</SectionLabel>
          {!data ? (
            <Skeleton className="h-40" />
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {data.members.map((m) => {
                const pct =
                  m.monthly_limit != null && m.monthly_limit > 0
                    ? Math.min(100, (m.spent / m.monthly_limit) * 100)
                    : null;
                return (
                  <li key={m.profile_id} className="flex flex-col gap-2 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{m.name}</span>
                      <Badge tone={m.role === 'admin' ? 'dark' : 'neutral'}>
                        {m.role === 'admin' ? 'Administrador' : 'Solicitante'}
                      </Badge>
                      <span className="ml-auto text-sm text-fg-secondary">{fmtPhone(m.phone)}</span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="text-fg-secondary">
                        Gasto no mês: <strong className="text-fg">{brl(m.spent)}</strong>
                        {m.role === 'admin'
                          ? ' · sem limite'
                          : m.monthly_limit != null
                            ? ` de ${brl(m.monthly_limit)}`
                            : ' · sem limite'}
                      </span>
                    </div>
                    {pct != null && m.role !== 'admin' ? (
                      <div className="h-1.5 overflow-hidden rounded-full bg-fill">
                        <div
                          className={pct >= 90 ? 'h-full bg-danger' : 'h-full bg-lime'}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {data && data.invites.length ? (
            <>
              <SectionLabel className="mt-2">Convites pendentes</SectionLabel>
              <ul className="flex flex-col divide-y divide-hairline">
                {data.invites.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                    <span className="font-semibold">{fmtPhone(i.phone)}</span>
                    <Badge tone="warning">Aguardando cadastro</Badge>
                    <span className="ml-auto text-fg-secondary">
                      {i.monthly_limit != null ? `Limite ${brl(i.monthly_limit)}` : 'Sem limite'} ·{' '}
                      {dt(i.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Card>

        <Card className="flex flex-col gap-4">
          <SectionLabel>Convidar colaborador</SectionLabel>
          <form onSubmit={invite} className="flex flex-col gap-4">
            <Input
              label="Celular com DDD"
              value={phone}
              onChange={(e) => {
                setPhone(maskPhoneInput(e.target.value));
                setOk(null);
              }}
              placeholder="(00) 00000-0000"
              inputMode="tel"
            />
            <Input
              label="Limite por mês, em R$ (opcional)"
              value={limit}
              onChange={(e) => setLimit(e.target.value.replace(/[^\d.,]/g, ''))}
              placeholder="Ex.: 500"
              inputMode="decimal"
              helper="Sem limite, a pessoa pode pedir à vontade."
            />
            <ErrorNote message={formError} />
            {ok ? <p className="text-sm font-semibold text-success">{ok}</p> : null}
            <Button type="submit" disabled={busy || phone.replace(/\D/g, '').length < 10}>
              <UserPlus />
              {busy ? 'Enviando…' : 'Convidar'}
            </Button>
          </form>
          <p className="text-caption text-fg-secondary">
            A pessoa entra no app MotoFreela com esse número e já aparece na equipe.
          </p>
        </Card>
      </div>
    </Page>
  );
}
