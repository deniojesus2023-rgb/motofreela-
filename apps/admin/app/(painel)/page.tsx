import Link from 'next/link';
import { Hammer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/feedback';

export default function VisaoGeral() {
  return (
    <div className="flex max-w-[1128px] flex-col gap-6">
      <header>
        <h1 className="font-display text-[26px] font-bold tracking-tight">Visão geral</h1>
        <p className="text-sm text-fg-secondary">Mateus Leme</p>
      </header>
      <Card>
        <EmptyState
          icon={<Hammer />}
          title="Painel em construção"
          description="KPIs, faturamento e operação ao vivo chegam na Etapa 9, já ligados ao Supabase."
          action={
            <Button asChild variant="outline">
              <Link href="/preview">Ver design system</Link>
            </Button>
          }
        />
      </Card>
    </div>
  );
}
