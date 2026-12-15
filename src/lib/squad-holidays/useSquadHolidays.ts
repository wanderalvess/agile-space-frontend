'use client';

import { useCallback, useEffect, useState } from 'react';
import { listSquadHolidays, type SquadHoliday } from './api';

/** Feriados da squad para telas que só consultam. Falha de leitura vira lista vazia: a tela nunca cai por isso. */
export function useSquadHolidays(squadId: string | null | undefined) {
  const [state, setState] = useState<{ squadId: string; list: SquadHoliday[] } | null>(null);

  const fetchList = useCallback(async (id: string): Promise<SquadHoliday[]> => {
    try {
      return await listSquadHolidays(id);
    } catch {
      return [];
    }
  }, []);

  const reload = useCallback(async () => {
    if (!squadId) return;
    setState({ squadId, list: await fetchList(squadId) });
  }, [squadId, fetchList]);

  useEffect(() => {
    if (!squadId) return;
    let cancelled = false;
    void fetchList(squadId).then((list) => { if (!cancelled) setState({ squadId, list }); });
    return () => { cancelled = true; };
  }, [squadId, fetchList]);

  const loaded = !squadId || state?.squadId === squadId;
  const holidays = squadId && state?.squadId === squadId ? state.list : [];
  return { holidays, loaded, reload };
}
