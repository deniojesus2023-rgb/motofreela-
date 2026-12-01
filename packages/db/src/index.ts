export {
  channelName,
  createMotoFreelaClient,
  type MotoFreelaClient,
  type ClientConfig,
} from './client';
export type { Database, Json, Tables, TablesInsert, TablesUpdate, Enums } from './types';

import type { Database } from './types';

type PublicFns = Database['public']['Functions'];

/** Linhas do catálogo de motoboys (RPC `courier_catalog`). */
export type CourierCatalogRow = PublicFns['courier_catalog']['Returns'][number];

/** Resposta da RPC `quote_express` (o jsonb não é tipado pelo gerador). */
export interface ExpressQuoteRow {
  pricing_rule_id: string;
  distance_km: number;
  base: number;
  distance: number;
  size_fee: number;
  min_fare_adjustment: number;
  night_surcharge: number;
  service_fee: number;
  freight: number;
  total: number;
  courier_amount: number;
  platform_amount: number;
  is_night: boolean;
}

/** Resposta da RPC `verify_security_code`. */
export type SecurityCodeCheck =
  { ok: true } | { ok: false; attempts_left: number; escalate: boolean };

/** IDs fixos do seed de desenvolvimento (Mateus Leme). */
export const SEED = {
  cityMateusLeme: '00000000-0000-4000-c000-000000000001',
  juliana: '00000000-0000-4000-a002-000000000001',
  rafael: '00000000-0000-4000-a001-000000000001',
  padariaLeme: '00000000-0000-4000-b001-000000000001',
  orderMF20481: '00000000-0000-4000-f000-000000000001',
} as const;
export * from './auth';
export * from './orders';
export * from './notifications';
export * from './maps';
