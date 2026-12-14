'use client';

import { useCallback, useEffect, useState } from 'react';
import { chatApi, type ChatStatus } from './api';

export interface SquadChat {
  /** Estado por squad. Vazio enquanto carrega ou se a leitura falhou (aí o painel não aparece). */
  byId: Record<string, ChatStatus>;
  loaded: boolean;
  save: (squadId: string, url: string) => Promise<void>;
  remove: (squadId: string) => Promise<void>;
  test: (squadId: string) => Promise<void>;
}

function message(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/**
 * Webhook do Google Chat das squads que a pessoa lidera. Falha ao carregar não derruba a tela das horas: o painel do
 * Chat só não aparece. As ações lançam um Error com o texto do servidor para o painel mostrar.
 */
export function useSquadChat(): SquadChat {
  const [byId, setById] = useState<Record<string, ChatStatus>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    chatApi
      .list()
      .then((list) => {
        if (cancelled) return;
        setById(Object.fromEntries(list.map((s) => [s.squadId, s])));
        setLoaded(true);
      })
      .catch(() => {
        // Sem o painel do Chat a tela das horas continua inteira.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const put = useCallback((s: ChatStatus) => setById((prev) => ({ ...prev, [s.squadId]: s })), []);

  const save = useCallback(async (squadId: string, url: string) => {
    try {
      put(await chatApi.save(squadId, url));
    } catch (e) {
      throw new Error(message(e, 'Não foi possível salvar o webhook agora.'));
    }
  }, [put]);

  const remove = useCallback(async (squadId: string) => {
    try {
      await chatApi.remove(squadId);
      setById((prev) => ({ ...prev, [squadId]: { squadId, configured: false, spaceHint: null, lastDigestDay: null, lastError: null, lastErrorAt: null } }));
    } catch (e) {
      throw new Error(message(e, 'Não foi possível remover o webhook agora.'));
    }
  }, []);

  const test = useCallback(async (squadId: string) => {
    try {
      put(await chatApi.test(squadId));
    } catch (e) {
      // O servidor guarda o erro do teste; o painel mostra o texto vindo da resposta.
      setById((prev) => (prev[squadId] ? { ...prev, [squadId]: { ...prev[squadId], lastError: message(e, 'O teste não chegou ao Google Chat.') } } : prev));
      throw new Error(message(e, 'O teste não chegou ao Google Chat.'));
    }
  }, [put]);

  return { byId, loaded, save, remove, test };
}
