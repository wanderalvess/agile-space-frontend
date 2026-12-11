'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { acompanhamentoApi, type Acompanhamento } from './api';

export interface AcompanhamentoState {
  data: Acompanhamento | null;
  loading: boolean;
  /** Atualização em andamento com dado já na tela (não apaga a tabela). */
  refreshing: boolean;
  error: string | null;
  reload: () => void;
}

/** Horas por squad das squads em que a pessoa lidera, nos últimos `dias` dias úteis. Uma chamada só. */
export function useAcompanhamento(dias: number): AcompanhamentoState {
  const [data, setData] = useState<Acompanhamento | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  const hasData = useRef(false);

  useEffect(() => {
    const mine = ++seq.current;
    /* eslint-disable react-hooks/set-state-in-effect -- início da carga (mostra "carregando" e limpa o erro) */
    if (hasData.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    acompanhamentoApi
      .get(dias)
      .then((d) => {
        if (mine !== seq.current) return;
        hasData.current = true;
        setData(d);
      })
      .catch((e) => {
        if (mine !== seq.current) return;
        setError(e instanceof Error && e.message ? e.message : 'Não foi possível carregar as horas agora.');
      })
      .finally(() => {
        if (mine !== seq.current) return;
        setLoading(false);
        setRefreshing(false);
      });
  }, [dias, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, refreshing, error, reload };
}
