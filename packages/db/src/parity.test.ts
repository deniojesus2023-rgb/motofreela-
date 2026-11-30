import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES, canTransition, type Actor, type OrderStatus } from '@motofreela/core';
import type { Database } from './types';

const MIGRATIONS = join(__dirname, '..', 'supabase', 'migrations');
const sql = readdirSync(MIGRATIONS)
  .sort()
  .map((f) => readFileSync(join(MIGRATIONS, f), 'utf8'))
  .join('\n');

/** Lê as linhas `('de', 'para', '{atores}', bool)` do insert em private.order_transitions. */
function sqlTransitions(): Map<string, Set<Actor>> {
  const block = sql.slice(sql.indexOf('insert into private.order_transitions values'));
  const body = block.slice(0, block.indexOf(';'));
  const map = new Map<string, Set<Actor>>();
  for (const m of body.matchAll(/\('(\w+)', '(\w+)', '\{([\w,]+)\}', (true|false)\)/g)) {
    map.set(`${m[1]}>${m[2]}`, new Set(m[3]!.split(',') as Actor[]));
  }
  return map;
}

describe('paridade banco × packages/core', () => {
  it('a máquina de estados do SQL é idêntica à do TypeScript', () => {
    const fromSql = sqlTransitions();
    expect(fromSql.size).toBeGreaterThan(10);
    const actors: Actor[] = ['cliente', 'motoboy', 'admin', 'sistema'];
    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        for (const actor of actors) {
          const inSql = fromSql.get(`${from}>${to}`)?.has(actor) ?? false;
          expect(canTransition(from, to, actor), `${from} → ${to} por ${actor}`).toBe(inSql);
        }
      }
    }
  });

  it('o enum order_status do banco tem os mesmos valores do core', () => {
    type DbStatus = Database['public']['Enums']['order_status'];
    const check: Record<DbStatus, true> = {
      pendente: true,
      buscando: true,
      aceita: true,
      a_caminho_retirada: true,
      coletado: true,
      em_transito: true,
      entregue: true,
      cancelada: true,
      sem_profissionais: true,
    };
    expect(Object.keys(check).sort()).toEqual([...ORDER_STATUSES].sort() as OrderStatus[]);
  });

  it('toda tabela pública tem RLS ligada pela migration', () => {
    expect(sql).toMatch(
      /for t in select tablename from pg_tables where schemaname = 'public' loop\s+execute format\('alter table public\.%I enable row level security'/,
    );
  });
});
