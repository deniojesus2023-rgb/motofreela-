/**
 * Motoboy no mapa: a motinha vista de cima (design/motinha/opcao-a-vista-de-cima.svg),
 * com a frente para cima (norte). Gira conforme o sentido em que ele anda.
 */
import type { LatLng } from './google';

export const MOTINHA_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150"><defs><filter id="sticker" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="3" result="d"/><feFlood flood-color="#ffffff"/><feComposite in2="d" operator="in" result="outline"/><feGaussianBlur in="d" stdDeviation="3" result="b"/><feOffset in="b" dy="3" result="ob"/><feFlood flood-color="#000" flood-opacity=".28"/><feComposite in2="ob" operator="in" result="shadow"/><feMerge><feMergeNode in="shadow"/><feMergeNode in="outline"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="soft"><feGaussianBlur stdDeviation="3"/></filter><radialGradient id="tire" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#4a4f4a"/><stop offset=".6" stop-color="#1c201c"/><stop offset="1" stop-color="#0a0c0a"/></radialGradient><radialGradient id="rim" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f4f6f2"/><stop offset=".5" stop-color="#a9aea7"/><stop offset="1" stop-color="#5d625c"/></radialGradient><linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#b9beb6"/><stop offset="1" stop-color="#5c615b"/></linearGradient><linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b524b"/><stop offset=".35" stop-color="#262b26"/><stop offset="1" stop-color="#0f120f"/></linearGradient><linearGradient id="jacket" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a615a"/><stop offset=".5" stop-color="#2e342e"/><stop offset="1" stop-color="#161a16"/></linearGradient><linearGradient id="jeans" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b7393"/><stop offset="1" stop-color="#2c3a50"/></linearGradient><radialGradient id="helmet" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#e9ece6"/><stop offset="1" stop-color="#9ea39b"/></radialGradient><linearGradient id="visor" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b4a5a"/><stop offset="1" stop-color="#0b0f14"/></linearGradient><linearGradient id="bagFront" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E2FF6E"/><stop offset=".5" stop-color="#CBFA38"/><stop offset="1" stop-color="#93C21A"/></linearGradient><linearGradient id="bagTop" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#D9FF5A"/><stop offset="1" stop-color="#F2FFC0"/></linearGradient><linearGradient id="bagSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9CC923"/><stop offset="1" stop-color="#6B8C0C"/></linearGradient><linearGradient id="gloss" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".5" stop-color="#fff" stop-opacity=".15"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><radialGradient id="lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fffbe0"/><stop offset=".6" stop-color="#ffe680"/><stop offset="1" stop-color="#ffe680" stop-opacity="0"/></radialGradient></defs><ellipse cx="64" cy="80" rx="30" ry="62" fill="#000" opacity=".25" filter="url(#soft)"/><g filter="url(#sticker)"><rect x="52" y="6" width="16" height="30" rx="8" fill="url(#tire)"/><rect x="51" y="112" width="18" height="32" rx="9" fill="url(#tire)"/><ellipse cx="60" cy="10" rx="10" ry="6" fill="url(#lamp)"/><path d="M60 22 Q74 26 74 50 L72 112 Q60 120 48 112 L46 50 Q46 26 60 22 Z" fill="url(#body)"/><path d="M60 28 L60 104" stroke="#CBFA38" stroke-width="3" stroke-linecap="round"/><path d="M52 34 Q56 28 64 28" stroke="#fff" stroke-opacity=".45" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M28 38 Q60 30 92 38" stroke="url(#chrome)" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="22" y="34" width="10" height="7" rx="3" fill="#141814" transform="rotate(10 27 37)"/><rect x="88" y="34" width="10" height="7" rx="3" fill="#141814" transform="rotate(-10 93 37)"/><circle cx="34" cy="28" r="4" fill="url(#chrome)" stroke="#2b302b" stroke-width="1"/><circle cx="86" cy="28" r="4" fill="url(#chrome)" stroke="#2b302b" stroke-width="1"/><path d="M42 66 Q30 54 30 40" stroke="url(#jacket)" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M78 66 Q90 54 90 40" stroke="url(#jacket)" stroke-width="10" fill="none" stroke-linecap="round"/><circle cx="30" cy="39" r="5.5" fill="#1a1e1a"/><circle cx="90" cy="39" r="5.5" fill="#1a1e1a"/><ellipse cx="60" cy="72" rx="22" ry="14" fill="url(#jacket)"/><path d="M38 78 L82 78 L84 118 L36 118 Z" fill="url(#bagSide)"/><rect x="38" y="74" width="44" height="40" rx="4" fill="url(#bagTop)"/><rect x="38" y="74" width="44" height="40" rx="4" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2"/><path d="M41 77 L66 77 Q48 86 41 104 Z" fill="url(#gloss)"/><g transform="translate(50 88)"><circle cx="2.5" cy="12" r="2.6" fill="#131713"/><path d="M5 11 Q5 3 10 2 Q13 2 13 6 L13 14" stroke="#131713" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M16 2 L20 14" stroke="#131713" stroke-width="3.4" stroke-linecap="round"/></g><circle cx="60" cy="58" r="13" fill="url(#helmet)"/><path d="M60 45 L60 71" stroke="#CBFA38" stroke-width="4" stroke-linecap="round"/><path d="M50 50 Q60 44 70 50" stroke="url(#visor)" stroke-width="4.5" fill="none" stroke-linecap="round"/><ellipse cx="55" cy="54" rx="4" ry="2.4" fill="#fff" opacity=".95" transform="rotate(-30 55 54)"/></g></svg>';

