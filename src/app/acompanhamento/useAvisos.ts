'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { avisosApi, type Avisos, type AvisosPatch, type SendNowResult, type SquadAvisos } from './api';

export interface AvisosState {
  /** `null` enquanto carrega ou se a leitura falhou (aí o painel e o botão "Enviar agora" não aparecem). */
  avisos: Avisos | null;
  /** As squads que a pessoa lidera, por id. Quem não lidera a squad não tem o botão "Enviar agora" nela. */
  byId: Record<string, SquadAvisos>;
  /** Grava na hora (a tela já mostra a escolha) e volta ao que estava se o servidor recusar. */
  save: (patch: AvisosPatch) => Promise<void>;
  sendNow: (squadId: string) => Promise<SendNowResult>;
}

function message(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

function apply(avisos: Avisos, patch: AvisosPatch): Avisos {
  const changes = new Map((patch.squads ?? []).map((c) => [c.squadId, c]));
  return {
    consolidate: patch.consolidate ?? avisos.consolidate,
    squads: avisos.squads.map((s) => {
      const c = changes.get(s.squadId);
      return c ? { ...s, hoursDigest: c.hoursDigest ?? s.hoursDigest, riskAlert: c.riskAlert ?? s.riskAlert } : s;
    }),
  };
}

/**
 * Avisos do gestor no sino e o "Enviar agora". Falha ao carregar não derruba a tela das horas: só some o painel. As
 * ações lançam um Error com o texto do servidor para quem chamou mostrar.
 */
export function useAvisos(): AvisosState {
  const [avisos, setAvisos] = useState<Avisos | null>(null);

  useEffect(() => {
    let cancelled = false;
    avisosApi
      .get()
      .then((a) => {
        if (!cancelled) setAvisos(a);
      })
      .catch(() => {
        // Sem o painel de avisos a tela das horas continua inteira.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback(
    async (patch: AvisosPatch) => {
      let before: Avisos | null = null;
      setAvisos((cur) => {
        before = cur;
        return cur ? apply(cur, patch) : cur;
      });
      try {
        setAvisos(await avisosApi.save(patch));
      } catch (e) {
        setAvisos(before);
        throw new Error(message(e, 'Não foi possível salvar a escolha agora.'));
      }
    },
    [],
  );

  const sendNow = useCallback(async (squadId: string) => {
    try {
      return await avisosApi.sendNow(squadId);
    } catch (e) {
      throw new Error(message(e, 'Não foi possível enviar o status agora.'));
    }
  }, []);

  const byId = useMemo(() => Object.fromEntries((avisos?.squads ?? []).map((s) => [s.squadId, s])), [avisos]);

  return { avisos, byId, save, sendNow };
}
