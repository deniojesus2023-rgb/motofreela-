/**
 * Google Maps JavaScript no navegador (apps web e painéis), sem dependências.
 * Os tipos do Google ficam como `any` de propósito: o SDK é carregado em tempo de execução.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import mapaClaro from './mapa-claro.json';
import mapaEscuro from './mapa-escuro.json';
import { MARKER_SVG } from './markers';
import { motinhaHtml } from './motinha';
import { MAP_THEME, MARKER_SIZE, PARTNER_THEME, type MapVariant, type MarkerKind } from './theme';

export interface LatLng {
  lat: number;
  lng: number;
}

let loading: Promise<any> | null = null;
let authFailed = false;
const authListeners = new Set<() => void>();

/**
 * Avisa quando o Google recusa a chave (sem faturamento, chave restrita, API desligada).
 * Nesses casos o script carrega, mas o mapa fica com erro: quem ouve volta ao mapa desenhado.
 */
export function onMapsAuthFailure(fn: () => void): () => void {
  if (authFailed) fn();
  authListeners.add(fn);
  return () => authListeners.delete(fn);
}

/** Carrega o SDK uma vez só. Rejeita se a chave faltar ou o script não carregar. */
export function loadGoogleMaps(key: string): Promise<any> {
  const w = globalThis as any;
  if (w.google?.maps?.Map) return Promise.resolve(w.google);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    if (!key || typeof document === 'undefined') return reject(new Error('Sem chave do mapa'));
    const cb = `__mfMaps${Date.now()}`;
    w.gm_authFailure = () => {
      authFailed = true;
      authListeners.forEach((f) => f());
    };
    w[cb] = () => resolve(w.google);
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&language=pt-BR&region=BR&loading=async&callback=${cb}`;
    s.async = true;
    s.onerror = () => {
      loading = null;
      reject(new Error('Não foi possível carregar o mapa'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export const mapStyles = (v: MapVariant) => (v === 'dark' ? mapaEscuro : mapaClaro);

/** Estilo do Início do parceiro (41a/41b): 17a/17c com as cores novas e nomes de bairro. */
export function partnerMapStyles(v: MapVariant) {
  const m = PARTNER_THEME[v].map;
  return [
    ...mapStyles(v),
    { elementType: 'geometry', stylers: [{ color: m.terrain }] },
    { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: m.terrain }] },
    { elementType: 'labels.text.fill', stylers: [{ color: m.label }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: m.terrain }, { weight: 3 }] },
    { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: m.street }] },
    { featureType: 'road', elementType: 'labels', stylers: [{ visibility: 'off' }] },
    { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: m.avenue }] },
    { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: m.avenue }] },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: m.park }] },
    // Só bairros; nunca o nome da cidade.
    {
      featureType: 'administrative.locality',
      elementType: 'labels',
      stylers: [{ visibility: 'off' }],
    },
    {
      featureType: 'administrative.neighborhood',
      elementType: 'labels.text',
      stylers: [{ visibility: 'on' }],
    },
  ];
}

/** Opções do mapa do Início do parceiro. */
export function partnerMapOptions(v: MapVariant, interactive = true) {
  return {
    ...mapOptions(v, interactive),
    styles: partnerMapStyles(v),
    backgroundColor: PARTNER_THEME[v].map.terrain,
    zoom: 15,
  };
}

/** Posição do parceiro: a motinha vista de cima (gira com `rotateMotinha`) sobre dois halos. */
export function partnerMeHtml(v: MapVariant, deg = 0): string {
  const [h1, h2] = PARTNER_THEME[v].halo;
  const ring = (r: number, o: number) =>
    `<span style="position:absolute;left:50%;top:50%;width:${r * 2}px;height:${r * 2}px;margin:-${r}px 0 0 -${r}px;border-radius:50%;background:rgba(203,250,56,${o})"></span>`;
  return `<div data-testid="mapa-parceiro" style="position:relative;width:50px;height:50px">${ring(80, h2)}${ring(48, h1)}<div style="position:absolute;inset:0">${motinhaHtml(deg)}</div></div>`;
}

/** Posição do parceiro no Início (50a–d): círculo verde-limão de 46 px com o símbolo e dois halos. */
export function partnerPinHtml(v: MapVariant): string {
  const [h1, h2] = PARTNER_THEME[v].halo;
  const ring = (r: number, o: number) =>
    `<span style="position:absolute;left:50%;top:50%;width:${r * 2}px;height:${r * 2}px;margin:-${r}px 0 0 -${r}px;border-radius:50%;background:rgba(203,250,56,${o})"></span>`;
  const border = v === 'dark' ? '#0C0F0C' : '#FFFFFF';
  const sym = `<svg viewBox="0 0 48 48" width="26" height="26"><path d="M8 25 C8 16 12 11 18 11 L26.5 36" fill="none" stroke="#131713" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M31.5 11 L40 36" fill="none" stroke="#131713" stroke-width="7" stroke-linecap="round"/><circle cx="8" cy="37" r="4" fill="#131713"/></svg>`;
  return `<div data-testid="mapa-parceiro" style="position:relative;width:46px;height:46px">${ring(46, h2)}${ring(32, h1)}<div style="position:absolute;inset:-4px;border-radius:50%;background:${border}"></div><div style="position:absolute;inset:0;border-radius:50%;background:#CBFA38;display:flex;align-items:center;justify-content:center">${sym}</div></div>`;
}

