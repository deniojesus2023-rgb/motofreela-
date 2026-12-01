import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Contratação iniciada pela página pública (/contratar?pro=…&slug=…&servico=…).
 * Fica guardada para continuar depois do login/cadastro, mantendo o profissional e o serviço.
 */
export interface HireIntent {
  pro: string;
  slug: string;
  servico: 'avulsa' | 'turno' | 'agendada' | 'recorrente';
  at: number;
}

const KEY = 'mf.contratar';
const TTL = 2 * 3_600_000;
let current: HireIntent | null = null;

void AsyncStorage.getItem(KEY)
  .then((v) => {
    const it = v ? (JSON.parse(v) as HireIntent) : null;
    current = it && Date.now() - it.at < TTL ? it : null;
  })
  .catch(() => undefined);

export const hireIntent = {
  get: () => (current && Date.now() - current.at < TTL ? current : null),
  set(it: Omit<HireIntent, 'at'>) {
    current = { ...it, at: Date.now() };
    void AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => undefined);
  },
  clear() {
    current = null;
    void AsyncStorage.removeItem(KEY).catch(() => undefined);
  },
};
