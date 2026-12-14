'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { designadosApi, type SquadDesignees } from './api';

export interface DesigneesState {
  /** Por squad que a pessoa lidera. Vazio enquanto carrega ou se a leitura falhou (aí o painel não aparece). */
  byId: Record<string, SquadDesignees>;
  add: (squadId: string, who: { userId?: string; email?: string }) => Promise<void>;
  remove: (squadId: string, userId: string) => Promise<void>;
}

function message(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/**
 * Quem a liderança liberou para ver o Acompanhamento, squad por squad. Falha ao carregar não derruba a tela das horas:
 * só some o painel. As ações lançam um Error com o texto do servidor para o painel mostrar.
 */
export function useDesignees(): DesigneesState {
  const [list, setList] = useState<SquadDesignees[]>([]);

  useEffect(() => {
    let cancelled = false;
    designadosApi
      .list()
      .then((l) => {
        if (!cancelled) setList(l);
      })
      .catch(() => {
        // Sem o painel de designados a tela das horas continua inteira.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const put = useCallback((s: SquadDesignees) => setList((prev) => prev.map((x) => (x.squadId === s.squadId ? s : x))), []);

  const add = useCallback(async (squadId: string, who: { userId?: string; email?: string }) => {
    try {
      put(await designadosApi.add(squadId, who));
    } catch (e) {
      throw new Error(message(e, 'Não foi possível liberar o acesso agora.'));
    }
  }, [put]);

  const remove = useCallback(async (squadId: string, userId: string) => {
    try {
      put(await designadosApi.remove(squadId, userId));
    } catch (e) {
      throw new Error(message(e, 'Não foi possível tirar o acesso agora.'));
    }
  }, [put]);

  const byId = useMemo(() => Object.fromEntries(list.map((s) => [s.squadId, s])), [list]);
  return { byId, add, remove };
}
