import { roundCents, type Cents } from './money';
import { formatBRL, formatKm } from './format';

export type PackageSize = 'P' | 'M' | 'G';

/** Regra de preço por cidade (tabela `pricing_rules`). Valores em centavos. */
export interface PricingRule {
  base: Cents;
  perKm: Cents;
  /** Taxa por tamanho. P costuma ser 0 ("Incluso"). */
  sizeFees: Record<PackageSize, Cents>;
  /** Taxa de serviço fixa cobrada do cliente na entrega Express. */
  serviceFee: Cents;
  /** Multiplicador aplicado ao frete entre `nightStartHour` e `nightEndHour`. */
  nightMultiplier: number;
  nightStartHour: number;
  nightEndHour: number;
  /** Fração (0.08 = 8%) da plataforma sobre turnos e sobre o frete Express. */
  platformFeePct: number;
  minFare: Cents;
}

/** Regra de lançamento em Mateus Leme (MG), conforme as telas de referência. */
export const MATEUS_LEME_RULE: PricingRule = {
  base: 600,
  perKm: 180,
  sizeFees: { P: 0, M: 200, G: 450 },
  serviceFee: 150,
  nightMultiplier: 1.2,
  nightStartHour: 22,
  nightEndHour: 6,
  platformFeePct: 0.08,
  minFare: 900,
};

export const SIZE_LABELS: Record<PackageSize, { name: string; weight: string; maxKg: number }> = {
  P: { name: 'Pequeno', weight: 'até 2 kg', maxKg: 2 },
  M: { name: 'Médio', weight: 'até 8 kg', maxKg: 8 },
  G: { name: 'Grande', weight: 'até 15 kg', maxKg: 15 },
};

export interface PriceLine {
  label: string;
  amount: Cents;
}

export interface ExpressQuote {
  base: Cents;
  distance: Cents;
  sizeFee: Cents;
  /** Ajuste para atingir a tarifa mínima (0 se não se aplica). */
  minFareAdjustment: Cents;
  nightSurcharge: Cents;
  serviceFee: Cents;
  /** Frete = max(mínimo, base + distância + tamanho) × noturno. */
  freight: Cents;
  total: Cents;
  /** Quanto vai para o motoboy e quanto fica com a plataforma. */
  courierAmount: Cents;
  platformAmount: Cents;
  isNight: boolean;
  lines: PriceLine[];
}

export function isNightHour(
  hour: number,
  rule: Pick<PricingRule, 'nightStartHour' | 'nightEndHour'>,
): boolean {
  const { nightStartHour: s, nightEndHour: e } = rule;
  return s > e ? hour >= s || hour < e : hour >= s && hour < e;
}

export interface ExpressInput {
  distanceKm: number;
  size: PackageSize;
  /** Hora local (0–23) da coleta, para o adicional noturno. */
  hour: number;
  rule?: PricingRule;
}

/**
 * Preço da entrega Express:
 * `frete = max(min_fare, base + km × per_km + taxa_tamanho) × multiplicador_noturno`
 * `total = frete + taxa_de_serviço`
 */
export function quoteExpress({
  distanceKm,
  size,
  hour,
  rule = MATEUS_LEME_RULE,
}: ExpressInput): ExpressQuote {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) throw new RangeError('distanceKm inválida');
  const km = Math.round(distanceKm * 10) / 10;
  const base = rule.base;
  const distance = roundCents(km * rule.perKm);
  const sizeFee = rule.sizeFees[size];
  const raw = base + distance + sizeFee;
  const floored = Math.max(rule.minFare, raw);
  const minFareAdjustment = floored - raw;
  const isNight = isNightHour(hour, rule);
  const freight = isNight ? roundCents(floored * rule.nightMultiplier) : floored;
  const nightSurcharge = freight - floored;
  const serviceFee = rule.serviceFee;
  const total = freight + serviceFee;
  const platformAmount = roundCents(freight * rule.platformFeePct) + serviceFee;

  const lines: PriceLine[] = [
    { label: 'Tarifa base', amount: base },
    { label: `Distância · ${formatKm(km)} × ${formatBRL(rule.perKm)}`, amount: distance },
    { label: `Tamanho ${SIZE_LABELS[size].name.toLowerCase()}`, amount: sizeFee },
  ];
  if (minFareAdjustment > 0)
    lines.push({ label: 'Ajuste da tarifa mínima', amount: minFareAdjustment });
  if (nightSurcharge > 0) lines.push({ label: 'Adicional noturno', amount: nightSurcharge });
  lines.push({ label: 'Taxa de serviço', amount: serviceFee });

  return {
    base,
    distance,
    sizeFee,
    minFareAdjustment,
    nightSurcharge,
    serviceFee,
    freight,
    total,
    courierAmount: total - platformAmount,
    platformAmount,
    isNight,
    lines,
  };
}

