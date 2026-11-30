import { describe, expect, it } from 'vitest';
import {
  InvalidTransitionError,
  assertTransition,
  canTransition,
  nextStatuses,
  trackingProgress,
} from './orderStateMachine';

describe('máquina de estados do pedido', () => {
  it('segue o caminho feliz completo', () => {
    const path = [
      ['pendente', 'buscando', 'sistema'],
      ['buscando', 'aceita', 'motoboy'],
      ['aceita', 'a_caminho_retirada', 'motoboy'],
      ['a_caminho_retirada', 'coletado', 'motoboy'],
      ['coletado', 'em_transito', 'motoboy'],
    ] as const;
    for (const [from, to, actor] of path) expect(canTransition(from, to, actor)).toBe(true);
    expect(() =>
      assertTransition({
        from: 'em_transito',
        to: 'entregue',
        actor: 'motoboy',
        securityCodeVerified: true,
      }),
    ).not.toThrow();
  });

  it('exige o código de segurança para concluir', () => {
    expect(() =>
      assertTransition({ from: 'em_transito', to: 'entregue', actor: 'motoboy' }),
    ).toThrow(InvalidTransitionError);
  });

  it('exige motivo para cancelar', () => {
    expect(() => assertTransition({ from: 'aceita', to: 'cancelada', actor: 'cliente' })).toThrow(
      /motivo/,
    );
    expect(() =>
      assertTransition({ from: 'aceita', to: 'cancelada', actor: 'cliente', reason: 'Desisti' }),
    ).not.toThrow();
  });

  it('cliente não cancela depois da coleta', () => {
    expect(canTransition('coletado', 'cancelada', 'cliente')).toBe(false);
    expect(canTransition('coletado', 'cancelada', 'admin')).toBe(true);
  });

  it('não pula etapas nem sai de estados finais', () => {
    expect(canTransition('aceita', 'em_transito', 'motoboy')).toBe(false);
    expect(nextStatuses('entregue')).toEqual([]);
    expect(nextStatuses('cancelada')).toEqual([]);
  });

  it('sem profissionais pode voltar para a busca', () => {
    expect(canTransition('buscando', 'sem_profissionais', 'sistema')).toBe(true);
    expect(canTransition('sem_profissionais', 'buscando', 'cliente')).toBe(true);
  });

  it('calcula o progresso do acompanhamento', () => {
    expect(trackingProgress('buscando')).toBe(0);
    expect(trackingProgress('entregue')).toBe(1);
  });
});