/** Tamanho na tela (proporção 120 × 150 do desenho). */
export const MOTINHA_SIZE = { w: 40, h: 50 } as const;

export const motinhaUri = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(MOTINHA_SVG)}`;

/** Direção de `a` para `b`, em graus a partir do norte, sentido horário (0–360). */
export function bearing(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x =
    Math.cos(a.lat * r) * Math.sin(b.lat * r) -
    Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return (((Math.atan2(y, x) / r) % 360) + 360) % 360;
}

/** Distância aproximada em metros (suficiente para distâncias curtas). */
export function metersBetween(a: LatLng, b: LatLng): number {
  const k = 111_320;
  const dx = (b.lng - a.lng) * k * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  const dy = (b.lat - a.lat) * k;
  return Math.hypot(dx, dy);
}

/** Movimentos menores que isso (GPS parado oscilando) não mudam a direção. */
export const HEADING_MIN_METERS = 8;

/**
 * Guarda a última posição e direção de cada motoboy. `next` devolve a nova direção,
 * já "desenrolada" (ex.: 350° → 10° vira 370°) para a rotação animar pelo caminho curto.
 */
export function headingTracker() {
  const last = new Map<string, { p: LatLng; deg: number }>();
  return {
    next(id: string, p: LatLng): number {
      const cur = last.get(id);
      if (!cur) {
        last.set(id, { p, deg: 0 });
        return 0;
      }
      if (metersBetween(cur.p, p) < HEADING_MIN_METERS) return cur.deg;
      const b = bearing(cur.p, p);
      const delta = ((((b - cur.deg) % 360) + 540) % 360) - 180;
      const deg = cur.deg + delta;
      last.set(id, { p, deg });
      return deg;
    },
    forget(id: string) {
      last.delete(id);
    },
  };
}

/**
 * HTML do marcador para o Google Maps. A imagem gira em `[data-motinha]`; use `rotateMotinha`
 * para trocar só o ângulo (com transição), sem recriar o elemento.
 * `ring` desenha um halo embaixo (ex.: limão para motoboy livre no painel).
 */
export function motinhaHtml(deg = 0, ring?: string): string {
  const { w, h } = MOTINHA_SIZE;
  const halo = ring
    ? `<span style="position:absolute;left:50%;top:50%;width:${w + 6}px;height:${w + 6}px;margin:-${(w + 6) / 2}px 0 0 -${(w + 6) / 2}px;border-radius:50%;background:${ring};opacity:.55"></span>`
    : '';
  return `<div style="position:relative;width:${h}px;height:${h}px">${halo}<img alt="" data-motinha src="${motinhaUri}" width="${w}" height="${h}" style="position:absolute;left:${(h - w) / 2}px;top:0;width:${w}px;height:${h}px;transform:rotate(${deg}deg);transition:transform .8s cubic-bezier(.2,.7,.3,1)" /></div>`;
}

/** Gira a motinha já desenhada dentro de `el` (o div do marcador). */
export function rotateMotinha(el: HTMLElement | null | undefined, deg: number) {
  const img = el?.querySelector<HTMLElement>('[data-motinha]');
  if (img) img.style.transform = `rotate(${deg}deg)`;
}
