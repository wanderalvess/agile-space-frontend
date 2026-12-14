'use client';

import { useEffect, useState } from 'react';
import { designadosApi, type DesignatedAccess } from '@/app/acompanhamento/api';
import { getAuthToken } from '@/lib/auth-client';

let cache: Promise<DesignatedAccess[]> | null = null;

/** Uma leitura por carregamento do portal, compartilhada por quem pergunta (Home, busca, paleta, página). */
function load(): Promise<DesignatedAccess[]> {
  if (!getAuthToken()) return Promise.resolve([]); // sem sessão não pergunta (um 401 deslogaria)
  if (!cache) {
    cache = designadosApi.acesso().catch(() => {
      // Backend sem o endpoint ou fora do ar: ninguém é designado até recarregar.
      return [] as DesignatedAccess[];
    });
  }
  return cache;
}

/** Esquece a leitura (depois de uma troca de conta, por exemplo). */
export function resetDesignatedAccess() {
  cache = null;
}

/**
 * Squads em que a pessoa vê o Acompanhamento porque a liderança a designou (só para ver). Vazio enquanto carrega, sem
 * sessão ou se a leitura falhar.
 */
export function useDesignatedAccess(): DesignatedAccess[] {
  const [list, setList] = useState<DesignatedAccess[]>([]);
  useEffect(() => {
    let cancelled = false;
    load().then((l) => {
      if (!cancelled) setList(l);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return list;
}

/** A pessoa foi designada em alguma squad? Libera o módulo Acompanhamento na Home, na busca e na paleta. */
export function useIsDesignated(): boolean {
  return useDesignatedAccess().length > 0;
}
