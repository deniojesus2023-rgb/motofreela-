import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LEGAL_DOCS, LEGAL_OWNER, LEGAL_UPDATED, isLegalSlug } from '@motofreela/core';

/** Termos e Política de Privacidade: páginas públicas (sem login). */
export function generateStaticParams() {
  return Object.keys(LEGAL_DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ doc: string }>;
}): Promise<Metadata> {
  const { doc } = await params;
  return { title: isLegalSlug(doc) ? LEGAL_DOCS[doc].title : 'Documento' };
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  if (!isLegalSlug(doc)) notFound();
  const d = LEGAL_DOCS[doc];
  const others = (['termos-loja', 'privacidade'] as const).filter((s) => s !== doc);
  return (
    <main className="mx-auto max-w-[720px] px-6 py-10">
      <Link href="/login/" className="text-sm font-semibold text-fg-secondary underline">
        Voltar
      </Link>
      <h1 className="mt-6 font-display text-[28px] font-bold leading-tight tracking-tight text-fg">
        {d.title}
      </h1>
      <p className="mt-1 text-caption text-fg-tertiary">Atualizado em {LEGAL_UPDATED}</p>
      <p className="mt-6 text-sm leading-relaxed text-fg-secondary">{d.intro}</p>
      {d.sections.map((s) => (
        <section key={s.title} className="mt-8">
          <h2 className="font-display text-lg font-semibold text-fg">{s.title}</h2>
          {s.paragraphs.map((p, i) => (
            <p key={i} className="mt-2 text-sm leading-relaxed text-fg-secondary">
              {p}
            </p>
          ))}
        </section>
      ))}
      <div className="mt-10 flex flex-col gap-2 border-t border-hairline pt-6 text-sm">
        {others.map((s) => (
          <Link key={s} href={`/legal/${s}/`} className="font-semibold text-fg underline">
            Ler {LEGAL_DOCS[s].title}
          </Link>
        ))}
        <p className="text-caption text-fg-tertiary">Dúvidas: {LEGAL_OWNER.email}</p>
      </div>
    </main>
  );
}
