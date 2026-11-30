/** Tipos de domínio compartilhados (espelham o schema do Postgres da Etapa 2). */
export type Role = 'cliente' | 'empresa_membro' | 'motoboy' | 'admin';
export type AdminRole = 'super_admin' | 'operacao' | 'financeiro' | 'suporte';
export type OrderType = 'express' | 'empresa' | 'agendada' | 'recorrente';
export type PaymentMethod = 'pix' | 'cartao' | 'dinheiro' | 'faturado';
export type CourierStatus = 'pendente' | 'em_analise' | 'aprovado' | 'bloqueado';
export type DocumentKind = 'cnh_frente' | 'cnh_verso' | 'crlv' | 'selfie';
export type DocumentStatus = 'enviado' | 'em_analise' | 'aprovado' | 'recusado';
export type ShiftStatus = 'aguardando' | 'confirmado' | 'recusado' | 'cancelado' | 'concluido';
export type OfferResponse = 'aceita' | 'recusada' | 'expirada';
export type WalletEntryKind = 'ganho' | 'taxa' | 'saque' | 'ajuste';
export type ThemePreference = 'claro' | 'escuro' | 'sistema';
export type DeliveryCategory = 'documentos' | 'compras' | 'pecas' | 'presente' | 'outros';

export const DELIVERY_CATEGORIES: { id: DeliveryCategory; label: string; icon: string }[] = [
  { id: 'documentos', label: 'Documentos', icon: 'FileText' },
  { id: 'compras', label: 'Compras', icon: 'ShoppingBag' },
  { id: 'pecas', label: 'Peças', icon: 'Wrench' },
  { id: 'presente', label: 'Presente', icon: 'Gift' },
  { id: 'outros', label: 'Outros', icon: 'Package' },
];

/** Só pode ficar online com cadastro aprovado. */
export const canGoOnline = (status: CourierStatus): boolean => status === 'aprovado';
