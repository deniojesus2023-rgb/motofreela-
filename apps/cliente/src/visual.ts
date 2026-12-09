import casa from '../assets/images/local-casa.png';
import trabalho from '../assets/images/local-trabalho.png';
import hamburguer from '../assets/images/servico-comida.png';
import sacola from '../assets/images/servico-sacola.png';
import agendar from '../assets/images/servico-agendar.png';
import motoboy from '../assets/images/servico-turno.png';
import presente from '../assets/images/presente-claro.png';
import enviar from '../assets/images/inicio-enviar.png';
import buscar from '../assets/images/inicio-buscar.png';
import caixaRota from '../assets/images/MotoFreela_Caixa_com_Rota_Transparente.png';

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
  soft: '#F5F7F3',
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

/** Título de tela (abas): Plus Jakarta Sans 700, 32/36, tracking apertado. */
export const screenTitle = {
  fontFamily: 'PlusJakartaSans_700Bold',
  fontSize: 32,
  lineHeight: 36,
  fontWeight: '700',
  letterSpacing: -1.4,
  color: '#3B463C',
} as const;

export const images = {
  casa,
  trabalho,
  hamburguer,
  sacola,
  agendar,
  motoboy,
  presente,
  enviar,
  buscar,
  caixaRota,
} as const;
