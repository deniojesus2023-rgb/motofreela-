'use client';

import type { MotoFreelaClient } from '@motofreela/db';

const BUCKET = 'food';

/** URL pública de uma foto do Food (bucket público). */
export function photoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  return `${base}/storage/v1/object/public/${BUCKET}/${path}`;
}

/**
 * Abre a imagem do arquivo. Com `keepUrl`, o endereço temporário continua valendo para mostrar
 * a imagem na tela (quem chamou libera com URL.revokeObjectURL(img.src)).
 */
export function loadImage(file: File, keepUrl = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (!keepUrl) URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      const heic = /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type);
      reject(
        new Error(
          heic
            ? 'Este navegador não abre fotos HEIC do iPhone. Abra o painel no Safari ou salve a foto como JPG.'
            : 'Não foi possível abrir esta imagem. Tente salvar como JPG, PNG ou WebP.',
        ),
      );
    };
    img.src = url;
  });
}

export interface CropSpec {
  /** Proporção largura/altura do recorte (1 = quadrado). */
  aspect: number;
  /** Largura final em px. */
  width: number;
  /** Menor lado aceito da imagem original, em px. */
  minSide: number;
}

export const CROP = {
  produto: { aspect: 1, width: 1080, minSide: 800 },
  logo: { aspect: 1, width: 512, minSide: 300 },
  capa: { aspect: 2.5, width: 1600, minSide: 640 },
} satisfies Record<string, CropSpec>;

/** Recorta no centro, reduz e converte para JPEG (fica leve para o plano grátis). */
export async function cropImage(file: File, spec: CropSpec): Promise<Blob> {
  const img = await loadImage(file);
  const { naturalWidth: w, naturalHeight: h } = img;
  if (Math.min(w, h) < spec.minSide) {
    throw new Error(`A foto precisa ter pelo menos ${spec.minSide} px no menor lado.`);
  }
  let sw = w;
  let sh = Math.round(w / spec.aspect);
  if (sh > h) {
    sh = h;
    sw = Math.round(h * spec.aspect);
  }
  const sx = Math.round((w - sw) / 2);
  const sy = Math.round((h - sh) / 2);
  const outW = Math.min(spec.width, sw);
  const outH = Math.round(outW / spec.aspect);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Seu navegador não conseguiu preparar a foto.');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao preparar a foto.'))),
      'image/jpeg',
      0.85,
    ),
  );
}

/** Foto de prêmio do Rewards: food/premios/{aleatório}.jpg (quadrada, mínimo 800 px). */
export async function uploadPrizePhoto(client: MotoFreelaClient, file: File): Promise<string> {
  const blob = await cropImage(file, CROP.produto);
  const path = `premios/${crypto.randomUUID()}.jpg`;
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new Error('Não foi possível enviar a foto. Tente de novo.');
  return path;
}

/** Apaga uma foto antiga (sem travar a tela se falhar). */
export async function removePhoto(client: MotoFreelaClient, path: string | null | undefined) {
  if (!path) return;
  await client.storage
    .from(BUCKET)
    .remove([path])
    .catch(() => undefined);
}

export const brlInput = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === '' ? '' : Number(v).toFixed(2).replace('.', ',');
export const parseBrl = (s: string): number | null => {
  const t = s
    .replace(/[^\d,.]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

/** Banner de campanha: 2,5:1, salvo em 1200 × 480 (leve e nítido no celular). */
export const BANNER = { aspect: 2.5, width: 1200 };

/** Enquadramento escolhido no editor: zoom (1 = cobre o quadro) e centro (0–1 na imagem). */
export interface Frame {
  zoom: number;
  cx: number;
  cy: number;
}

/** Escala para a imagem cobrir um quadro de w × h com o zoom dado. */
export function frameScale(
  img: { width: number; height: number },
  w: number,
  h: number,
  zoom: number,
) {
  return Math.max(w / img.width, h / img.height) * zoom;
}

/** Mantém o centro dentro dos limites para o quadro nunca mostrar borda vazia. */
export function clampFrame(
  img: { width: number; height: number },
  w: number,
  h: number,
  f: Frame,
): Frame {
  const s = frameScale(img, w, h, f.zoom);
  const hx = w / 2 / (img.width * s);
  const hy = h / 2 / (img.height * s);
  return {
    zoom: f.zoom,
    cx: Math.min(1 - hx, Math.max(hx, f.cx)),
    cy: Math.min(1 - hy, Math.max(hy, f.cy)),
  };
}

/** Recorta a parte enquadrada e salva em JPEG no tamanho do banner. */
export function renderFrame(img: HTMLImageElement, f: Frame): Promise<Blob> {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const outW = BANNER.width;
  const outH = Math.round(outW / BANNER.aspect);
  const s = frameScale({ width: w, height: h }, outW, outH, f.zoom);
  const sw = outW / s;
  const sh = outH / s;
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Seu navegador não conseguiu preparar a imagem.'));
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, f.cx * w - sw / 2, f.cy * h - sh / 2, sw, sh, 0, 0, outW, outH);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao preparar a imagem.'))),
      'image/jpeg',
      0.86,
    ),
  );
}

/** Envia o banner já enquadrado: food/campanhas/{aleatório}.jpg. */
export async function uploadCampaignBanner(client: MotoFreelaClient, blob: Blob): Promise<string> {
  const path = `campanhas/${crypto.randomUUID()}.jpg`;
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new Error('Não foi possível enviar a imagem. Tente de novo.');
  return path;
}

/**
 * Ilustração de banner do Início do app Cliente: mantém a transparência (PNG), reduz para no
 * máximo 720 px no lado maior e envia em food/banners/{aleatório}.png.
 */
export async function uploadHomeBannerArt(client: MotoFreelaClient, file: File): Promise<string> {
  const img = await loadImage(file);
  const max = 720;
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * s);
  canvas.height = Math.round(img.naturalHeight * s);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Seu navegador não conseguiu preparar a imagem.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao preparar a imagem.'))),
      'image/png',
    ),
  );
  const path = `banners/${crypto.randomUUID()}.png`;
  const { error } = await client.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/png',
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new Error('Não foi possível enviar a imagem. Tente de novo.');
  return path;
}
