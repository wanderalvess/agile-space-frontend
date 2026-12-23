'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SQUAD_SYNCED_EVENT } from '@/lib/squad-header';

/**
 * Carrega um relatório e divide o resultado entre os painéis que pedem a mesma coisa (Burndown e Burnup usam a
 * mesma consulta; o Resumo e as Métricas mostram os mesmos painéis). A chave `null` não carrega nada.
 *
 * Voltar a uma tela já vista mostra na hora o último resultado bom e, se ele tem mais de `SHARE_MS`, atualiza por
 * trás sem esvaziar a tela (antes, cada volta à aba começava do "carregando").
 */
const shared = new Map<string, { at: number; promise: Promise<unknown> }>();
const resolved = new Map<string, { at: number; data: unknown }>();
const SHARE_MS = 60_000;
const MAX_RESOLVED = 200;

export interface ReportState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** Busca de novo no Jira, ignorando o que o servidor guardou. */
  reload: () => void;
}

/** Só para testes: esquece o que foi guardado. */
export function clearJiraReportCache(): void {
  shared.clear();
  resolved.clear();
}

/**
 * A squad acabou de sincronizar: o que está guardado é de antes. Continua servindo para a tela não esvaziar, mas a
 * próxima leitura vai ao servidor. Sem isso o Resumo juntava a contagem nova com o veredito de até um minuto atrás.
 */
function expireAll(): void {
  shared.clear();
  resolved.forEach((v, k) => resolved.set(k, { ...v, at: 0 }));
}

if (typeof window !== 'undefined') window.addEventListener(SQUAD_SYNCED_EVENT, expireAll);

function remember(key: string, data: unknown) {
  resolved.delete(key);
  resolved.set(key, { at: Date.now(), data });
  if (resolved.size > MAX_RESOLVED) {
    const oldest = resolved.keys().next().value;
    if (oldest !== undefined) resolved.delete(oldest);
  }
}

export function useJiraReport<T>(key: string | null, loader: (refresh: boolean) => Promise<T>): ReportState<T> {
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null; loading: boolean }>(() => {
    const cached = key ? resolved.get(key) : undefined;
    return cached ? { key, data: cached.data as T, error: null, loading: false } : { key, data: null, error: null, loading: !!key };
  });
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });
  const refreshRef = useRef(false);

  useEffect(() => {
    const onSynced = () => setNonce((n) => n + 1);
    window.addEventListener(SQUAD_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(SQUAD_SYNCED_EVENT, onSynced);
  }, []);

  useEffect(() => {
    if (!key) {
      setState({ key, data: null, error: null, loading: false });
      return;
    }
    let alive = true;
    const refresh = refreshRef.current;
    refreshRef.current = false;
    const cached = resolved.get(key);
    // Resultado recente: mostra e não vai ao servidor.
    if (!refresh && cached && Date.now() - cached.at < SHARE_MS) {
      setState({ key, data: cached.data as T, error: null, loading: false });
      return;
    }
    const hit = shared.get(key);
    let promise: Promise<unknown>;
    if (!refresh && hit && Date.now() - hit.at < SHARE_MS) {
      promise = hit.promise;
    } else {
      promise = loaderRef.current(refresh);
      shared.set(key, { at: Date.now(), promise });
      promise.then(
        (data) => remember(key, data),
        () => {
          if (shared.get(key)?.promise === promise) shared.delete(key);
        },
      );
    }
    // Com um resultado antigo à mão, a tela fica com ele enquanto atualiza; "Atualizar" (refresh) mostra o carregando.
    const stale = !refresh && cached ? (cached.data as T) : null;
    setState((s) => ({ key, data: stale ?? (s.key === key ? s.data : null), error: null, loading: !stale }));
    promise.then(
      (data) => alive && setState({ key, data: data as T, error: null, loading: false }),
      (err: unknown) =>
        alive &&
        setState((s) =>
          stale
            ? { key, data: s.data, error: null, loading: false }
            : { key, data: null, error: (err as Error)?.message || 'Não foi possível carregar o relatório.', loading: false },
        ),
    );
    return () => {
      alive = false;
    };
  }, [key, nonce]);

  const reload = useCallback(() => {
    refreshRef.current = true;
    setNonce((n) => n + 1);
  }, []);

  const sameKey = state.key === key;
  const cachedNow = !sameKey && key ? resolved.get(key) : undefined;
  return {
    data: sameKey ? state.data : cachedNow ? (cachedNow.data as T) : null,
    loading: sameKey ? state.loading : !!key && !cachedNow,
    error: sameKey ? state.error : null,
    reload,
  };
}