/** Oferta próxima: ponto branco de 11 px com halo leve (contorno no claro). */
export function offerDotHtml(v: MapVariant): string {
  const stroke = PARTNER_THEME[v].offerStroke;
  return `<div style="position:relative;width:18px;height:18px"><span style="position:absolute;inset:0;border-radius:50%;background:rgba(255,255,255,.12)"></span><span style="position:absolute;left:3.5px;top:3.5px;width:11px;height:11px;border-radius:50%;background:#fff;box-sizing:border-box;${stroke ? `border:1px solid ${stroke}` : ''}"></span></div>`;
}

/** Área com mais pedidos: círculo verde claro com borda e a etiqueta no meio. */
export interface DemandZone extends LatLng {
  label: string;
  /** Muitos pedidos: círculo maior e etiqueta verde. Senão, menor e etiqueta branca. */
  strong?: boolean;
}
export const zoneSize = (strong?: boolean) => (strong ? 172 : 124);
export function demandZoneHtml(label: string, v: MapVariant, strong = false): string {
  const d = zoneSize(strong);
  const fill = v === 'dark' ? 'rgba(203,250,56,.16)' : 'rgba(203,250,56,.34)';
  const line = v === 'dark' ? 'rgba(203,250,56,.55)' : 'rgba(150,196,40,.85)';
  const tag = strong
    ? 'background:#CBFA38;color:#3B463C'
    : `background:${v === 'dark' ? '#151915' : '#FFFFFF'};color:${v === 'dark' ? '#F4F6F2' : '#3B463C'}`;
  const esc = label.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  return `<div style="position:relative;width:${d}px;height:${d}px;pointer-events:none"><span style="position:absolute;inset:0;border-radius:50%;background:${fill};border:2px solid ${line};box-sizing:border-box"></span><span style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);white-space:nowrap;${tag};border-radius:14px;padding:6px 11px;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;box-shadow:0 3px 10px rgba(40,60,0,.16)">${esc}</span></div>`;
}

/** Posição do parceiro: círculo branco com a seta de navegação virada para onde ele vai. */
export function partnerArrowHtml(v: MapVariant, deg = 0): string {
  const bg = v === 'dark' ? '#151915' : '#FFFFFF';
  const fg = v === 'dark' ? '#F4F6F2' : '#2E3830';
  return `<div data-testid="mapa-parceiro" style="width:36px;height:36px;border-radius:50%;background:${bg};box-shadow:0 4px 14px rgba(19,23,19,.22);display:flex;align-items:center;justify-content:center"><svg data-seta viewBox="0 0 24 24" width="18" height="18" style="transform:rotate(${deg}deg);transition:transform .4s"><path d="M12 2 L20 21 L12 16.5 L4 21 Z" fill="${fg}"/></svg></div>`;
}
export function rotateArrow(el: HTMLElement | null | undefined, deg: number) {
  const svg = el?.querySelector<SVGElement>('[data-seta]');
  if (svg) svg.style.transform = `rotate(${deg}deg)`;
}

/** Opções do mapa: estilo da marca, sem a interface padrão do Google. */
export function mapOptions(v: MapVariant, interactive: boolean) {
  return {
    styles: mapStyles(v),
    backgroundColor: MAP_THEME[v].terrain,
    disableDefaultUI: true,
    clickableIcons: false,
    keyboardShortcuts: interactive,
    gestureHandling: interactive ? 'greedy' : 'none',
    draggable: interactive,
    zoomControl: false,
    center: { lat: -20.0019, lng: -44.4258 },
    zoom: 14,
  };
}

