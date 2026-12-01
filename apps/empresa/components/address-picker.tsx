'use client';

import { useEffect, useId, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { Input } from '@/components/ui/input';

export interface Point {
  address_id?: string | null;
  label?: string | null;
  street: string;
  number?: string | null;
  district: string;
  lat: number;
  lng: number;
}

interface Result extends Point {
  source: 'salvo' | 'cidade';
}

export const pointText = (p: Point) =>
  `${p.label ? `${p.label} · ` : ''}${p.street}${p.number && p.number !== 's/n' ? `, ${p.number}` : ''} — ${p.district}`;

/** Busca de endereço: endereços salvos da empresa e lugares da cidade. */
export function AddressPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Point | null;
  onChange: (p: Point | null) => void;
}) {
  const { client } = useAuth();
  const id = useId();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [picked, setPicked] = useState<Result | null>(null);
  const [number, setNumber] = useState('');

  useEffect(() => {
    if (value) return;
    const t = setTimeout(async () => {
      const { data } = await client.rpc('search_places', { p_query: q });
      setResults(
        (data ?? []).map((r) => ({
          source: r.source as Result['source'],
          address_id: r.address_id,
          label: r.label,
          street: r.street,
          number: r.number,
          district: r.district,
          lat: r.lat,
          lng: r.lng,
        })),
      );
    }, 250);
    return () => clearTimeout(t);
  }, [client, q, value]);

  if (value) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-label font-semibold text-fg-secondary">{label}</span>
        <div className="flex items-center gap-3 rounded-sm-plus border border-fg bg-surface px-3.5 py-2.5">
          <MapPin className="size-[18px] shrink-0" strokeWidth={1.6} />
          <span className="min-w-0 flex-1 text-sm font-medium">{pointText(value)}</span>
          <button
            type="button"
            aria-label={`Trocar ${label.toLowerCase()}`}
            onClick={() => {
              onChange(null);
              setPicked(null);
              setNumber('');
            }}
            className="grid size-8 place-items-center rounded-lg text-fg-secondary hover:bg-fill"
          >
            <X className="size-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>
    );
  }

  if (picked) {
    return (
      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold text-fg-secondary">{label}</span>
        <div className="rounded-sm-plus border border-hairline bg-bg px-3.5 py-2.5 text-sm">
          <strong>{picked.street}</strong> — {picked.district}{' '}
          <button type="button" className="ml-1 underline" onClick={() => setPicked(null)}>
            Trocar
          </button>
        </div>
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Input
              label="Número"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder="Ex.: 120 ou s/n"
              autoFocus
            />
          </div>
          <button
            type="button"
            disabled={!number.trim()}
            onClick={() => onChange({ ...picked, number: number.trim() })}
            className="h-11 rounded-sm-plus bg-graphite px-4 text-sm font-semibold text-lime disabled:opacity-40"
          >
            Usar
          </button>
        </div>
      </div>
    );
  }

  const saved = results.filter((r) => r.source === 'salvo');
  const city = results.filter((r) => r.source === 'cidade');
  return (
    <div className="flex flex-col gap-2">
      <Input
        id={id}
        label={label}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rua, bairro ou nome do lugar"
        icon={<MapPin />}
      />
      {results.length > 0 ? (
        <ul
          aria-label={`Sugestões para ${label.toLowerCase()}`}
          className="max-h-56 overflow-y-auto rounded-sm-plus border border-hairline bg-surface"
        >
          {[...saved, ...city].slice(0, 8).map((r, i) => (
            <li key={`${r.source}-${r.address_id ?? i}-${r.street}`}>
              <button
                type="button"
                onClick={() => (r.address_id ? onChange(r) : setPicked(r))}
                className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-fill"
              >
                <MapPin className="size-4 shrink-0 text-fg-secondary" strokeWidth={1.6} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{r.label || r.street}</span>
                  <span className="block text-caption text-fg-secondary">
                    {r.label ? `${r.street}${r.number ? `, ${r.number}` : ''} — ` : ''}
                    {r.district}
                  </span>
                </span>
                {r.source === 'salvo' ? (
                  <span className="text-caption font-semibold text-fg-secondary">Salvo</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
