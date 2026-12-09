import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import {
  formatHourRange,
  formatPoint,
  rpcMessage,
  SHIFT_SELECT,
  type ShiftRow,
} from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  Badge,
  Button,
  Card,
  FormError,
  Icon,
  Screen,
  Segmented,
  SectionLabel,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { BackHome } from '../../src/BackHome';
import { brl, dayLabel, isoDay } from '../../src/work';

type Slot = {
  id: string;
  date: string | null;
  weekday: number | null;
  start_time: string;
  end_time: string;
  kind: 'disponivel' | 'bloqueado';
  shift_id: string | null;
};
type Periodo = { key: string; t: string; start: string; end: string };
const PERIODOS: Periodo[] = [
  { key: 'manha', t: 'Manhã', start: '06:00', end: '12:00' },
  { key: 'tarde', t: 'Tarde', start: '12:00', end: '18:00' },
  { key: 'noite', t: 'Noite', start: '18:00', end: '23:00' },
];
const overlaps = (a1: string, a2: string, b1: string, b2: string) => a1 < b2 && b1 < a2;
const dow = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

/** 05 · Agenda: toque em um período para liberar ou bloquear. Turnos reservados ficam travados. */
export default function Agenda() {
  const { profile } = useAuth();
  const { colors } = useTheme();
  const [view, setView] = useState<'semana' | 'mes'>('semana');
  const [day, setDay] = useState(isoDay(0));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const from = isoDay(0);
    const [a, s] = await Promise.all([
      supabase
        .from('courier_availability')
        .select('id, date, weekday, start_time, end_time, kind, shift_id')
        .eq('courier_id', profile.id),
      supabase
        .from('shifts')
        .select(SHIFT_SELECT)
        .eq('courier_id', profile.id)
        .in('status', ['confirmado', 'aguardando'])
        .gte('date', from)
        .order('date'),
    ]);
    setSlots((a.data as Slot[]) ?? []);
    setShifts((s.data as unknown as ShiftRow[]) ?? []);
  }, [profile]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const statusOf = (d: string, p: Periodo): 'reservado' | 'bloqueado' | 'disponivel' => {
    if (
      shifts.some(
        (s) =>
          s.status === 'confirmado' &&
          s.date === d &&
          overlaps(s.start_time, s.end_time, p.start, p.end),
      )
    )
      return 'reservado';
    const rows = slots.filter(
      (x) =>
        (x.date === d || (x.date === null && x.weekday === dow(d))) &&
        overlaps(x.start_time, x.end_time, p.start, p.end),
    );
    return rows.some((r) => r.kind === 'bloqueado') ? 'bloqueado' : 'disponivel';
  };
  const dayStatus = (d: string) => {
    const st = PERIODOS.map((p) => statusOf(d, p));
    if (st.includes('reservado')) return 'reservado';
    if (st.every((x) => x === 'bloqueado')) return 'bloqueado';
    return st.includes('bloqueado') ? 'parcial' : 'disponivel';
  };

  const toggle = async (p: Periodo) => {
    if (!profile) return;
    setError(null);
    const st = statusOf(day, p);
    if (st === 'reservado') return;
    if (st === 'bloqueado') {
      const ids = slots
        .filter(
          (x) =>
            x.date === day &&
            !x.shift_id &&
            x.kind === 'bloqueado' &&
            overlaps(x.start_time, x.end_time, p.start, p.end),
        )
        .map((x) => x.id);
      const { error: e } = await supabase.from('courier_availability').delete().in('id', ids);
      if (e) setError(rpcMessage(e));
      setSaved(`${p.t} de ${dayLabel(day)} liberada`);
    } else {
      const { error: e } = await supabase.from('courier_availability').insert({
        courier_id: profile.id,
        date: day,
        start_time: p.start,
        end_time: p.end,
        kind: 'bloqueado',
      });
      if (e) setError(rpcMessage(e));
      setSaved(`${p.t} de ${dayLabel(day)} bloqueada`);
    }
    await load();
  };

  const blockDay = async (block: boolean) => {
    for (const p of PERIODOS) {
      const st = statusOf(day, p);
      if ((block && st === 'disponivel') || (!block && st === 'bloqueado')) await toggle(p);
    }
    setSaved(block ? `Dia ${dayLabel(day)} bloqueado` : `Dia ${dayLabel(day)} liberado`);
  };

  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => isoDay(i)), []);
  const month = useMemo(() => {
    const today = isoDay(0);
    const [y, m] = today.split('-').map(Number);
    const first = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, 1));
    const days = new Date(Date.UTC(y ?? 2026, m ?? 1, 0)).getUTCDate();
    const cells: (string | null)[] = Array.from({ length: first.getUTCDay() }, () => null);
    for (let d = 1; d <= days; d++)
      cells.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    return { title: dayLabel(today, { month: 'long', year: 'numeric' }), cells };
  }, []);
  const color = (s: string) =>
    s === 'reservado'
      ? palette.green
      : s === 'bloqueado'
        ? colors.border
        : s === 'parcial'
          ? palette.warningBg
          : colors.surface;
  const dayShifts = shifts.filter((s) => s.date === day);
  const st = PERIODOS.map((p) => statusOf(day, p));

  return (
    <Screen bottomInset={24}>
      <BackHome />
      <Text variant="title1" style={{ marginTop: 8 }}>
        Agenda
      </Text>
      <Segmented
        accessibilityLabel="Visualização"
        value={view}
        onChange={setView}
        options={[
          { value: 'semana', label: 'Semana' },
          { value: 'mes', label: 'Mês' },
        ]}
      />
      {view === 'semana' ? (
        <View style={styles.week}>
          {week.map((d) => {
            const s = dayStatus(d);
            const sel = d === day;
            return (
              <Pressable
                key={d}
                onPress={() => setDay(d)}
                accessibilityRole="button"
                accessibilityLabel={dayLabel(d, { weekday: 'long', day: 'numeric' })}
                style={[styles.wday, { backgroundColor: sel ? palette.ink : colors.fill }]}
              >
                <Text
                  variant="caption"
                  color={sel ? 'rgba(255,255,255,0.75)' : colors.textSecondary}
                  style={styles.wdayName}
                >
                  {dayLabel(d, { weekday: 'short' }).replace('.', '')}
                </Text>
                <Text variant="title3" color={sel ? '#FFFFFF' : colors.text}>
                  {dayLabel(d, { day: 'numeric' })}
                </Text>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        s === 'reservado'
                          ? palette.lime
                          : s === 'bloqueado'
                            ? sel
                              ? 'rgba(255,255,255,0.3)'
                              : colors.border
                            : 'transparent',
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Card>
          <Text variant="title3" style={{ textTransform: 'capitalize' }}>
            {month.title}
          </Text>
          <View style={styles.grid}>
            {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((w, i) => (
              <Text
                key={`${w}${i}`}
                variant="caption"
                tone="secondary"
                align="center"
                style={styles.cell}
              >
                {w}
              </Text>
            ))}
            {month.cells.map((d, i) =>
              d ? (
                <Pressable
                  key={d}
                  onPress={() => setDay(d)}
                  style={[
                    styles.cell,
                    styles.mcell,
                    {
                      backgroundColor: d < isoDay(0) ? 'transparent' : color(dayStatus(d)),
                      borderColor: d === day ? palette.ink : 'transparent',
                    },
                  ]}
                >
                  <Text
                    variant="small"
                    color={
                      dayStatus(d) === 'reservado' && d >= isoDay(0)
                        ? '#FFFFFF'
                        : d < isoDay(0)
                          ? colors.textTertiary
                          : colors.text
                    }
                  >
                    {Number(d.slice(8))}
                  </Text>
                </Pressable>
              ) : (
                <View key={`v${i}`} style={styles.cell} />
              ),
            )}
          </View>
        </Card>
      )}

      <View style={styles.legend}>
        {[
          ['Reservado', palette.green],
          ['Disponível', colors.surface],
          ['Bloqueado', colors.border],
        ].map(([t, c]) => (
          <View key={t} style={styles.inline}>
            <View style={[styles.sw, { backgroundColor: c, borderColor: colors.border }]} />
            <Text variant="caption" tone="secondary">
              {t}
            </Text>
          </View>
        ))}
      </View>

      <View style={[styles.inline, { justifyContent: 'space-between' }]}>
        <SectionLabel>
          {dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })}
        </SectionLabel>
        {day >= isoDay(0) ? (
          st.every((x) => x !== 'disponivel') ? (
            <Button
              label="Liberar dia"
              variant="ghost"
              size="sm"
              onPress={() => void blockDay(false)}
            />
          ) : (
            <Button
              label="Bloquear dia"
              variant="ghost"
              size="sm"
              onPress={() => void blockDay(true)}
            />
          )
        ) : null}
      </View>
      {PERIODOS.map((p) => {
        const s = statusOf(day, p);
        return (
          <Card
            key={p.key}
            padding={14}
            onPress={day >= isoDay(0) && s !== 'reservado' ? () => void toggle(p) : undefined}
            accessibilityLabel={`${p.t}: ${s}`}
          >
            <View style={styles.inline}>
              <Icon
                name={
                  s === 'reservado' ? 'Lock' : s === 'bloqueado' ? 'CircleSlash' : 'CircleCheck'
                }
                size={18}
                color={
                  s === 'reservado'
                    ? palette.green
                    : s === 'bloqueado'
                      ? colors.textSecondary
                      : palette.green
                }
              />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{p.t}</Text>
                <Text variant="caption" tone="secondary">
                  {formatHourRange(p.start, p.end)}
                </Text>
              </View>
              <Badge
                label={
                  s === 'reservado' ? 'Reservado' : s === 'bloqueado' ? 'Bloqueado' : 'Disponível'
                }
                tone={s === 'reservado' ? 'lime' : s === 'bloqueado' ? 'neutral' : 'success'}
              />
            </View>
          </Card>
        );
      })}
      {saved ? (
        <Text variant="small" tone="secondary" align="center">
          {saved}
        </Text>
      ) : null}
      <FormError message={error} />

      {dayShifts.length ? <SectionLabel>Turnos do dia</SectionLabel> : null}
      {dayShifts.map((s) => (
        <Card
          key={s.id}
          onPress={() => router.push({ pathname: '/turno/[id]', params: { id: s.id } })}
        >
          <View style={styles.inline}>
            <Badge
              label={s.status === 'confirmado' ? 'Confirmado' : 'Proposta pendente'}
              tone={s.status === 'confirmado' ? 'success' : 'warning'}
              dot
            />
            <Text variant="caption" tone="secondary">
              {formatHourRange(s.start_time, s.end_time)}
            </Text>
          </View>
          <Text variant="title3" style={{ marginTop: 6 }}>
            {formatPoint(s.address)}
          </Text>
          <Text variant="small" tone="secondary">
            Você recebe{' '}
            {brl(
              Number(s.courier_amount) +
                Number(s.extra_amount) +
                Number(s.fuel_amount) +
                Number(s.per_delivery_amount),
            )}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  week: { flexDirection: 'row', gap: 6 },
  wday: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 10,
    borderRadius: 16,
  },
  wdayName: { textTransform: 'capitalize' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  mcell: { borderRadius: 10, borderWidth: 1.5, borderColor: 'transparent' },
  legend: { flexDirection: 'row', gap: 14, justifyContent: 'center' },
  sw: { width: 12, height: 12, borderRadius: 4, borderWidth: 1 },
});
