'use client';

import { useState, type ReactNode } from 'react';
import { ArrowRight, Bike, Inbox, Plus, Search, TrendingUp } from 'lucide-react';
import { formatBRL, quoteExpress } from '@motofreela/core';
import { dark, light, palette } from '@motofreela/ui/tokens';
import { Badge, CountBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle, SectionLabel } from '@/components/ui/card';
import { Dialog, Sheet } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { LogoSymbol } from '@/components/ui/logo';
import { Segmented } from '@/components/ui/segmented';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <SectionLabel>{title}</SectionLabel>
      {children}
    </section>
  );
}

const swatches = [
  ['Limão', palette.lime],
  ['Grafite', palette.graphite],
  ['Fundo', light.bg],
  ['Superfície', light.surface],
  ['Preenchimento', light.fill],
  ['Borda', light.border],
  ['Borda input', light.inputBorder],
  ['Texto 2º', light.textSecondary],
  ['Limão suave', palette.limeSoft],
  ['Sucesso', palette.success],
  ['Alerta', palette.warning],
  ['Erro', palette.error],
] as const;

export function Gallery() {
  const [period, setPeriod] = useState<'hoje' | '7d' | '30d'>('30d');
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const q = quoteExpress({ distanceKm: 3.2, size: 'M', hour: 14 });

  return (
    <div className="flex max-w-[1128px] flex-col gap-8">
      <header className="flex items-end justify-between gap-6">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight">Design system</h1>
          <p className="text-sm text-fg-secondary">Tokens e componentes base · Etapa 1</p>
        </div>
        <Segmented
          label="Período"
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'hoje', label: 'Hoje' },
            { value: '7d', label: '7 dias' },
            { value: '30d', label: '30 dias' },
          ]}
        />
      </header>

      <Section title="Cores — claro">
        <div className="grid grid-cols-6 gap-3">
          {swatches.map(([n, c]) => (
            <div key={n} className="flex flex-col gap-1.5">
              <div
                className="h-14 rounded-sm-plus border border-input-border"
                style={{ background: c }}
              />
              <div className="text-caption font-semibold">{n}</div>
              <div className="font-mono text-caption text-fg-secondary">{c}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Cores — escuro (app do motoboy)">
        <div className="grid grid-cols-6 gap-3 rounded-lg p-4" style={{ background: dark.bg }}>
          {(['bg', 'surface', 'ink', 'fill', 'border', 'text'] as const).map((k) => (
            <div key={k} className="flex flex-col gap-1.5">
              <div
                className="h-14 rounded-sm-plus border"
                style={{ background: dark[k], borderColor: dark.border }}
              />
              <div className="font-mono text-caption" style={{ color: dark.textSecondary }}>
                {k} {dark[k]}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Tipografia">
        <Card className="flex flex-col gap-2">
          <div className="font-display text-[40px] font-bold leading-none tracking-tighter">
            Boa tarde, Juliana.
          </div>
          <div className="font-display text-[26px] font-bold tracking-tight">Visão geral</div>
          <div className="font-display text-lg font-semibold tracking-tight">
            Precisa de atenção
          </div>
          <p className="text-base">Inter 15 — texto corrido do painel.</p>
          <p className="text-sm text-fg-secondary">
            Inter 14 secundário · Mateus Leme · últimos 30 dias
          </p>
          <p className="font-mono text-label text-fg-secondary">#MF-20481 · JetBrains Mono</p>
        </Card>
      </Section>

      <Section title="KPIs">
        <div className="grid grid-cols-4 gap-4">
          <Card tone="ink" className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-sm text-white/70">
              Faturamento bruto (GMV) <TrendingUp className="size-4" strokeWidth={1.6} />
            </div>
            <div className="font-display text-[28px] font-bold tracking-tight">R$ 48.920</div>
            <div className="flex items-center gap-2 text-caption text-white/60">
              <Badge tone="dark" className="bg-white/10">
                +18,4%
              </Badge>{' '}
              vs. 30 dias anteriores
            </div>
          </Card>
          {[
            ['Receita MotoFreela', 'R$ 7.338', '+21,0%'],
            ['Pedidos', '3.412', '+12,7%'],
            ['Ticket médio', formatBRL(q.total), '+5,1%'],
          ].map(([t, v, d]) => (
            <Card key={t} className="flex flex-col gap-2">
              <CardDescription>{t}</CardDescription>
              <div className="font-display text-[28px] font-bold tracking-tight">{v}</div>
              <div className="flex items-center gap-2 text-caption text-fg-secondary">
                <Badge tone="success">{d}</Badge> vs. 30 dias anteriores
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <div className="grid grid-cols-2 gap-6">
        <Section title="Botões">
          <Card className="flex flex-wrap items-center gap-3">
            <Button>Aprovar documentos</Button>
            <Button variant="dark">
              Exportar CSV <ArrowRight />
            </Button>
            <Button variant="outline">Ver detalhes</Button>
            <Button variant="secondary">
              <Plus /> Nova regra
            </Button>
            <Button variant="ghost">Cancelar</Button>
            <Button variant="danger">Recusar</Button>
            <Button disabled>Desabilitado</Button>
            <Button size="icon" variant="secondary" aria-label="Motoboys">
              <Bike />
            </Button>
          </Card>
        </Section>

        <Section title="Selos">
          <Card className="flex flex-wrap items-center gap-2">
            <Badge tone="success">Aprovado</Badge>
            <Badge tone="warning" dot>
              Em análise
            </Badge>
            <Badge tone="error">Recusado</Badge>
            <Badge tone="neutral">Express</Badge>
            <Badge tone="lime">Ao vivo</Badge>
            <Badge tone="dark">Admin</Badge>
            <CountBadge count={3} />
            <CountBadge count={2} tone="error" />
          </Card>
        </Section>

        <Section title="Campos">
          <Card className="flex flex-col gap-4">
            <Input
              placeholder="Buscar pedido, pessoa ou empresa"
              icon={<Search />}
              aria-label="Buscar"
            />
            <Input label="Tarifa base (R$)" defaultValue="6,00" />
            <Input label="CNPJ" defaultValue="11.222.333/0001-80" error="CNPJ inválido" />
          </Card>
        </Section>

        <Section title="Detalhamento de preço (packages/core)">
          <Card className="flex flex-col">
            {q.lines.map((l) => (
              <div
                key={l.label}
                className="flex justify-between border-b border-hairline py-2.5 text-sm last:border-0"
              >
                <span className="text-fg-tertiary">{l.label}</span>
                <span className="font-semibold">{formatBRL(l.amount)}</span>
              </div>
            ))}
            <div className="flex items-baseline justify-between pt-3">
              <span className="font-semibold">Total</span>
              <span className="font-display text-2xl font-bold tracking-tight">
                {formatBRL(q.total)}
              </span>
            </div>
          </Card>
        </Section>

        <Section title="Carregamento e vazio">
          <Card className="flex flex-col gap-3">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </Card>
          <Card>
            <EmptyState
              icon={<Inbox />}
              title="Nenhum chamado aberto"
              description="Quando alguém pedir ajuda, aparece aqui."
            />
          </Card>
        </Section>

        <Section title="Sobreposições e marca">
          <Card className="flex flex-col gap-4">
            <CardTitle>Modal e painel lateral</CardTitle>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setDialog(true)}>
                Abrir modal
              </Button>
              <Button variant="outline" onClick={() => setSheet(true)}>
                Abrir painel
              </Button>
            </div>
            <div className="flex items-center gap-4">
              <LogoSymbol size={44} />
              <div className="grid size-16 place-items-center rounded-lg bg-graphite">
                <LogoSymbol size={36} on="escuro" />
              </div>
              <div className="grid size-16 place-items-center rounded-lg bg-lime">
                <LogoSymbol size={36} on="limao" />
              </div>
            </div>
          </Card>
        </Section>
      </div>

      <Dialog
        open={dialog}
        onOpenChange={setDialog}
        title="Recusar documento?"
        description="O motoboy recebe o motivo e pode reenviar a CNH."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(false)}>
              Voltar
            </Button>
            <Button variant="danger" onClick={() => setDialog(false)}>
              Recusar
            </Button>
          </>
        }
      >
        <Input label="Motivo" placeholder="Ex.: foto ilegível" />
      </Dialog>
      <Sheet
        open={sheet}
        onOpenChange={setSheet}
        title="Pedido #MF-20481"
        description="Documentos para Marcos · Express"
      >
        <p className="text-sm text-fg-secondary">O detalhe completo do pedido chega na Etapa 9.</p>
      </Sheet>
    </div>
  );
}
