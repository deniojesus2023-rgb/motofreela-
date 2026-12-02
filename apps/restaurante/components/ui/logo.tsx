import { cn } from '@/lib/utils';

/** Símbolo "Traço" 48×48, traço 7. Sobre grafite: branco com ponto limão. */
export function LogoSymbol({
  size = 28,
  on = 'claro',
}: {
  size?: number;
  on?: 'claro' | 'escuro' | 'limao';
}) {
  const stroke = on === 'escuro' ? '#FFFFFF' : '#131713';
  const dot = on === 'escuro' ? '#CBFA38' : '#131713';
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden>
      <path
        d="M8 25 C8 16 12 11 18 11 L26.5 36"
        fill="none"
        stroke={stroke}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M31.5 11 L40 36" fill="none" stroke={stroke} strokeWidth="7" strokeLinecap="round" />
      <circle cx="8" cy="37" r="4" fill={dot} />
    </svg>
  );
}

export function Logo({ className, size = 22 }: { className?: string; size?: number }) {
  return (
    <span
      className={cn('inline-flex items-center gap-2', className)}
      aria-label="MotoFreela"
      role="img"
    >
      <LogoSymbol size={size * 1.25} />
      <span className="font-display tracking-tighter" style={{ fontSize: size }}>
        <span className="font-extrabold">moto</span>
        <span className="font-normal">freela</span>
      </span>
    </span>
  );
}
