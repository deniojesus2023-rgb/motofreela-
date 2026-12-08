'use client';

import type { MotoFreelaClient } from '@motofreela/db';

const BUCKET = 'food';

/** URL pública de uma foto do Food (bucket público). */
export function photoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  return `${base}/storage/v1/object/public/${BUCKET}/${path}`;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível abrir esta imagem. Use JPG, PNG ou WebP.'));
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
  /** Banner de cima (carrossel): 16:9, mínimo 800 × 450. */
  banner_topo: { aspect: 16 / 9, width: 1600, minSide: 450 },
  /** Banner de baixo (faixa): 3:1, mínimo 750 × 250. */
  banner_rodape: { aspect: 3, width: 1500, minSide: 250 },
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

/** Envia a foto para food/{restaurante}/{tipo}-{aleatório}.jpg e devolve o caminho salvo. */
export async function uploadPhoto(
  client: MotoFreelaClient,
  restaurantId: string,
  kind: keyof typeof CROP,
  file: File,
): Promise<string> {
  const blob = await cropImage(file, CROP[kind]);
  const path = `${restaurantId}/${kind.startsWith('banner') ? 'banner' : kind}-${crypto.randomUUID()}.jpg`;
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
