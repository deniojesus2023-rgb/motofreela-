'use client';

import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Minus, Move, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BANNER, clampFrame, frameScale, loadImage, renderFrame, type Frame } from '@/lib/media';

/** Imagem enquadrada num quadro de largura `w` (mesma conta do recorte final). */
function Framed({ img, frame, w }: { img: HTMLImageElement; frame: Frame; w: number }) {
  const h = w / BANNER.aspect;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const s = frameScale({ width: iw, height: ih }, w, h, frame.zoom);
  return (
    <img
      src={img.src}
      alt=""
      draggable={false}
      className="pointer-events-none absolute max-w-none select-none"
      style={{
        width: iw * s,
        height: ih * s,
        left: w / 2 - frame.cx * iw * s,
        top: h / 2 - frame.cy * ih * s,
      }}
    />
  );
}

/** Como o banner aparece no bloco Promoção do Início do app Entregador. */
function AppPreview({
  img,
  frame,
  dark,
  title,
}: {
  img: HTMLImageElement;
  frame: Frame;
  dark: boolean;
  title: string;
}) {
  const w = 228;
  return (
    <div
      className="flex w-[260px] flex-col gap-2 rounded-[18px] p-4"
      style={{ background: dark ? '#0C0F0C' : '#FFFFFF', color: dark ? '#F4F6F2' : '#131713' }}
    >
      <div className="flex items-center justify-between">
        <span className="font-display text-[15px] font-extrabold">Promoção</span>
        <span className="text-[11px] font-semibold opacity-70">Ver mais</span>
      </div>
      <div
        className="overflow-hidden rounded-[14px]"
        style={{ background: dark ? '#1E231E' : '#F2F3EF' }}
      >
        <div
          className="relative overflow-hidden"
          style={{ width: w + 4, height: (w + 4) / BANNER.aspect }}
        >
          <Framed img={img} frame={frame} w={w + 4} />
        </div>
        <div className="px-3 py-2.5 text-[13px] font-extrabold">
          {title || 'Título da promoção'}
        </div>
      </div>
    </div>
  );
}

/**
 * Editor de enquadramento do banner: arraste para posicionar, use o zoom para aproximar.
 * O quadro tem a proporção exata do app (2,5:1) e a imagem final sai em 1200 × 480 JPEG.
 */
export function BannerEditor({
  file,
  title,
  onCancel,
  onDone,
}: {
  file: File;
  title: string;
  onCancel: () => void;
  onDone: (blob: Blob) => Promise<void> | void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [frame, setFrame] = useState<Frame>({ zoom: 1, cx: 0.5, cy: 0.5 });
  const [w, setW] = useState(480);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; f: Frame } | null>(null);

  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    loadImage(file, true)
      .then((i) => {
        url = i.src;
        if (alive) setImg(i);
        else URL.revokeObjectURL(url);
      })
      .catch((e: unknown) => alive && setErr(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, [img]);

  const h = w / BANNER.aspect;
  const dims = img ? { width: img.naturalWidth, height: img.naturalHeight } : null;
  const update = (f: Frame) => dims && setFrame(clampFrame(dims, w, h, f));

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, f: frame };
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !dims) return;
    const s = frameScale(dims, w, h, d.f.zoom);
    update({
      zoom: d.f.zoom,
      cx: d.f.cx - (e.clientX - d.x) / (dims.width * s),
      cy: d.f.cy - (e.clientY - d.y) / (dims.height * s),
    });
  };
  const zoomTo = (z: number) => update({ ...frame, zoom: Math.min(4, Math.max(1, z)) });

  if (err) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-hairline p-3 text-sm">
        <span className="text-error">{err}</span>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Escolher outra imagem
        </Button>
      </div>
    );
  }
  if (!img || !dims) return <div className="text-sm text-muted">Abrindo a imagem…</div>;

  // Nitidez: quantos px da foto original cobrem a largura final do banner.
  const srcW = w / frameScale(dims, w, h, frame.zoom);
  const lowRes = srcW < 700;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-hairline p-3">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Move className="size-4" /> Enquadre a imagem: arraste para posicionar e use o zoom.
      </div>
      <div
        ref={box}
        role="img"
        aria-label="Enquadramento do banner"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onWheel={(e) => zoomTo(frame.zoom - e.deltaY / 500)}
        className="relative w-full cursor-grab touch-none overflow-hidden rounded-[14px] bg-black active:cursor-grabbing"
        style={{ height: h }}
      >
        <Framed img={img} frame={frame} w={w} />
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="border border-white/25" />
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Afastar"
          onClick={() => zoomTo(frame.zoom - 0.2)}
          className="grid size-9 place-items-center rounded-xl border border-hairline"
        >
          <Minus className="size-4" />
        </button>
        <input
          type="range"
          aria-label="Zoom"
          min={1}
          max={4}
          step={0.01}
          value={frame.zoom}
          onChange={(e) => zoomTo(Number(e.target.value))}
          className="flex-1 accent-[#131713]"
        />
        <button
          type="button"
          aria-label="Aproximar"
          onClick={() => zoomTo(frame.zoom + 0.2)}
          className="grid size-9 place-items-center rounded-xl border border-hairline"
        >
          <Plus className="size-4" />
        </button>
      </div>
      {lowRes ? (
        <p className="text-sm text-warning">
          A imagem é pequena para esse zoom e pode ficar sem nitidez no celular. Afaste o zoom ou
          use uma imagem maior (ideal: 1200 × 480 px ou mais).
        </p>
      ) : null}
      <div className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-muted">Como fica no app Entregador</span>
        <div className="flex flex-wrap gap-3 rounded-2xl bg-[#E4E6E1] p-3">
          <AppPreview img={img} frame={frame} dark={false} title={title} />
          <AppPreview img={img} frame={frame} dark title={title} />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onDone(await renderFrame(img, frame));
            } catch (e) {
              setErr(e instanceof Error ? e.message : 'Não foi possível preparar a imagem.');
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Enviando…' : 'Usar esta imagem'}
        </Button>
      </div>
    </div>
  );
}
