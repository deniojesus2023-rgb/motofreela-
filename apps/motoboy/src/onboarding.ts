import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import type { DocumentKind } from '@motofreela/core';

export interface Onboarding {
  status: 'pendente' | 'em_analise' | 'aprovado' | 'bloqueado';
  dados: boolean;
  moto: boolean;
  moto_resumo: string | null;
  documentos: Partial<Record<DocumentKind, 'enviado' | 'em_analise' | 'aprovado' | 'recusado'>>;
  pix: boolean;
  precos: boolean;
}

export const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  cnh_frente: 'CNH · frente',
  cnh_verso: 'CNH · verso',
  crlv: 'CRLV da moto',
  selfie: 'Selfie com a CNH',
};

export const sentDocs = (o: Onboarding | null) =>
  o ? Object.values(o.documentos).filter((s) => s && s !== 'recusado').length : 0;

/** Situação das etapas do cadastro (RPC courier_onboarding), recarregada ao voltar para a tela. */
export function useOnboarding() {
  const { client } = useAuth();
  const [data, setData] = useState<Onboarding | null>(null);
  const reload = useCallback(async () => {
    const { data: d } = await client.rpc('courier_onboarding');
    setData((d as unknown as Onboarding) ?? null);
  }, [client]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { data, reload };
}
