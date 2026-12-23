'use client';

import { useCallback, useEffect, useState } from 'react';
import { listSquadHolidays, type SquadHoliday } from './api';

/** Feriados da squad para telas que só consultam. Falha de leitura vira lista vazia: a tela nunca cai por isso (`failed` diz que falhou). */
export function useSquadHolidays(squadId: string | null | undefined) {
  const [state, setState] = useState<{ squadId: string; list: SquadHoliday[]; failed: boolean } | null>(null);

  const fetchList = useCallback(async (id: string): Promise<{ list: SquadHoliday[]; failed: boolean }> => {
    try {
      return { list: await listSquadHolidays(id), failed: false };
    } catch {
      return { list: [], failed: true };
    }
  }, []);

  const reload = useCallback(async () => {
    if (!squadId) return;
    setState({ squadId, ...(await fetchList(squadId)) });
  }, [squadId, fetchList]);

  useEffect(() => {
    if (!squadId) return;
    let cancelled = false;
    void fetchList(squadId).then((r) => { if (!cancelled) setState({ squadId, ...r }); });
    return () => { cancelled = true; };
  }, [squadId, fetchList]);

  const loaded = !squadId || state?.squadId === squadId;
  const holidays = squadId && state?.squadId === squadId ? state.list : [];
  const failed = !!squadId && state?.squadId === squadId && state.failed;
  return { holidays, loaded, failed, reload };
}
