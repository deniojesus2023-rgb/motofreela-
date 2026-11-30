'use client';

import { useEffect, useRef } from 'react';
import { useAuth } from '@motofreela/auth';

type Counts = { urgentes: number; sem_profissionais: number; fila: number; denuncias: number };
const KEY = 'mf.admin.sons';

export const adminSoundsOn = () => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};
export const setAdminSounds = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // navegador sem armazenamento: segue com o padrão
  }
};

function play(name: string) {
  if (!adminSoundsOn()) return;
  const a = new Audio(`/sounds/${name}.wav`);
  void a.play().catch(() => undefined);
}

/**
 * Avisos sonoros do painel, conferidos a cada 20 s: chamado urgente (forte),
 * pedido sem profissionais e denúncia (médio), cadastro novo na fila (sutil).
 */
export function AdminSounds() {
  const { client } = useAuth();
  const last = useRef<Counts | null>(null);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const [o, t] = await Promise.all([
        client.rpc('admin_overview'),
        client.rpc('admin_tickets', { p_status: 'abertos' }),
      ]);
      if (!alive || o.error) return;
      const ov = o.data as {
        sem_profissionais: number;
        fila_aprovacao: number;
        denuncias_abertas: number;
      };
      const tickets = (t.data as { prioridade: string }[] | null) ?? [];
      const now: Counts = {
        urgentes: tickets.filter((x) => x.prioridade === 'alta').length,
        sem_profissionais: ov.sem_profissionais,
        fila: ov.fila_aprovacao,
        denuncias: ov.denuncias_abertas,
      };
      const prev = last.current;
      last.current = now;
      if (!prev) return;
      if (now.urgentes > prev.urgentes) play('alerta');
      else if (now.sem_profissionais > prev.sem_profissionais || now.denuncias > prev.denuncias)
        play('atencao');
      else if (now.fila > prev.fila) play('aviso');
    };
    void check();
    const i = setInterval(() => void check(), 20_000);
    return () => {
      alive = false;
      clearInterval(i);
    };
  }, [client]);
  return null;
}
