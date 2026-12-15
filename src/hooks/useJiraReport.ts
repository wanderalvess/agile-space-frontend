'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carrega um relatório e divide o resultado entre os painéis que pedem a mesma coisa (Burndown e Burnup usam a
 * mesma consulta; o Resumo e as Métricas mostram os mesmos painéis). A chave `null` não carrega nada.
 */
const shared = new Map<string, { at: number; promise: Promise<unknown> }>();
const SHARE_MS = 60_000;

export interface ReportState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** Busca de novo no Jira, ignorando o que o servidor guardou. */
  reload: () => void;
}

export function useJiraReport<T>(key: string | null, loader: (refresh: boolean) => Promise<T>): ReportState<T> {
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null; loading: boolean }>({
    key, data: null, error: null, loading: !!key,
  });
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });
  const refreshRef = useRef(false);

  useEffect(() => {
    if (!key) {
      setState({ key, data: null, error: null, loading: false });
      return;
    }
    let alive = true;
    const refresh = refreshRef.current;
    refreshRef.current = false;
    const hit = shared.get(key);
    let promise: Promise<unknown>;
    if (!refresh && hit && Date.now() - hit.at < SHARE_MS) {
      promise = hit.promise;
    } else {
      promise = loaderRef.current(refresh);
      shared.set(key, { at: Date.now(), promise });
      promise.catch(() => {
        if (shared.get(key)?.promise === promise) shared.delete(key);
      });
    }
    setState((s) => ({ key, data: s.key === key ? s.data : null, error: null, loading: true }));
    promise.then(
      (data) => alive && setState({ key, data: data as T, error: null, loading: false }),
      (err: unknown) => alive && setState({ key, data: null, error: (err as Error)?.message || 'Não foi possível carregar o relatório.', loading: false })
    );
    return () => {
      alive = false;
    };
  }, [key, nonce]);

  const reload = useCallback(() => {
    refreshRef.current = true;
    setNonce((n) => n + 1);
  }, []);

  return { data: state.key === key ? state.data : null, loading: state.loading || state.key !== key && !!key, error: state.key === key ? state.error : null, reload };
}