const svgUrl = (svg: string) => `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;

/** HTML de um marcador (imagem do SVG no tamanho do design). */
export function markerHtml(v: MapVariant, kind: MarkerKind): string {
  const s = MARKER_SIZE[kind];
  return `<img alt="" src="${svgUrl(MARKER_SVG[v][kind])}" width="${s}" height="${s}" style="display:block;width:${s}px;height:${s}px" />`;
}

/** Etiqueta-pílula (nome do motoboy, "Chega às 09:12"). */
export function pillHtml(v: MapVariant, text: string): string {
  const c = MAP_THEME[v].pill;
  const safe = text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
  return `<div style="background:${c.bg};color:${c.fg};font:600 13px/1 Inter,system-ui,sans-serif;padding:6px 10px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.12)">${safe}</div>`;
}

export interface HtmlMarker {
  setPosition(p: LatLng, animate?: boolean): void;
  setHtml(html: string): void;
  remove(): void;
  /** O elemento do marcador (para girar a motinha sem recriar). */
  el: HTMLDivElement;
}

/**
 * Marcador com HTML próprio (OverlayView), centralizado no ponto.
 * `offsetY` desloca para cima (−) ou para baixo (+), em px, para pílulas acima/abaixo do marcador.
 */
export function createHtmlMarker(
  google: any,
  map: any,
  opts: { position: LatLng; html: string; zIndex?: number; offsetY?: number; onClick?: () => void },
): HtmlMarker {
  const Overlay = class extends google.maps.OverlayView {
    div: HTMLDivElement;
    pos: LatLng;
    raf = 0;
    constructor() {
      super();
      this.pos = opts.position;
      this.div = document.createElement('div');
      this.div.style.position = 'absolute';
      this.div.style.transform = `translate(-50%, calc(-50% + ${opts.offsetY ?? 0}px))`;
      this.div.style.zIndex = String(opts.zIndex ?? 1);
      this.div.style.pointerEvents = opts.onClick ? 'auto' : 'none';
      if (opts.onClick) {
        this.div.style.cursor = 'pointer';
        this.div.addEventListener('click', opts.onClick);
      }
      this.div.innerHTML = opts.html;
    }
    onAdd() {
      this.getPanes().overlayMouseTarget.appendChild(this.div);
    }
    draw() {
      const p = this.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(this.pos));
      if (!p) return;
      this.div.style.left = `${p.x}px`;
      this.div.style.top = `${p.y}px`;
    }
    onRemove() {
      cancelAnimationFrame(this.raf);
      this.div.remove();
    }
  };
  const o = new Overlay();
  o.setMap(map);
  return {
    el: o.div,
    setPosition(next, animate = true) {
      cancelAnimationFrame(o.raf);
      const from = o.pos;
      if (!animate || (from.lat === next.lat && from.lng === next.lng)) {
        o.pos = next;
        o.draw();
        return;
      }
      // Interpolação de 800 ms entre as posições (a motinha gira à parte, por CSS).
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 800);
        const e = 1 - (1 - k) ** 3;
        o.pos = {
          lat: from.lat + (next.lat - from.lat) * e,
          lng: from.lng + (next.lng - from.lng) * e,
        };
        o.draw();
        if (k < 1) o.raf = requestAnimationFrame(step);
      };
      o.raf = requestAnimationFrame(step);
    },
    setHtml(html) {
      o.div.innerHTML = html;
    },
    remove() {
      o.setMap(null);
    },
  };
}

/** Rota com contorno: duas polylines sobrepostas (contorno + linha). */
export function drawRoute(
  google: any,
  map: any,
  v: MapVariant,
  path: LatLng[],
  mode: 'todo' | 'done' | 'searching',
): any[] {
  const t = MAP_THEME[v];
  const base = { map, path, clickable: false, strokeOpacity: 1, geodesic: false };
  if (mode === 'searching') {
    return [
      new google.maps.Polyline({
        ...base,
        strokeOpacity: 0,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeColor: t.searching.color,
              strokeOpacity: t.searching.opacity,
              strokeWeight: 5,
              scale: 1,
            },
            offset: '0',
            repeat: '12px',
          },
        ],
      }),
    ];
  }
  if (mode === 'done') {
    return [
      new google.maps.Polyline({ ...base, strokeColor: t.routeDone, strokeWeight: 5, zIndex: 1 }),
    ];
  }
  return [
    new google.maps.Polyline({ ...base, strokeColor: t.routeCasing, strokeWeight: 9, zIndex: 2 }),
    new google.maps.Polyline({ ...base, strokeColor: t.routeLine, strokeWeight: 5, zIndex: 3 }),
  ];
}

/** Índice do ponto da rota mais próximo de `p` (divide percorrido/restante). */
export function nearestIndex(path: LatLng[], p: LatLng): number {
  let best = 0;
  let bestD = Infinity;
  path.forEach((q, i) => {
    const d = (q.lat - p.lat) ** 2 + (q.lng - p.lng) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Enquadra todos os pontos, sem esconder nada atrás do topo ou da folha inferior. */
export function fitTo(google: any, map: any, points: LatLng[], padding: Padding) {
  if (!points.length) return;
  if (points.length === 1) {
    map.setCenter(points[0]);
    map.setZoom(16);
    return;
  }
  const b = new google.maps.LatLngBounds();
  points.forEach((p) => b.extend(p));
  map.fitBounds(b, padding);
}

/** O ponto está dentro da área visível? (para só reenquadrar quando o motoboy sair dela) */
export function isVisible(map: any, p: LatLng): boolean {
  return !!map.getBounds()?.contains(p);
}
