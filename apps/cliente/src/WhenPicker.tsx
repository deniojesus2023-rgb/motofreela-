import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip, Text } from '@motofreela/ui/native';
import { draftStore, useDraft, WEEKDAYS } from './orders';
import { dayLabel, isoDay } from './shifts';

/** Hora cheia agora em Brasília (para não oferecer horários que já passaram hoje). */
export function nowHourBR() {
  return Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: 'numeric',
      hour12: false,
      timeZone: 'America/Sao_Paulo',
    }).format(new Date()),
  );
}

/** Dia (ou dias da semana, em "Repetir") e horário da entrega, gravados no rascunho. */
export function WhenPicker() {
  const d = useDraft();
  const days = Array.from({ length: 14 }, (_, i) => isoDay(i));
  const nowH = nowHourBR();
  const day = d.scheduledDay ?? isoDay(1);
  const hourOk = (h: number) => day !== isoDay(0) || h > nowH;
  return (
    <>
      {d.when === 'agendar' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {days.map((x) => (
            <Chip
              key={x}
              size="sm"
              label={x === isoDay(0) ? 'Hoje' : dayLabel(x)}
              selected={x === day}
              onPress={() => draftStore.set({ scheduledDay: x })}
            />
          ))}
        </ScrollView>
      ) : (
        <View style={styles.wrap}>
          {WEEKDAYS.map(([k, l]) => (
            <Chip
              key={k}
              size="sm"
              label={l}
              selected={d.repeatDays.includes(k)}
              onPress={() =>
                draftStore.set({
                  repeatDays: d.repeatDays.includes(k)
                    ? d.repeatDays.filter((x) => x !== k)
                    : [...d.repeatDays, k],
                })
              }
            />
          ))}
        </View>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {Array.from({ length: 16 }, (_, i) => i + 6)
          .filter((h) => d.when === 'repetir' || hourOk(h))
          .map((h) => (
            <Chip
              key={h}
              size="sm"
              label={`${h}h`}
              selected={h === d.scheduledHour}
              onPress={() => draftStore.set({ scheduledHour: h })}
            />
          ))}
      </ScrollView>
      <Text variant="caption" tone="secondary">
        {d.when === 'agendar'
          ? `Começamos a buscar o motoboy 10 minutos antes: ${dayLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${d.scheduledHour}h.`
          : 'Toda semana nesses dias, no mesmo horário. Você pode encerrar quando quiser.'}
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 8, paddingRight: 20 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