/** Tabela de preços do motoboy (`courier_pricing`). */
export interface CourierPricing {
  /** Valor do turno padrão (até `shiftHours` horas). */
  shiftPrice: Cents;
  shiftHours: number;
  extraHour: Cents;
  minDelivery: Cents;
  perKm: Cents;
  fuelRule: 'incluso' | 'parte';
  /** Ajuda de combustível por turno quando `fuelRule = 'parte'`. */
  fuelAllowance: Cents;
  /** Taxa por entrega durante o turno (pacote até 10 entregas). */
  perDeliveryPackage: Cents;
}

export interface ShiftInput {
  pricing: CourierPricing;
  hours: number;
  /** Se o cliente quer incluir a taxa por entrega no turno. */
  includePerDelivery: boolean;
  platformFeePct?: number;
}

export interface ShiftQuote {
  hourlyRate: Cents;
  baseHours: number;
  extraHours: number;
  courierAmount: Cents;
  extraAmount: Cents;
  fuel: Cents;
  perDelivery: Cents;
  subtotal: Cents;
  platformFee: Cents;
  total: Cents;
  lines: { label: string; value: string }[];
}

/**
 * Resumo do turno: valor do profissional + horas adicionais + combustível + taxa por entrega + taxa da plataforma.
 */
export function quoteShift({
  pricing,
  hours,
  includePerDelivery,
  platformFeePct = MATEUS_LEME_RULE.platformFeePct,
}: ShiftInput): ShiftQuote {
  if (!Number.isInteger(hours) || hours < 1 || hours > 14)
    throw new RangeError('Turno deve ter de 1 a 14 horas');
  const hourlyRate = roundCents(pricing.shiftPrice / pricing.shiftHours);
  const baseHours = Math.min(hours, pricing.shiftHours);
  const extraHours = Math.max(0, hours - pricing.shiftHours);
  const courierAmount = baseHours * hourlyRate;
  const extraAmount = extraHours * pricing.extraHour;
  const fuel = pricing.fuelRule === 'parte' ? pricing.fuelAllowance : 0;
  const perDelivery = includePerDelivery ? pricing.perDeliveryPackage : 0;
  const subtotal = courierAmount + extraAmount + fuel + perDelivery;
  const platformFee = roundCents(subtotal * platformFeePct);
  const pct = Math.round(platformFeePct * 100);
  return {
    hourlyRate,
    baseHours,
    extraHours,
    courierAmount,
    extraAmount,
    fuel,
    perDelivery,
    subtotal,
    platformFee,
    total: subtotal + platformFee,
    lines: [
      {
        label: `Profissional · ${baseHours}h × ${formatBRL(hourlyRate)}`,
        value: formatBRL(courierAmount),
      },
      {
        label: extraHours
          ? `Horas adicionais · ${extraHours}h × ${formatBRL(pricing.extraHour)}`
          : 'Horas adicionais',
        value: extraHours ? formatBRL(extraAmount) : '—',
      },
      { label: 'Ajuda de combustível', value: fuel ? formatBRL(fuel) : 'Inclusa' },
      {
        label: 'Taxa por entrega · até 10',
        value: perDelivery ? formatBRL(perDelivery) : 'À parte',
      },
      { label: `Taxa da plataforma · ${pct}%`, value: formatBRL(platformFee) },
    ],
  };
}

/** "Como o cliente vê": preço do motoboy + taxa da plataforma. */
export function clientSeesPrice(
  courierCents: Cents,
  platformFeePct: number = MATEUS_LEME_RULE.platformFeePct,
): Cents {
  return roundCents(courierCents * (1 + platformFeePct));
}
