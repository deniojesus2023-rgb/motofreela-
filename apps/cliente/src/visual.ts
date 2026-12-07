import casa from '../assets/images/casa-3d.png';
import trabalho from '../assets/images/trabalho-3d.png';
import hamburguer from '../assets/images/hamburguer.png';
import sacola from '../assets/images/retirar-compra-sacola.png';
import motoboy from '../assets/images/motoboy-turno.png';

/**
 * Visual "refinado" do app Cliente: branco, verde e cinza claro, sem superfície escura.
 * Valores do guia de padrões (`design/GUIA-PADROES.md`); por enquanto usados no Início.
 */
export const visual = {
  bg: '#FFFFFF',
  fill: '#F5F7F3',
  line: '#EBEEE8',
  ink: '#3B463C',
  sub: '#687269',
  green: '#8DB600',
  soft: '#F1FCCB',
  lime: '#CBFA38',
  connector: '#DCE2D6',
  /** Sombra suave e esverdeada (nativo). */
  shadow: {
    shadowColor: '#5C7046',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 3,
  },
  /** Mesma sombra em CSS (web). */
  shadowCss: '0 1px 2px rgba(92,112,70,.05), 0 14px 32px -18px rgba(92,112,70,.22)',
} as const;

export const images = { casa, trabalho, hamburguer, sacola, motoboy } as const;
