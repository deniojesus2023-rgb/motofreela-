import type { ReactNode } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { fontFamily } from '@motofreela/ui';
import { Icon, Skeleton, Text } from '@motofreela/ui/native';
import { brl, etaLabel, foodPhoto, hoursLabel, type FoodListing } from './food';
import { categoryArt, categoryLabel } from './foodArt';

/** Cores da aba Food (referência estilo iFood). */
export const F = {
  ink: '#141414',
  lime: '#CBF938',
  fill: '#F5F6F3',
  sub: '#77756C',
  line: '#ECECE8',
  green: '#5A7A10',
  promoBg: '#F2FBD5',
  star: '#D19A0B',
  gutter: 18,
} as const;

/** Fundo suave do logo quando a loja não tem logo, por categoria. */
const SOFT: Record<string, string> = {
  Marmita: '#FFF1E6',
  Lanches: '#FBF3DE',
  Açaí: '#F1EEFB',
  Doces: '#FDEDF1',
  Pizza: '#FDEEE6',
};

/* ---------------------------------------------------------------- abas */

export function FoodTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (k: T) => void;
}) {
  return (
    <View style={s.tabs} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(t.key)}
            style={s.tab}
          >
            <Text style={[s.tabText, on && s.tabTextOn]}>{t.label}</Text>
            <View style={[s.tabBar, on && s.tabBarOn]} />
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------ grade de categorias */

export interface CatCell {
  key: string;
  label: string;
  art: ImageSourcePropType | null;
  /** Sem ilustração: logo de uma loja da categoria. */
  photo?: string | null;
  icon?: 'LayoutGrid' | 'Store';
}

export function CategoryGrid({
  cells,
  selected,
  onPress,
}: {
  cells: CatCell[];
  selected: string | null;
  onPress: (c: CatCell) => void;
}) {
  return (
    <View style={s.grid}>
      {cells.map((c) => {
        const on = selected === c.key;
        const url = c.art ? null : foodPhoto(c.photo);
        return (
          <Pressable
            key={c.key}
            accessibilityRole="button"
            accessibilityLabel={c.label}
            accessibilityState={{ selected: on }}
            onPress={() => onPress(c)}
            style={s.gridCell}
          >
            <View style={[s.tile, on && s.tileOn]}>
              {c.art ? (
                <Image
                  source={c.art}
                  resizeMode="contain"
                  style={s.tileArt}
                  accessibilityIgnoresInvertColors
                />
              ) : url ? (
                <Image
                  source={{ uri: url }}
                  resizeMode="cover"
                  style={s.tilePhoto}
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <Icon name={c.icon ?? 'Store'} size={24} color={F.ink} />
              )}
            </View>
            <Text style={[s.tileText, on && s.tileTextOn]} numberOfLines={1}>
              {c.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* -------------------------------------------------------------- cabeçalhos */

export function SectionHead({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={s.sectionHead}>
      <Text style={s.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10}>
          <Text style={s.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ----------------------------------------------------------------- logo */

export function StoreLogo({
  path,
  category,
  size,
  grey,
}: {
  path: string | null;
  category: string;
  size: number;
  grey?: boolean;
}) {
  const url = foodPhoto(path);
  const art = categoryArt(category);
  const box = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View
      style={[
        s.logo,
        box,
        { backgroundColor: url ? '#FFFFFF' : (SOFT[categoryLabel(category)] ?? F.fill) },
        grey && s.grey,
      ]}
    >
      {url ? (
        <Image
          source={{ uri: url }}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
          accessibilityIgnoresInvertColors
        />
      ) : art ? (
        <Image
          source={art}
          resizeMode="contain"
          style={{ width: size * 0.72, height: size * 0.72 }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Icon name="Store" size={size * 0.38} color={F.sub} />
      )}
    </View>
  );
}

/* ------------------------------------------------------------- chips */

export function FilterChip({
  label,
  on,
  caret,
  onPress,
}: {
  label: string;
  on?: boolean;
  caret?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      style={[s.chip, on && s.chipOn]}
    >
      <Text style={[s.chipText, on && s.chipTextOn]} numberOfLines={1}>
        {label}
      </Text>
      {caret ? <Icon name="ChevronDown" size={14} color={F.ink} strokeWidth={2} /> : null}
    </Pressable>
  );
}

export function HScroll({ children, gap = 8 }: { children: ReactNode; gap?: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.bleed}
      contentContainerStyle={{ gap, paddingHorizontal: F.gutter }}
    >
      {children}
    </ScrollView>
  );
}

/* ------------------------------------------------------- linha da loja */

const km = (d: number | null) =>
  d == null ? null : d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace('.', ',')} km`;

/** "Abre às 18h" (ou "Abre amanhã"/"Fechada hoje") para a loja fechada. */
const opensAt = (st: FoodListing) => {
  if (!st.opening_hours) return 'Fechada agora';
  const t = hoursLabel({ opening_hours: st.opening_hours, is_open: st.is_open ?? true }, false);
  return t;
};

export function StoreRow({
  store: st,
  promo,
  fav,
  onFav,
  onPress,
  last,
}: {
  store: FoodListing;
  promo: string | null;
  /** `undefined` esconde o coração (sem login ou favoritas indisponíveis). */
  fav: boolean | undefined;
  onFav: () => void;
  onPress: () => void;
  last?: boolean;
}) {
  const closed = !st.open_now;
  const dist = km(st.delivery.distance_km);
  const free = st.delivery.fee === 0;
  const tone = closed ? s.dim : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${st.name}, ${st.category}${closed ? ', fechada' : ''}`}
      onPress={onPress}
      style={[s.row, !last && s.rowLine]}
    >
      <StoreLogo path={st.logo_path} category={st.category} size={62} grey={closed} />
      <View style={s.rowBody}>
        <Text style={[s.rowName, tone]} numberOfLines={1}>
          {st.name}
        </Text>
        <Text style={[s.rowMeta, tone]} numberOfLines={1}>
          <Text style={[s.star, closed && s.dim]}>
            ★ {Number(st.rating_avg).toFixed(1).replace('.', ',')}
          </Text>
          {` · ${categoryLabel(st.category)}`}
          {dist ? ` · ${dist}` : ''}
        </Text>
        {closed ? (
          <Text style={[s.rowMeta, tone]} numberOfLines={1}>
            {opensAt(st)} · Agendar
          </Text>
        ) : (
          <Text style={s.rowMeta} numberOfLines={1}>
            {etaLabel(st.delivery.eta_min)}
            {' · '}
            {free ? (
              <Text style={s.free}>Grátis</Text>
            ) : st.delivery.fee != null ? (
              brl(st.delivery.fee)
            ) : (
              'Taxa no endereço'
            )}
          </Text>
        )}
        {promo && !closed ? (
          <View style={s.promo}>
            <Icon name="TicketPercent" size={13} color={F.green} />
            <Text style={s.promoText} numberOfLines={1}>
              {promo}
            </Text>
          </View>
        ) : null}
      </View>
      {fav !== undefined ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={fav ? `Tirar ${st.name} das favoritas` : `Favoritar ${st.name}`}
          accessibilityState={{ selected: fav }}
          onPress={onFav}
          hitSlop={10}
          style={s.heart}
        >
          <Icon
            name="Heart"
            size={20}
            color={fav ? F.ink : '#B9B7AE'}
            fill={fav ? F.lime : undefined}
          />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

/* ------------------------------------------------------------ skeletons */

export function FoodSkeleton() {
  return (
    <View style={s.skel}>
      <View style={s.grid}>
        {Array.from({ length: 10 }, (_, i) => (
          <View key={i} style={s.gridCell}>
            <Skeleton width={60} height={60} rounded={18} />
            <Skeleton width={44} height={10} rounded={5} />
          </View>
        ))}
      </View>
      <Skeleton height={140} rounded={20} />
      <Skeleton width={120} height={18} rounded={6} />
      <View style={s.skelRow}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} width={68} height={68} rounded={34} />
        ))}
      </View>
      <Skeleton width={80} height={18} rounded={6} />
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[s.row, s.rowLine]}>
          <Skeleton width={62} height={62} rounded={31} />
          <View style={s.rowBody}>
            <Skeleton width="60%" height={14} rounded={6} />
            <Skeleton width="80%" height={11} rounded={5} />
            <Skeleton width="45%" height={11} rounded={5} />
          </View>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  bleed: { marginHorizontal: -F.gutter, flexGrow: 0 },
  tabs: {
    flexDirection: 'row',
    gap: 22,
    borderBottomWidth: 1,
    borderBottomColor: F.line,
    marginHorizontal: -F.gutter,
    paddingHorizontal: F.gutter,
  },
  tab: { paddingTop: 6, alignItems: 'center' },
  tabText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: F.sub, paddingBottom: 9 },
  tabTextOn: { color: F.ink, fontFamily: fontFamily.display },
  tabBar: { height: 3, alignSelf: 'stretch', borderRadius: 2, marginBottom: -1 },
  tabBarOn: { backgroundColor: F.lime },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  gridCell: { width: '20%', alignItems: 'center', gap: 6 },
  tile: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: F.fill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  tileOn: { borderColor: F.lime },
  tileArt: { width: 50, height: 50 },
  tilePhoto: { width: 56, height: 56 },
  tileText: { fontFamily: fontFamily.body, fontSize: 12, lineHeight: 15, color: F.ink },
  tileTextOn: { fontFamily: fontFamily.bodySemibold },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: {
    fontFamily: fontFamily.display,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
    color: F.ink,
  },
  sectionAction: { fontFamily: fontFamily.bodySemibold, fontSize: 14, color: F.green },
  logo: {
    borderWidth: 1,
    borderColor: F.line,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grey:
    Platform.OS === 'web'
      ? ({ filter: 'grayscale(1)', opacity: 0.7 } as object)
      : { opacity: 0.45 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: F.line,
    backgroundColor: '#FFFFFF',
  },
  chipOn: { borderColor: F.ink },
  chipText: { fontFamily: fontFamily.body, fontSize: 13, color: F.ink },
  chipTextOn: { fontFamily: fontFamily.bodySemibold, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: F.line },
  rowBody: { flex: 1, minWidth: 0, gap: 3 },
  rowName: { fontFamily: fontFamily.display, fontSize: 15, lineHeight: 20, color: F.ink },
  rowMeta: { fontFamily: fontFamily.body, fontSize: 13, lineHeight: 18, color: F.sub },
  star: { color: F.star, fontFamily: fontFamily.bodySemibold },
  free: { color: F.green, fontFamily: fontFamily.bodySemibold },
  dim: { color: '#ADABA3' },
  promo: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
    backgroundColor: F.promoBg,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: '100%',
  },
  promoText: { fontFamily: fontFamily.bodySemibold, fontSize: 12, color: F.green, flexShrink: 1 },
  heart: { alignSelf: 'flex-start', paddingTop: 2 },
  skel: { gap: 18 },
  skelRow: { flexDirection: 'row', gap: 14 },
});
